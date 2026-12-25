import { CAMERA, MAP_SIZE, RIVER, RIVER_COURSES, ROAD, ROAD_COURSES } from '../config'
import type { CourseType } from '../config'
import { nearDeployment } from '../units/deployment'
import type { Point } from '../units/formation'
import { alongCourse, bankDistance, coursePoint, makeCourse } from './course'
import type { Course, CourseShape, Road } from './course'

const HALF_MAP = MAP_SIZE / 2
/** Metres from the map center to its corners, the farthest a course runs on the map. */
const HALF_DIAGONAL = HALF_MAP * Math.SQRT2

/** Attempts at finding a course that keeps its distance from what is already there. */
const TRIES = 40
/** Metres between the points where a new course is checked. */
export const CHECK_STEP = 5

/** Metres between an outpost's center and each road through it. */
const STREET_OFFSET = 9
/** Metres along the first road between an outpost, or the middle of the map, and the junction. */
const JUNCTION_OFFSET = 14
/** Radians a second road strays from leaving the first one squarely. */
const JUNCTION_TURN = 0.5

const between = (rand: () => number, [min, max]: readonly [number, number]): number => min + (max - min) * rand()
const either = (rand: () => number, value: number): number => (rand() < 0.5 ? -value : value)

function pickType(types: readonly CourseType[], rand: () => number): CourseType {
  let roll = rand() * types.reduce((sum, { weight }) => sum + weight, 0)
  return types.find(({ weight }) => (roll -= weight) < 0) ?? types[0]
}

/** Rolls a course of the given type, mirrored either way. */
function rollShape(type: CourseType, wavelength: number, rand: () => number): CourseShape {
  return {
    heading: CAMERA.yaw + either(rand, between(rand, type.turn)),
    offset: either(rand, between(rand, type.offset)),
    meander: between(rand, type.meander),
    swing: either(rand, between(rand, type.swing ?? [0, 0])),
    wavelength,
  }
}

/** The points of a course that lie on the map. */
export function pointsOnMap(course: Course, from = -Infinity): Point[] {
  const points: Point[] = []
  for (let along = Math.max(from, -HALF_DIAGONAL); along <= HALF_DIAGONAL; along += CHECK_STEP) {
    const point = coursePoint(course, along, 0)
    if (Math.max(Math.abs(point.x), Math.abs(point.z)) <= HALF_MAP) points.push(point)
  }
  return points
}

/** Rolls a river that leaves both armies dry ground to deploy on. */
export function planRiver(seed: number, rand: () => number): Course {
  const type = pickType(RIVER_COURSES, rand)
  const reach = RIVER.halfWidth * (1 + RIVER.widthVariation)

  for (let i = 0; i < TRIES; i++) {
    const river = makeCourse(rollShape(type, RIVER.wavelength, rand), seed)
    if (!pointsOnMap(river).some(({ x, z }) => nearDeployment(x, z, reach))) return river
  }

  // Straight across the middle is always clear of both armies.
  return makeCourse({ heading: CAMERA.yaw + Math.PI / 2, offset: 0, meander: 0, wavelength: RIVER.wavelength }, seed)
}

/** Whether a road only crosses the river instead of running along in it. */
function fordsRiver(road: Road, river: Course | null): boolean {
  if (!river) return true

  const wet = pointsOnMap(road, road.from).filter(({ x, z }) => bankDistance(river, x, z) < ROAD.halfWidth)
  return wet.length * CHECK_STEP <= ROAD.maxFord
}

/** A second road that crosses the first or forks off it, by the outpost if there is one. */
function planJunction(
  main: Road,
  heading: number,
  river: Course | null,
  outpost: Point | undefined,
  seed: number,
  rand: () => number,
): Road | null {
  const middle = outpost ? alongCourse(main, outpost.x, outpost.z) : 0
  const forks = rand() < ROAD.forkChance

  for (let i = 0; i < TRIES; i++) {
    const junction = coursePoint(main, middle + either(rand, JUNCTION_OFFSET), 0)
    const shape = {
      heading: heading + either(rand, Math.PI / 2) + either(rand, rand() * JUNCTION_TURN),
      offset: 0,
      through: junction,
      meander: between(rand, ROAD.branchMeander),
      wavelength: ROAD.wavelength,
    }

    const course = makeCourse(shape, seed)
    const road = { ...course, from: forks ? alongCourse(course, junction.x, junction.z) : -Infinity }
    if (fordsRiver(road, river)) return road
  }

  return null
}

/** Rolls no road, one, or two that meet. The first in the list leads through the outpost, if there is one. */
export function planRoads(seed: number, river: Course | null, outpost: Point | undefined, rand: () => number): Road[] {
  if (rand() >= ROAD.chance) return []

  for (let i = 0; i < TRIES; i++) {
    const shape = rollShape(pickType(ROAD_COURSES, rand), ROAD.wavelength, rand)
    if (outpost) Object.assign(shape, { through: outpost, offset: either(rand, STREET_OFFSET) })

    const main = { ...makeCourse(shape, seed), from: -Infinity }
    if (!fordsRiver(main, river)) continue
    if (rand() >= ROAD.junctionChance) return [main]

    const second = planJunction(main, shape.heading, river, outpost, seed + 1, rand)
    return second ? [main, second] : [main]
  }

  return []
}
