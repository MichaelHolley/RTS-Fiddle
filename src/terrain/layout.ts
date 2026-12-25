import type { Resource } from '@dylanebert/shallot'
import { BattleSetup } from '../battleSetup'
import { CAMERA, FIELD, FOREST, MAP_SIZE, RIVER, SITE_TYPES, SiteId } from '../config'
import type { Planet, PropId } from '../config'
import { random } from '../random'
import { nearDeployment } from '../units/deployment'
import type { Point } from '../units/formation'
import { besideCourse, roadDistance } from './course'
import type { Course, Road } from './course'
import { crossingDistance, planCrossings } from './crossings'
import type { Crossing } from './crossings'
import { fbm } from './noise'
import { MapPlanet } from './planet'
import { planRiver, planRoads } from './routes'

const HALF_MAP = MAP_SIZE / 2
const FOREST_OCTAVES = 3
const FOREST_SEED_OFFSET = 7919
const RIVER_SEED_OFFSET = 101
const ROAD_SEED_OFFSET = 211
const CROSSING_SEED_OFFSET = 307

/** Attempts at finding room for a site or field before the map goes without it. */
const SITE_TRIES = 80
const FIELD_TRIES = 30

/** Metres sites reach along the line between the armies, and keep from each other, the river and the map edge. */
const SITE_SPREAD = 170
const SITE_GAP = 14
const FIELD_GAP = 3.5

/** A landmark on levelled ground. `type` indexes `SITE_TYPES`. */
export interface Site extends Point {
  type: SiteId
  radius: number
  yaw: number
}

/** A solar array or crop bed with rows along its local x axis. */
export interface Field extends Point {
  yaw: number
  halfLength: number
  halfWidth: number
  /** What stands on it, one of the planet's `fields`. */
  use: PropId
  site: Site
}

/** Where everything on the map goes, planned before any ground is shaped. */
export interface MapLayout {
  seed: number
  planet: Planet
  river: Course | null
  /** None, one, or two that meet. */
  roads: Road[]
  /** None on a map without a river. */
  crossings: Crossing[]
  sites: Site[]
  fields: Field[]
}

/** Turns a position in a prop's, site's or field's own axes into a world position. */
export function localToWorld({ x, z }: Point, yaw: number, localX: number, localZ: number): Point {
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  return { x: x + localX * cos + localZ * sin, z: z - localX * sin + localZ * cos }
}

export function worldToLocal({ x, z }: Point, yaw: number, worldX: number, worldZ: number): Point {
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  const dx = worldX - x
  const dz = worldZ - z
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
}

/** How deep in a forest a position is: above 0 inside, rising towards the middle. */
export function forestDepth({ seed, planet }: MapLayout, x: number, z: number): number {
  const wooded = fbm(x / FOREST.wavelength, z / FOREST.wavelength, seed + FOREST_SEED_OFFSET, FOREST_OCTAVES)
  return wooded - planet.forestThreshold
}

/** Metres to the edge of the nearest site, negative inside it. */
export function siteDistance(sites: readonly Site[], x: number, z: number): number {
  let nearest = Infinity
  for (const site of sites) nearest = Math.min(nearest, Math.hypot(x - site.x, z - site.z) - site.radius)
  return nearest
}

/** The field a position lies in, `margin` metres of its surroundings included. */
export function fieldAt(fields: readonly Field[], x: number, z: number, margin: number): Field | undefined {
  return fields.find((field) => {
    const local = worldToLocal(field, field.yaw, x, z)
    return Math.abs(local.x) <= field.halfLength + margin && Math.abs(local.z) <= field.halfWidth + margin
  })
}

const between = (rand: () => number, [min, max]: readonly [number, number]): number => min + (max - min) * rand()
const either = (rand: () => number, limit: number): number => (rand() * 2 - 1) * limit

function siteRoom({ river, roads, crossings, sites }: MapLayout, x: number, z: number, radius: number): boolean {
  if (Math.max(Math.abs(x), Math.abs(z)) > HALF_MAP - radius - SITE_GAP) return false
  if (nearDeployment(x, z, radius)) return false
  if (river && Math.abs(besideCourse(river, x, z)) < RIVER.halfWidth + radius + SITE_GAP) return false
  if (roadDistance(roads, x, z) < radius || crossingDistance(crossings, x, z) < radius) return false

  return siteDistance(sites, x, z) > radius + SITE_GAP
}

/** Finds room for a site beside the line between the armies, where units will fight over it. */
function placeSite(layout: MapLayout, type: SiteId, rand: () => number): void {
  const { chance, offset, radius } = SITE_TYPES[type]
  if (rand() >= chance) return

  for (let i = 0; i < SITE_TRIES; i++) {
    const side = between(rand, offset) * (rand() < 0.5 ? -1 : 1)
    const along = either(rand, SITE_SPREAD)
    const x = along * Math.sin(CAMERA.yaw) - side * Math.cos(CAMERA.yaw)
    const z = along * Math.cos(CAMERA.yaw) + side * Math.sin(CAMERA.yaw)
    if (!siteRoom(layout, x, z, radius)) continue

    layout.sites.push({ x, z, type, radius, yaw: rand() * Math.PI * 2 })
    return
  }
}

/** Whether a road runs through a field or closely past it. */
function crossesRoad(roads: readonly Road[], field: Omit<Field, 'use' | 'site'>): boolean {
  return roads.some((road) => {
    // How far the field reaches towards a road running at this angle to its rows.
    const turn = Math.atan2(road.dirX, road.dirZ) - field.yaw
    const reach = Math.abs(Math.cos(turn)) * field.halfLength + Math.abs(Math.sin(turn)) * field.halfWidth
    return roadDistance([road], field.x, field.z) < reach + FIELD_GAP * 2
  })
}

/** Lays out fields around a site, all of them turned to `yaw`. */
function placeFields(layout: MapLayout, site: Site, yaw: number, rand: () => number): void {
  const { planet, river, roads, sites, fields } = layout
  const wanted = SITE_TYPES[site.type].fields

  let placed = 0
  for (let i = 0; i < FIELD_TRIES && placed < wanted; i++) {
    const angle = rand() * Math.PI * 2
    const reach = site.radius + between(rand, FIELD.distance)
    const x = site.x + Math.sin(angle) * reach
    const z = site.z + Math.cos(angle) * reach

    const halfLength = between(rand, FIELD.length) / 2
    const halfWidth = between(rand, FIELD.width) / 2
    const use = planet.fields[Math.floor(rand() * planet.fields.length)]
    const corner = Math.hypot(halfLength, halfWidth)

    if (Math.max(Math.abs(x), Math.abs(z)) > HALF_MAP - corner || nearDeployment(x, z, 0)) continue
    if (river && Math.abs(besideCourse(river, x, z)) < RIVER.halfWidth + corner + FIELD_GAP) continue
    if (crossesRoad(roads, { x, z, yaw, halfLength, halfWidth })) continue
    if (siteDistance(sites, x, z) < halfWidth + FIELD_GAP) continue

    // All fields are turned the same way, so they overlap only if they do along both axes.
    const overlaps = fields.some((other) => {
      const local = worldToLocal(other, yaw, x, z)
      return (
        Math.abs(local.x) < halfLength + other.halfLength + FIELD_GAP &&
        Math.abs(local.z) < halfWidth + other.halfWidth + FIELD_GAP
      )
    })
    if (overlaps) continue

    fields.push({ x, z, yaw, halfLength, halfWidth, use, site })
    placed++
  }
}

export function planMap(seed: number, planet: Planet): MapLayout {
  const rand = random(seed)

  // Rolled even on maps without a river, so changing its chance doesn't move everything else.
  const hasRiver = rand() < planet.river.chance
  const river = planRiver(seed + RIVER_SEED_OFFSET, rand)

  const layout: MapLayout = {
    seed,
    planet,
    river: hasRiver ? river : null,
    roads: [],
    crossings: [],
    sites: [],
    fields: [],
  }
  placeSite(layout, SiteId.Outpost, rand)
  layout.roads = planRoads(seed + ROAD_SEED_OFFSET, layout.river, layout.sites[0], rand)

  // Rolls of their own, so changing the crossings doesn't move everything else.
  layout.crossings = planCrossings(layout.river, layout.roads, layout.sites, random(seed + CROSSING_SEED_OFFSET))

  for (const type of Object.values(SiteId)) if (type !== SiteId.Outpost) placeSite(layout, type, rand)

  // Rows run square to the first road, so units can march in from it.
  const [road] = layout.roads
  const rows = road ? Math.atan2(road.dirX, road.dirZ) : rand() * Math.PI
  for (const site of layout.sites) placeFields(layout, site, rows, rand)

  return layout
}

export const Layout: Resource<MapLayout> = {
  create: (world) => planMap(world.resource(BattleSetup).seed, world.resource(MapPlanet)),
}
