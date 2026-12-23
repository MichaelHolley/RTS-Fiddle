import { FIELD, ROAD, SITE_TYPES } from '../config'
import { bankDistance, besideCourse, fieldAt, forestDepth, nearDeployment, worldToLocal } from './layout'
import type { MapLayout } from './layout'
import { noise, smoothstep } from './noise'

type Rgb = readonly [number, number, number]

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

/** Metres from the middle of the road to its wheel ruts, and each rut's width. */
const RUT_OFFSET = 1.1
const RUT_WIDTH = 0.8
const RUT_SHADE = 0.82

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

export interface GroundSample {
  x: number
  z: number
  height: number
  slope: number
  /** Position in the texture, which the dither pattern follows. */
  px: number
  py: number
}

/** Colors any piece of ground, on the map or beyond it, from the biome's paint. Writes sRGB bytes into `out`. */
export function groundPainter(layout: MapLayout): (sample: GroundSample, out: number[]) => void {
  const { biome, river, road, sites, fields, seed } = layout
  const { ground } = biome
  const paint = Object.fromEntries(
    Object.entries(ground).map(([name, hex]) => [name, rgb(hex as number)]),
  ) as unknown as Record<keyof typeof ground, Rgb>

  const blend = (out: number[], color: Rgb, amount: number): void => {
    if (amount <= 0) return
    for (let channel = 0; channel < 3; channel++) out[channel] += (color[channel] - out[channel]) * amount
  }

  return ({ x, z, height, slope, px, py }, out) => {
    const threshold = BAYER[(py & 3) * 4 + (px & 3)]
    const step = (amount: number): number => dithered(amount, BLEND_STEPS, threshold)

    // Grass, from lush valleys to dry heights.
    const altitude = (height - ALTITUDE_RANGE[0]) / (ALTITUDE_RANGE[1] - ALTITUDE_RANGE[0])
    out[0] = paint.lowland[0]
    out[1] = paint.lowland[1]
    out[2] = paint.lowland[2]
    blend(out, paint.highland, dithered(Math.min(Math.max(altitude, 0), 1), ALTITUDE_STEPS, threshold))

    // Leaf litter under the trees, thinning out where the wood does.
    const wooded = forestDepth(layout, x, z)
    if (wooded > -0.06) blend(out, paint.forest, step(smoothstep(-0.06, 0.12, wooded)) * 0.85)

    const patches = noise(x / PATCH_SIZE, z / PATCH_SIZE, seed + 31) * 0.65
    const tufts = noise(x / TUFT_SIZE, z / TUFT_SIZE, seed + 37) * 0.35
    let shade = 1 + (dithered((patches + tufts + 1) / 2, PATCH_STEPS, threshold) * 2 - 1) * PATCH_STRENGTH

    const roll = pixelRoll(px, py)
    if (roll < FLECK_CHANCE) shade += roll < FLECK_CHANCE / 2 ? FLECK_STRENGTH : -FLECK_STRENGTH

    // Bare slopes.
    blend(out, paint.dirt, step(smoothstep(DIRT_SLOPE[0], DIRT_SLOPE[1], slope)))
    blend(out, paint.rock, step(smoothstep(ROCK_SLOPE[0], ROCK_SLOPE[1], slope)))

    // Trodden earth in the middle of a site, breaking up towards its edge.
    for (const site of sites) {
      const distance = Math.hypot(x - site.x, z - site.z) / site.radius
      if (distance > 1.15) continue
      const worn = SITE_TYPES[site.type].trodden * smoothstep(1.1, 0.45, distance) + tufts * 0.8
      blend(out, paint.dirt, step(Math.min(Math.max(worn, 0), 1)))
    }

    const field = fieldAt(fields, x, z, 0)
    if (field && !nearDeployment(x, z, 0)) {
      const local = worldToLocal(field, field.yaw, x, z)
      const row = (local.z + field.halfWidth) / FIELD.rowSpacing
      blend(out, row - Math.floor(row) < 0.5 ? paint.furrow : paint.ridge, 1)
      shade = 1 + (shade - 1) * 0.5
    }

    // The road wanders over everything but the river, with ruts worn by cart wheels.
    const offRoad = Math.abs(besideCourse(road, x, z)) + tufts * 1.6
    if (offRoad < ROAD.halfWidth + 1.2) {
      blend(out, paint.road, step(smoothstep(ROAD.halfWidth + 1.2, ROAD.halfWidth - 0.6, offRoad)))
      if (Math.abs(offRoad - RUT_OFFSET) < RUT_WIDTH / 2) shade *= RUT_SHADE
    }

    if (river) {
      const bank = bankDistance(river, x, z) + tufts * 2.5
      blend(out, paint.shore, step(smoothstep(4.5, 1.5, bank)))
      blend(out, paint.riverbed, step(smoothstep(-0.5, -2.5, bank)))
    }

    out[0] *= shade
    out[1] *= shade
    out[2] *= shade
  }
}
