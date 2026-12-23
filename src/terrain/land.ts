import type { Resource } from '@dylanebert/shallot'
import { BACKDROP, FactionId, MAP_SIZE, RIVER, TERRAIN } from '../config'
import { deployment } from '../units/deployment'
import { bankDistance, besideCourse, coursePoint, Layout } from './layout'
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

const MOUNTAIN_WAVELENGTH = 520
const MOUNTAIN_OCTAVES = 2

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

/** The hills before anything is built on them, with mountains past the map edge. */
function hills({ seed, biome }: MapLayout, x: number, z: number): number {
  const { wavelength, octaves, warp, relief } = TERRAIN
  const warpX = noise(x / wavelength, z / wavelength, seed + 401) * warp
  const warpZ = noise(x / wavelength, z / wavelength, seed + 503) * warp

  const rough = smoothstep(-0.5, 0.5, noise(x / RELIEF_WAVELENGTH, z / RELIEF_WAVELENGTH, seed + 601))
  const strength = relief * biome.relief * mix(RELIEF_RANGE[0], RELIEF_RANGE[1], rough)
  const height = fbm((x + warpX) / wavelength, (z + warpZ) / wavelength, seed, octaves) * strength

  const outside = Math.max(Math.abs(x), Math.abs(z)) - HALF_MAP
  if (outside <= BACKDROP.mountains[0]) return height

  // Folding the noise at zero turns its smooth lumps into sharp ridges.
  const ridge = 1 - Math.abs(fbm(x / MOUNTAIN_WAVELENGTH, z / MOUNTAIN_WAVELENGTH, seed + 701, MOUNTAIN_OCTAVES)) * 2.2
  const rise = smoothstep(BACKDROP.mountains[0], BACKDROP.mountains[1], outside)
  return height + rise * BACKDROP.mountainHeight * Math.max(ridge, 0.15)
}

/** `hills` with a broad valley along the river, whose floor never drops below the plains. */
function valley({ layout, water }: Land, x: number, z: number): number {
  const height = hills(layout, x, z)
  if (!layout.river) return height

  const above = height - water - PLAIN_ABOVE_WATER
  const plain = water + PLAIN_ABOVE_WATER + (above + Math.sqrt(above * above + PLAIN_ROUNDING * PLAIN_ROUNDING)) / 2

  const bank = bankDistance(layout.river, x, z)
  return mix(water + BANK_HEIGHT, plain, smoothstep(0, RIVER.valley, bank))
}

/** Metres of water at the river's middle: shallower where the road fords it, next to nothing under ice. */
function riverDepth({ biome, road }: MapLayout, x: number, z: number): number {
  if (biome.frozen) return RIVER.fordDepth
  return mix(RIVER.fordDepth, RIVER.depth, smoothstep(5, 14, Math.abs(besideCourse(road, x, z))))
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

  const bank = bankDistance(river, x, z)
  if (bank >= BANK_WIDTH) return height

  const across = Math.max(1 + bank / RIVER.halfWidth, 0)
  const channel =
    bank < 0
      ? land.water - riverDepth(land.layout, x, z) * (1 - across * across)
      : land.water + BANK_HEIGHT * smoothstep(0, BANK_WIDTH / 2, bank)
  return mix(channel, height, smoothstep(0, BANK_WIDTH, bank))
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
