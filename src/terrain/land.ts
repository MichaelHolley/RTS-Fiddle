import type { Resource } from '@dylanebert/shallot'
import { BACKDROP, BRIDGE, CAMERA, FactionId, MAP_SIZE, RIVER, RIVER_TYPES, TERRAIN } from '../config'
import { deployment } from '../units/deployment'
import { bankDistance, coursePoint } from './course'
import type { Course } from './course'
import { alongCrossing, besideCrossing, fordShare, isOnCrossing } from './crossings'
import { DECK_OVERLAP } from './deck'
import { Layout } from './layout'
import type { MapLayout } from './layout'
import { fbm, mix, noise, smoothstep } from './noise'

const HALF_MAP = MAP_SIZE / 2

/** How much of the relief the flattest and the hilliest parts of a map keep, and metres across those parts. */
const RELIEF_RANGE = [0.45, 1.35] as const
const RELIEF_WAVELENGTH = 520

/** A site's ground is level to its edge and blends into the hills by this many times its radius. */
const SITE_BLEND = 2

/** Metres the river lies below the average ground along it, and the plains lie above its water. */
const RIVER_CUT = 4
const PLAIN_ABOVE_WATER = 2.4
/** Metres over which hills round off into the plains. */
const PLAIN_ROUNDING = 6
/** Metres above the water where the river bank ends, and metres it takes to get there. */
const BANK_HEIGHT = 1.2
const BANK_WIDTH = 10

/** Metres over which the sides of a bridge's embankment slope down. */
const EMBANKMENT_SLOPE = 7
/** Metres from the river where an embankment has its full height. */
const ABUTMENT_BANK = 1.2

const MOUNTAIN_WAVELENGTH = 520
const MOUNTAIN_OCTAVES = 2
/** Share of each step of a terraced mountain that is flat; the rest is cliff. */
const TERRACE_FLAT = 0.5

/** Metres between dune crests and along them, and the turn of the wind that piles them up. */
const DUNE_LENGTH = 62
const DUNE_WIDTH = 210
const DUNE_TURN = 0.5

/** Metres from the map center to the volcano, across its foot and its crater, and its height. */
const VOLCANO = { distance: 980, foot: 430, crater: 46, height: 215 }
/** Radians from the line between the armies, so it stands beside it. */
const VOLCANO_TURN = 0.2

/** Ground levelled to `height` within `inner` metres, blending into the hills until `outer`. */
interface Plateau {
  x: number
  z: number
  inner: number
  outer: number
  height: number
}

/** Everything the height of the ground depends on. */
export interface Land {
  layout: MapLayout
  plateaus: Plateau[]
  /** Height of the river's surface. */
  water: number
}

/** A dune's shape from 0 to 1: a long slope up from the wind, then a steep fall. */
function dune(x: number, z: number, seed: number): number {
  const across = x * Math.cos(DUNE_TURN) + z * Math.sin(DUNE_TURN)
  const along = z * Math.cos(DUNE_TURN) - x * Math.sin(DUNE_TURN)
  const bend = noise(across / DUNE_WIDTH, along / DUNE_WIDTH, seed + 811) * 1.6
  const phase = across / DUNE_LENGTH + bend

  const at = phase - Math.floor(phase)
  const shape = at < 0.72 ? smoothstep(0, 0.72, at) : smoothstep(1, 0.72, at)
  return shape * smoothstep(-0.5, 0.3, noise(across / DUNE_WIDTH, along / DUNE_WIDTH, seed + 823))
}

/** Cuts a slope into flat-topped steps with cliffs between them. */
function terraced(height: number, step: number): number {
  const level = Math.floor(height / step)
  return (level + smoothstep(TERRACE_FLAT, 1, height / step - level)) * step
}

/** Metres from the middle of the volcano's crater. */
export function volcanoDistance(x: number, z: number): number {
  const heading = CAMERA.yaw + Math.PI + VOLCANO_TURN
  return Math.hypot(x - Math.sin(heading) * VOLCANO.distance, z - Math.cos(heading) * VOLCANO.distance)
}

function volcano(x: number, z: number): number {
  const distance = volcanoDistance(x, z)
  if (distance > VOLCANO.foot) return 0

  const flank = 1 - Math.max(distance, VOLCANO.crater) / VOLCANO.foot
  return VOLCANO.height * flank ** 1.7 - Math.max(VOLCANO.crater - distance, 0) * 0.5
}

/** Metres from the river's bank. Counts up quickly on the volcano, so lava wells up at its foot instead of cutting it in two. */
export function riverBank({ planet }: MapLayout, river: Course, x: number, z: number): number {
  const bank = bankDistance(river, x, z)
  return planet.volcano ? bank + Math.max(volcano(x, z), 0) * 2 : bank
}

/** The hills before anything is built on them, with mountains past the map edge. */
function hills({ seed, planet }: MapLayout, x: number, z: number): number {
  const { wavelength, octaves, warp, relief } = TERRAIN
  const warpX = noise(x / wavelength, z / wavelength, seed + 401) * warp
  const warpZ = noise(x / wavelength, z / wavelength, seed + 503) * warp

  const rough = smoothstep(-0.5, 0.5, noise(x / RELIEF_WAVELENGTH, z / RELIEF_WAVELENGTH, seed + 601))
  const strength = relief * planet.relief * mix(RELIEF_RANGE[0], RELIEF_RANGE[1], rough)
  let height = fbm((x + warpX) / wavelength, (z + warpZ) / wavelength, seed, octaves) * strength
  if (planet.dunes) height += dune(x, z, seed) * planet.dunes

  const outside = Math.max(Math.abs(x), Math.abs(z)) - HALF_MAP
  if (outside <= BACKDROP.mountains[0]) return height

  // Folding the noise at zero turns its smooth lumps into sharp ridges.
  const ridge = 1 - Math.abs(fbm(x / MOUNTAIN_WAVELENGTH, z / MOUNTAIN_WAVELENGTH, seed + 701, MOUNTAIN_OCTAVES)) * 2.2
  const rise = smoothstep(BACKDROP.mountains[0], BACKDROP.mountains[1], outside)
  const { height: tallest, terrace } = planet.mountains
  const mountain = rise * tallest * Math.max(ridge, 0.15)
  return height + Math.max(terrace ? terraced(mountain, terrace) : mountain, planet.volcano ? volcano(x, z) : 0)
}

/** `hills` with a broad valley along the river, whose floor never drops below the plains. */
function valley({ layout, water }: Land, x: number, z: number): number {
  const height = hills(layout, x, z)
  if (!layout.river) return height

  const above = height - water - PLAIN_ABOVE_WATER
  const plain = water + PLAIN_ABOVE_WATER + (above + Math.sqrt(above * above + PLAIN_ROUNDING * PLAIN_ROUNDING)) / 2

  const bank = riverBank(layout, layout.river, x, z)
  return mix(water + BANK_HEIGHT, plain, smoothstep(0, RIVER.valley, bank))
}

/** Metres of water at the river's middle: shallower at a ford. */
function riverDepth({ planet, crossings }: MapLayout, x: number, z: number): number {
  const { depth } = RIVER_TYPES[planet.river.type]
  return mix(depth, RIVER.fordDepth, fordShare(crossings, x, z))
}

/** Share of their speed soldiers keep at a position: less in the river, unless they are on a bridge. */
export function paceAt(layout: MapLayout, x: number, z: number): number {
  const { river, planet, crossings } = layout
  if (!river || riverBank(layout, river, x, z) >= 0) return 1
  if (crossings.some((crossing) => crossing.bridge && isOnCrossing(crossing, x, z))) return 1

  const drag = 1 - RIVER_TYPES[planet.river.type].pace
  return 1 - drag * mix(1, RIVER.fordDrag, fordShare(crossings, x, z))
}

/** The ground at a height, or the embankment that leads up to a bridge there. */
function embanked({ layout, water }: Land, x: number, z: number, height: number, bank: number): number {
  let raised = height
  for (const crossing of layout.crossings) {
    if (!crossing.bridge) continue

    const { halfLength, halfWidth } = crossing
    const along = Math.abs(alongCrossing(crossing, x, z))
    const beside = Math.abs(besideCrossing(crossing, x, z))
    const deckEnd = halfLength - BRIDGE.ramp
    if (along < deckEnd || along > halfLength || beside > halfWidth + EMBANKMENT_SLOPE) continue

    const ramp = 1 - smoothstep(deckEnd + DECK_OVERLAP, halfLength, along)
    const side = 1 - smoothstep(halfWidth + 1, halfWidth + EMBANKMENT_SLOPE, beside)
    raised = Math.max(raised, mix(height, water + BRIDGE.clearance, ramp * side * smoothstep(0, ABUTMENT_BANK, bank)))
  }

  return raised
}

/** Height of the ground anywhere, on the map or beyond it. */
export function landHeight(land: Land, x: number, z: number): number {
  let height = valley(land, x, z)

  for (const { x: cx, z: cz, inner, outer, height: level } of land.plateaus) {
    const distance = Math.hypot(x - cx, z - cz)
    if (distance < outer) height = mix(level, height, smoothstep(inner, outer, distance))
  }

  const { river } = land.layout
  if (!river) return height

  const bank = riverBank(land.layout, river, x, z)
  if (bank >= BANK_WIDTH) return embanked(land, x, z, height, bank)

  const across = Math.max(1 + bank / RIVER.halfWidth, 0)
  const channel =
    bank < 0
      ? land.water - riverDepth(land.layout, x, z) * (1 - across * across)
      : land.water + BANK_HEIGHT * smoothstep(0, BANK_WIDTH / 2, bank)
  return embanked(land, x, z, mix(channel, height, smoothstep(0, BANK_WIDTH, bank)), bank)
}

function shapeLand(layout: MapLayout): Land {
  const { river, sites } = layout
  const land: Land = { layout, plateaus: [], water: 0 }

  if (river) {
    let total = 0
    const samples = 60
    for (let i = 0; i < samples; i++) {
      const { x, z } = coursePoint(river, ((i + 0.5) / samples) * MAP_SIZE - HALF_MAP, 0)
      total += hills(layout, x, z)
    }
    land.water = total / samples - RIVER_CUT
  }

  const armies = Object.values(FactionId).map((faction) => {
    const { x, z } = deployment(faction).origin
    return { x, z, inner: TERRAIN.deployLevel[0], outer: TERRAIN.deployLevel[1], height: valley(land, x, z) }
  })
  const landmarks = sites.map(({ x, z, radius }) => ({
    x,
    z,
    inner: radius,
    outer: radius * SITE_BLEND,
    height: valley(land, x, z),
  }))

  land.plateaus = [...armies, ...landmarks]
  return land
}

export const LandShape: Resource<Land> = { create: (world) => shapeLand(world.resource(Layout)) }
