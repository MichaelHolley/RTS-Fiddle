import type { Resource } from '@dylanebert/shallot'
import { BattleSetup } from '../battleSetup'
import {
  CAMERA,
  DEPLOY_CLEAR_RADIUS,
  FactionId,
  FIELD,
  FOREST,
  MAP_SIZE,
  RIVER,
  ROAD,
  SITE_TYPES,
  SiteId,
} from '../config'
import type { Planet, PropId } from '../config'
import { random } from '../random'
import { deployment } from '../units/deployment'
import type { Point } from '../units/formation'
import { MapPlanet } from './planet'
import { fbm, noise } from './noise'

const HALF_MAP = MAP_SIZE / 2
const FOREST_OCTAVES = 3
const FOREST_SEED_OFFSET = 7919

/** Attempts at finding room for a site or field before the map goes without it. */
const SITE_TRIES = 80
const FIELD_TRIES = 30

/** Metres sites reach along the line between the armies, and keep from each other, the river and the map edge. */
const SITE_SPREAD = 170
const SITE_GAP = 14
/** Metres between a wide and a narrow stretch of the river. */
const BANK_WAVELENGTH = 32
/** Metres between an outpost's center and the road through it. */
const STREET_OFFSET = 9
const FIELD_GAP = 3.5

/** Radians the river strays from running square between the armies, and the road from joining them. */
const RIVER_TURN = 0.3
const ROAD_TURN = 0.2
/** Farthest the road passes from the map center when it has no outpost to lead to. */
const ROAD_OFFSET = 70

const DEPLOY_ORIGINS = Object.values(FactionId).map((faction) => deployment(faction).origin)

/**
 * A river or road winding across the whole map and beyond: the curve lies `offset` plus some noise to the side of a
 * straight line through the map center, so the distance to it is cheap to compute for every ground pixel.
 */
export interface Course {
  /** Unit direction it runs in. */
  dirX: number
  dirZ: number
  offset: number
  meander: number
  wavelength: number
  seed: number
}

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
  road: Course
  sites: Site[]
  fields: Field[]
}

/** Metres along a course's straight line, and to the right of the curve itself; the sign tells the side. */
export const alongCourse = (course: Course, x: number, z: number): number => x * course.dirX + z * course.dirZ

function bend({ offset, meander, wavelength, seed }: Course, along: number): number {
  return offset + noise(along / wavelength, 0.5, seed) * meander
}

export function besideCourse(course: Course, x: number, z: number): number {
  return z * course.dirX - x * course.dirZ - bend(course, alongCourse(course, x, z))
}

/** Metres from the river's bank, negative in the water. The river widens and narrows along its way. */
export function bankDistance(river: Course, x: number, z: number): number {
  const beside = besideCourse(river, x, z)
  const width = noise(alongCourse(river, x, z) / BANK_WAVELENGTH, beside < 0 ? 3.5 : 9.5, river.seed)
  return Math.abs(beside) - RIVER.halfWidth * (1 + width * RIVER.widthVariation)
}

/** The world position `along` a course and `beside` it. */
export function coursePoint(course: Course, along: number, beside: number): Point {
  const side = bend(course, along) + beside
  return { x: along * course.dirX - side * course.dirZ, z: along * course.dirZ + side * course.dirX }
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

export function nearDeployment(x: number, z: number, radius: number): boolean {
  return DEPLOY_ORIGINS.some((origin) => Math.hypot(x - origin.x, z - origin.z) < DEPLOY_CLEAR_RADIUS + radius)
}

const between = (rand: () => number, [min, max]: readonly [number, number]): number => min + (max - min) * rand()
const either = (rand: () => number, limit: number): number => (rand() * 2 - 1) * limit

function makeCourse(
  heading: number,
  offset: number,
  shape: { meander: number; wavelength: number },
  seed: number,
): Course {
  const { meander, wavelength } = shape
  return { dirX: Math.sin(heading), dirZ: Math.cos(heading), offset, meander, wavelength, seed }
}

function siteRoom(layout: Omit<MapLayout, 'road'>, road: Course | null, x: number, z: number, radius: number): boolean {
  const { river, sites } = layout
  if (Math.max(Math.abs(x), Math.abs(z)) > HALF_MAP - radius - SITE_GAP) return false
  if (nearDeployment(x, z, radius)) return false
  if (river && Math.abs(besideCourse(river, x, z)) < RIVER.halfWidth + radius + SITE_GAP) return false
  if (road && Math.abs(besideCourse(road, x, z)) < ROAD.halfWidth + radius) return false

  return siteDistance(sites, x, z) > radius + SITE_GAP
}

/** Finds room for a site beside the line between the armies, where units will fight over it. */
function placeSite(layout: Omit<MapLayout, 'road'>, road: Course | null, type: SiteId, rand: () => number): void {
  const { chance, offset, radius } = SITE_TYPES[type]
  if (rand() >= chance) return

  for (let i = 0; i < SITE_TRIES; i++) {
    const side = between(rand, offset) * (rand() < 0.5 ? -1 : 1)
    const along = either(rand, SITE_SPREAD)
    const x = along * Math.sin(CAMERA.yaw) - side * Math.cos(CAMERA.yaw)
    const z = along * Math.cos(CAMERA.yaw) + side * Math.sin(CAMERA.yaw)
    if (!siteRoom(layout, road, x, z, radius)) continue

    layout.sites.push({ x, z, type, radius, yaw: rand() * Math.PI * 2 })
    return
  }
}

function placeFields(layout: MapLayout, site: Site, rand: () => number): void {
  const { planet, river, road, sites, fields } = layout
  // Rows run square to the road, so units can march in from it.
  const yaw = Math.atan2(road.dirX, road.dirZ)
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
    if (Math.abs(besideCourse(road, x, z)) < ROAD.halfWidth + halfLength + FIELD_GAP * 2) continue
    if (siteDistance(sites, x, z) < halfWidth + FIELD_GAP) continue

    // Fields share the road's direction, so they overlap only if they do along both axes.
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
  const riverHeading = CAMERA.yaw + Math.PI / 2 + either(rand, RIVER_TURN)
  const river = makeCourse(riverHeading, either(rand, RIVER.maxOffset), RIVER, seed + 101)

  const plan = { seed, planet, river: hasRiver ? river : null, sites: [] as Site[], fields: [] as Field[] }
  placeSite(plan, null, SiteId.Outpost, rand)

  const road = makeCourse(CAMERA.yaw + either(rand, ROAD_TURN), either(rand, ROAD_OFFSET), ROAD, seed + 211)
  const [outpost] = plan.sites
  if (outpost) road.offset += besideCourse(road, outpost.x, outpost.z) + STREET_OFFSET

  for (const type of Object.values(SiteId)) if (type !== SiteId.Outpost) placeSite(plan, road, type, rand)

  const layout: MapLayout = { ...plan, road }
  for (const site of layout.sites) placeFields(layout, site, rand)
  return layout
}

export const Layout: Resource<MapLayout> = {
  create: (world) => planMap(world.resource(BattleSetup).seed, world.resource(MapPlanet)),
}
