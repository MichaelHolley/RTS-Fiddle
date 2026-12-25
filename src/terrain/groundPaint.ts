import { BRIDGE, FIELD, PROP_TYPES, ROAD, SITE_TYPES } from '../config'
import { glowAlpha } from '../scene/color'
import { nearDeployment } from '../units/deployment'
import { alongCourse, bankDistance, besideCourse, roadDistance } from './course'
import { alongCrossing, besideCrossing, FORD_APPROACH, fordShare } from './crossings'
import { DECK_OVERLAP } from './deck'
import { riverBank, volcanoDistance } from './land'
import { fieldAt, forestDepth, siteDistance, worldToLocal } from './layout'
import type { MapLayout, Site } from './layout'
import { mix, noise, smoothstep } from './noise'

type Rgb = readonly [number, number, number]
/** Turns a share from 0 to 1 into dithered steps. */
type Step = (amount: number) => number

/** Slope (rise over run) where grass starts giving way to dirt, and where it is all dirt; then the same for bare rock. */
const DIRT_SLOPE = [0.32, 0.6] as const
const ROCK_SLOPE = [0.62, 0.95] as const

/** Metres across the light and dark patches of grass, the smaller tufts within them, and how strong both are. */
const PATCH_SIZE = 34
const TUFT_SIZE = 7
const PATCH_STRENGTH = 0.13

/** Color steps from lowland to highland, from one ground to the next, and from dark to light patch. */
const ALTITUDE_STEPS = 5
const BLEND_STEPS = 3
const PATCH_STEPS = 5
/** Metres of height the lowland and highland colors are apart. */
const ALTITUDE_RANGE = [-14, 20] as const

/** 4×4 ordered-dither (Bayer) thresholds, centered on zero. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5)
/** Share of a color step that is dithered; the rest is flat color, so only edges between steps look checkered. */
const DITHER_WIDTH = 0.5

/** Metres of the dashes and gaps painted down the middle of a road, and their width. */
const DASH_LENGTH = 7
const DASH_WIDTH = 1.1

/** Ground pixels along each side of a paving slab, seam included, and how dark the seams are. */
const SLAB_PIXELS = 8
const SEAM_SHADE = 0.86
/** Metres a landing pad's painted rings are wide. */
const RING_WIDTH = 1.1

/** Metres from the middle to the edge of the ground a crashing ship ploughed up. */
const SKID_HALF_WIDTH = 5.5

/** Metres between ripples in the sand of planets with dunes, and how strong they are. */
const RIPPLE_LENGTH = 5.5
const RIPPLE_STRENGTH = 0.07

/** Metres from the middle of a crack to its edge, and to where its color darkens. */
const CRACK_HALF_WIDTH = 0.62
const CRACK_CORE = 0.3
const CRACK_EDGE_SHADE = 0.86
/** Metres cracks keep from anything built and from the river, and how far they reach into the deployment zones. */
const CLEARANCE = 2.5
const CRACKED_DEPLOYMENT = 45
/** Metres across the areas where the ground is cracked or whole. */
const CRACK_AREA = 95
/** Ground pixels wider than this many metres are too coarse to draw cracks, ripples and seams with. */
const FINE_TEXEL = 1.5

/** Metres from the middle of the volcano's crater that are molten, and that streams of lava reach. */
const LAVA_POOL = 50
const LAVA_REACH = 270

/** Metres from the middle to the edge of the track worn into the banks at a ford, and how far it leads away from them. */
const TRACK_HALF_WIDTH = 3.5
const TRACK_LENGTH = 26

/** One grass pixel in this many is a lighter or darker fleck. */
const FLECK_CHANCE = 0.03
const FLECK_STRENGTH = 0.12

const rgb = (hex: number): Rgb => [hex >> 16, (hex >> 8) & 0xff, hex & 0xff]

/** Snaps `value` (0 to 1) to one of `steps` even steps, with checkered edges between them. */
const dithered = (value: number, steps: number, threshold: number): number =>
  Math.min(Math.max(Math.round(value * steps + threshold * DITHER_WIDTH), 0), steps) / steps

/** A repeatable random number from 0 to 1 for a ground pixel. */
function pixelRoll(px: number, py: number): number {
  let h = (Math.imul(px, 374761393) + Math.imul(py, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Distance from a position to the edge between two of the irregular plates, about one unit across, covering the ground. */
function plateEdge(x: number, z: number, seed: number): number {
  const column = Math.floor(x)
  const row = Math.floor(z)
  let [nearest, nearX, nearZ] = [Infinity, 0, 0]
  let [second, secondX, secondZ] = [Infinity, 0, 0]

  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = column - 1; c <= column + 1; c++) {
      const cx = c + pixelRoll(c + seed, r)
      const cz = r + pixelRoll(c, r - seed)
      const distance = (cx - x) ** 2 + (cz - z) ** 2

      if (distance < nearest) {
        ;[second, secondX, secondZ] = [nearest, nearX, nearZ]
        ;[nearest, nearX, nearZ] = [distance, cx, cz]
      } else if (distance < second) [second, secondX, secondZ] = [distance, cx, cz]
    }
  }

  // The edge runs halfway between the middles of the two nearest plates.
  return (second - nearest) / (2 * Math.hypot(secondX - nearX, secondZ - nearZ))
}

export interface GroundSample {
  x: number
  z: number
  height: number
  slope: number
  /** Position in the texture, which the dither pattern follows. */
  px: number
  py: number
}

/**
 * Colors any piece of ground, on the map or beyond it, from the planet's paint. Writes sRGB bytes into `out`, and how
 * much the ground glows as the fourth (see `glowAlpha`). `texel` is the size of a ground pixel in metres.
 */
export function groundPainter(layout: MapLayout, texel: number): (sample: GroundSample, out: number[]) => void {
  const { planet, river, roads, crossings, sites, fields, seed } = layout
  const { ground, cracks, dunes } = planet
  const paint = Object.fromEntries(
    Object.entries(ground).map(([name, hex]) => [name, rgb(hex as number)]),
  ) as unknown as Record<keyof typeof ground, Rgb>
  const crackColor = rgb(cracks?.color ?? 0)
  const lava = rgb(planet.river.foam)
  const fine = texel < FINE_TEXEL

  const blend = (out: number[], color: Rgb, amount: number): void => {
    if (amount <= 0) return
    for (let channel = 0; channel < 3; channel++) out[channel] += (color[channel] - out[channel]) * amount
  }

  /** Whether a site, road, field, river bank or deployment zone lies here. */
  const builtOn = (x: number, z: number): boolean =>
    siteDistance(sites, x, z) < CLEARANCE ||
    roadDistance(roads, x, z) < CLEARANCE ||
    (river !== null && bankDistance(river, x, z) < CLEARANCE) ||
    nearDeployment(x, z, -CRACKED_DEPLOYMENT) ||
    fieldAt(fields, x, z, CLEARANCE) !== undefined

  /** Whether a position on a road lies on the dashed line down its middle, which stops where two roads meet. */
  const onDash = (x: number, z: number): boolean => {
    const here = roads.filter((road) => roadDistance([road], x, z) < 1)
    if (here.length !== 1 || Math.abs(besideCourse(here[0], x, z)) > DASH_WIDTH / 2) return false

    const along = alongCourse(here[0], x, z) / DASH_LENGTH
    return along - Math.floor(along) < 0.5
  }

  /** Paints a site's floor and markings; returns the shade of its slabs. */
  const paintSite = (site: Site, { x, z, px, py }: GroundSample, tufts: number, step: Step, out: number[]): number => {
    const { floor, covered, pad, skid = 0 } = SITE_TYPES[site.type]
    const distance = Math.hypot(x - site.x, z - site.z)
    if (distance > site.radius * 1.15 + skid) return 1

    const local = worldToLocal(site, site.yaw, x, z)
    if (local.x < 0 && local.x > -skid) {
      const off = Math.abs(local.z) + tufts * 5 + (-local.x / skid) * 2
      blend(out, paint.scorch, step(smoothstep(SKID_HALF_WIDTH, SKID_HALF_WIDTH - 3, off)) * 0.9)
    }
    if (distance > site.radius * 1.15) return 1

    const edge =
      floor === 'paved' ? smoothstep(1.08, 0.86, distance / site.radius) : smoothstep(1.1, 0.45, distance / site.radius)
    const cover = step(Math.min(Math.max(covered * edge + tufts * (floor === 'paved' ? 0.5 : 0.8), 0), 1))
    blend(out, paint[floor], cover)
    if (floor !== 'paved' || cover < 0.5) return 1

    if (pad) {
      const onRing = Math.abs(distance - pad) < RING_WIDTH / 2
      const onCross =
        distance < pad && distance > pad - 4 && Math.min(Math.abs(local.x), Math.abs(local.z)) < RING_WIDTH / 2
      if (onRing || onCross) blend(out, paint.marking, 1)
    }
    return px % SLAB_PIXELS === 0 || py % SLAB_PIXELS === 0 ? SEAM_SHADE : 1
  }

  return (sample, out) => {
    const { x, z, height, slope, px, py } = sample
    const threshold = BAYER[(py & 3) * 4 + (px & 3)]
    const step: Step = (amount) => dithered(amount, BLEND_STEPS, threshold)
    let glow = 0

    // Open ground, from the valleys to the heights.
    const altitude = (height - ALTITUDE_RANGE[0]) / (ALTITUDE_RANGE[1] - ALTITUDE_RANGE[0])
    out[0] = paint.lowland[0]
    out[1] = paint.lowland[1]
    out[2] = paint.lowland[2]
    blend(out, paint.highland, dithered(Math.min(Math.max(altitude, 0), 1), ALTITUDE_STEPS, threshold))

    // Litter under the trees, thinning out where the wood does.
    const wooded = forestDepth(layout, x, z)
    if (wooded > -0.06) blend(out, paint.forest, step(smoothstep(-0.06, 0.12, wooded)) * 0.85)

    const patches = noise(x / PATCH_SIZE, z / PATCH_SIZE, seed + 31) * 0.65
    const tufts = noise(x / TUFT_SIZE, z / TUFT_SIZE, seed + 37) * 0.35
    let shade = 1 + (dithered((patches + tufts + 1) / 2, PATCH_STEPS, threshold) * 2 - 1) * PATCH_STRENGTH

    const roll = pixelRoll(px, py)
    if (roll < FLECK_CHANCE) shade += roll < FLECK_CHANCE / 2 ? FLECK_STRENGTH : -FLECK_STRENGTH

    if (dunes && fine) {
      const wave = Math.sin(((x * 0.9 + z * 0.45) / RIPPLE_LENGTH + patches * 3) * Math.PI * 2)
      shade += (wave + threshold > 0.35 ? 1 : 0) * -RIPPLE_STRENGTH
    }

    // Cracks between plates of salt or cooled lava, where the ground is flat and nothing is built on it.
    if (cracks && fine && slope < DIRT_SLOPE[0]) {
      const area = (noise(x / CRACK_AREA, z / CRACK_AREA, seed + 43) + 1) / 2 + tufts * 0.3
      if (area < 0.25 + cracks.cover * 0.5 && !builtOn(x, z)) {
        const off = plateEdge(x / cracks.size + tufts * 0.3, z / cracks.size, seed) * cracks.size
        if (off < CRACK_HALF_WIDTH) {
          blend(out, crackColor, 1)
          glow = cracks.glow
          shade = off < CRACK_CORE ? 1 : CRACK_EDGE_SHADE
        }
      }
    }

    // Bare slopes.
    blend(out, paint.dirt, step(smoothstep(DIRT_SLOPE[0], DIRT_SLOPE[1], slope)))
    blend(out, paint.rock, step(smoothstep(ROCK_SLOPE[0], ROCK_SLOPE[1], slope)))

    let slabs = 1
    for (const site of sites) slabs *= paintSite(site, sample, tufts, step, out)

    // Crop beds; solar arrays stand on the bare ground.
    const field = fieldAt(fields, x, z, 0)
    if (field && !nearDeployment(x, z, 0)) {
      if (PROP_TYPES[field.use].solid) blend(out, paint.dirt, 0.67)
      else {
        const local = worldToLocal(field, field.yaw, x, z)
        const row = (local.z + field.halfWidth) / FIELD.rowSpacing
        blend(out, row - Math.floor(row) < 0.5 ? paint.furrow : paint.ridge, 1)
      }
      shade = 1 + (shade - 1) * 0.5
    }

    // Tracks worn by everyone who used a ford before, and roads widening to meet their bridge.
    let offRoad = roadDistance(roads, x, z)
    for (const crossing of crossings) {
      const { bridge, halfLength, halfWidth } = crossing
      const along = Math.abs(alongCrossing(crossing, x, z))
      const beside = Math.abs(besideCrossing(crossing, x, z))

      if (bridge) {
        const flare = 1 - smoothstep(halfLength - BRIDGE.ramp + DECK_OVERLAP, halfLength, along)
        if (flare > 0) offRoad = Math.min(offRoad, beside - mix(ROAD.halfWidth, halfWidth, flare))
        continue
      }

      const worn = 1 - smoothstep(0, TRACK_LENGTH, along - halfLength + FORD_APPROACH)
      if (worn > 0) {
        const edge = beside + (patches + tufts) * 5
        blend(out, paint.dirt, step(worn * smoothstep(TRACK_HALF_WIDTH + 2, TRACK_HALF_WIDTH - 2, edge)) * 0.65)
      }
    }

    // Roads cross everything but the river, blown over with soil at their edges.
    offRoad += tufts * 1.2
    if (offRoad < 1) {
      blend(out, paint.paved, step(smoothstep(1, -0.2, offRoad)))

      if (onDash(x, z)) blend(out, paint.marking, 1)
      else shade = 1 + (shade - 1) * 0.5
    }

    if (river) {
      const bank = riverBank(layout, river, x, z) + tufts * 2.5
      blend(out, paint.shore, step(smoothstep(4.5, 1.5, bank)))
      // A ford's bed is strewn with the shore's pale gravel.
      const open = 1 - fordShare(crossings, x, z) * 0.55
      blend(out, paint.riverbed, step(smoothstep(-0.5, -2.5, bank) * Math.min(Math.max(open + tufts * 0.8, 0), 1)))
    }

    if (planet.volcano) {
      const crater = volcanoDistance(x, z)
      const stream = Math.abs(noise(x / 60, z / 60, seed + 47)) + (crater / LAVA_REACH) * 0.16
      if (crater < LAVA_POOL || (crater < LAVA_REACH && stream < 0.15)) {
        blend(out, lava, 1)
        glow = 1
        shade = 1
      }
    }

    out[0] *= shade * slabs
    out[1] *= shade * slabs
    out[2] *= shade * slabs
    out[3] = glowAlpha(glow)
  }
}
