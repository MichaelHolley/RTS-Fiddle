import { BRIDGE, MAP_SIZE, RIVER, ROAD } from '../config'
import type { Point } from '../units/formation'
import { alongCourse, bankDistance, besideCourse, coursePoint } from './course'
import type { Course, Road } from './course'
import { smoothstep } from './noise'
import { CHECK_STEP, pointsOnMap } from './routes'

const HALF_MAP = MAP_SIZE / 2

/** Metres a ford reaches up each bank, so its ends stay clear of trees and rocks. */
export const FORD_APPROACH = 6
/** Metres beside a ford over which the river deepens. */
const FORD_FADE = 8
/** Metres of dry ground between the river and the deck's ends. */
const ABUTMENT = 1.5
/** Most metres from the middle of a crossing to dry ground; a road that only grazes the river never gets there. */
const FORD_REACH = 25
/** Metres crossings keep from the map edge, so a unit has room to form up at both ends. */
const EDGE_ROOM = 50

/** A straight strip across the river where units get over it more easily: a shallow ford, or a bridge. */
export interface Crossing extends Point {
  bridge: boolean
  /** Unit direction from one end to the other. */
  dirX: number
  dirZ: number
  /** Metres from its middle to its ends, and to its sides. */
  halfLength: number
  halfWidth: number
}

export const alongCrossing = ({ x: cx, z: cz, dirX, dirZ }: Crossing, x: number, z: number): number =>
  (x - cx) * dirX + (z - cz) * dirZ

export const besideCrossing = ({ x: cx, z: cz, dirX, dirZ }: Crossing, x: number, z: number): number =>
  (z - cz) * dirX - (x - cx) * dirZ

/** The position `along` a crossing from its middle and `beside` it. */
export function crossingPoint({ x, z, dirX, dirZ }: Crossing, along: number, beside: number): Point {
  return { x: x + along * dirX - beside * dirZ, z: z + along * dirZ + beside * dirX }
}

/** Metres from the nearest crossing, 0 on it; `Infinity` without crossings. */
export function crossingDistance(crossings: readonly Crossing[], x: number, z: number): number {
  let nearest = Infinity
  for (const crossing of crossings) {
    const along = Math.max(Math.abs(alongCrossing(crossing, x, z)) - crossing.halfLength, 0)
    const beside = Math.max(Math.abs(besideCrossing(crossing, x, z)) - crossing.halfWidth, 0)
    nearest = Math.min(nearest, Math.hypot(along, beside))
  }

  return nearest
}

/** Whether a position is on this crossing. */
export const isOnCrossing = (crossing: Crossing, x: number, z: number): boolean =>
  Math.abs(alongCrossing(crossing, x, z)) <= crossing.halfLength &&
  Math.abs(besideCrossing(crossing, x, z)) <= crossing.halfWidth

/** How much of a ford a position in the river is: 1 where it is shallowest, 0 in the open river `fade` metres beside it. */
export function fordShare(crossings: readonly Crossing[], x: number, z: number, fade = FORD_FADE): number {
  let share = 0
  for (const crossing of crossings) {
    if (crossing.bridge || Math.abs(alongCrossing(crossing, x, z)) > crossing.halfLength) continue
    const beside = Math.abs(besideCrossing(crossing, x, z)) - crossing.halfWidth
    share = Math.max(share, 1 - smoothstep(0, fade, beside))
  }

  return share
}

/** Metres from `(x, z)` in a direction until a strip's whole width has left the river. */
function reachBank(river: Course, { x, z }: Point, dirX: number, dirZ: number, halfWidth: number): number {
  const sides = [-1, -0.5, 0, 0.5, 1].map((side) => side * halfWidth)

  for (let reach = 0; reach < FORD_REACH; reach++) {
    const dry = sides.every(
      (side) => bankDistance(river, x + dirX * reach - dirZ * side, z + dirZ * reach + dirX * side) > 0,
    )
    if (dry) return reach
  }

  return FORD_REACH
}

/** A ford or bridge along the line through `at`, which ends a little way past both banks. */
function spanRiver(river: Course, at: Point, heading: Point, bridge: boolean): Crossing {
  const halfWidth = bridge ? BRIDGE.halfWidth : RIVER.fordHalfWidth
  const approach = bridge ? BRIDGE.ramp + ABUTMENT : FORD_APPROACH
  const length = Math.hypot(heading.x, heading.z)
  const dirX = heading.x / length
  const dirZ = heading.z / length

  const ahead = reachBank(river, at, dirX, dirZ, halfWidth)
  const back = reachBank(river, at, -dirX, -dirZ, halfWidth)
  const middle = (ahead - back) / 2
  return {
    bridge,
    x: at.x + dirX * middle,
    z: at.z + dirZ * middle,
    dirX,
    dirZ,
    halfLength: (ahead + back) / 2 + approach,
    halfWidth,
  }
}

const inside = ({ x, z }: Point, margin: number): boolean => Math.max(Math.abs(x), Math.abs(z)) <= HALF_MAP - margin

/** The stretches of a road that lie in the river, as metres along it where each begins and ends. */
function wetStretches(road: Road, river: Course): [number, number][] {
  const stretches: [number, number][] = []
  let last = -Infinity

  for (const { x, z } of pointsOnMap(road, road.from)) {
    if (bankDistance(river, x, z) >= ROAD.halfWidth) continue

    const along = alongCourse(road, x, z)
    if (along - last > CHECK_STEP * 1.5) stretches.push([along, along])
    else stretches[stretches.length - 1][1] = along
    last = along
  }

  return stretches
}

/** Ground taken by a site. */
interface Clearing extends Point {
  radius: number
}

/** A bridge has to be short, end on open ground and stand clear of other crossings. */
function hasRoom(bridge: Crossing, crossings: readonly Crossing[], sites: readonly Clearing[]): boolean {
  const { halfLength } = bridge
  if (halfLength * 2 > BRIDGE.maxLength) return false
  if (![-halfLength, halfLength].every((end) => inside(crossingPoint(bridge, end, 0), EDGE_ROOM))) return false
  if (crossings.some(({ x, z }) => Math.hypot(x - bridge.x, z - bridge.z) < BRIDGE.maxLength)) return false

  return sites.every(({ x, z, radius }) => crossingDistance([bridge], x, z) > radius)
}

/**
 * Bridges some of the places where a road meets the river and makes the others fords. Then adds fords along the rest of
 * the river until none of it is farther than `RIVER.fordSpacing` from a crossing, so there is always at least one ford.
 */
export function planCrossings(
  river: Course | null,
  roads: readonly Road[],
  sites: readonly Clearing[],
  rand: () => number,
): Crossing[] {
  const crossings: Crossing[] = []
  if (!river) return crossings

  for (const road of roads) {
    for (const [begin, end] of wetStretches(road, river)) {
      const from = coursePoint(road, begin - CHECK_STEP, 0)
      const to = coursePoint(road, end + CHECK_STEP, 0)
      const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }
      const heading = { x: to.x - from.x, z: to.z - from.z }

      const bridge = spanRiver(river, middle, heading, true)
      const crosses = besideCourse(river, from.x, from.z) * besideCourse(river, to.x, to.z) < 0
      const bridged = rand() < BRIDGE.chance && crosses && hasRoom(bridge, crossings, sites)
      crossings.push(bridged ? bridge : spanRiver(river, middle, heading, false))
    }
  }

  const spots = pointsOnMap(river).filter((spot) => inside(spot, EDGE_ROOM))
  while (spots.length > 0) {
    const free = spots.filter(({ x, z }) =>
      crossings.every((other) => Math.hypot(x - other.x, z - other.z) > RIVER.fordSpacing),
    )
    if (free.length === 0 && crossings.some(({ bridge }) => !bridge)) break

    const choice = free.length > 0 ? free : spots
    const spot = choice[Math.floor(rand() * choice.length)]
    const along = alongCourse(river, spot.x, spot.z)
    const before = coursePoint(river, along - CHECK_STEP, 0)
    const after = coursePoint(river, along + CHECK_STEP, 0)

    // Square to the river.
    const heading = { x: before.z - after.z, z: after.x - before.x }
    crossings.push(spanRiver(river, spot, heading, false))
  }

  return crossings
}
