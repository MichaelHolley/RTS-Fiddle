import { ARMY_DISTANCE, RIVER, ROAD } from '../config'
import type { Point } from '../units/formation'
import { mix, noise } from './noise'

/** Metres between the stored points of a course, and how far it is stored to either side of the map center. */
const SAMPLE = 4
const REACH = 2000
const SAMPLES = (REACH * 2) / SAMPLE + 1

/** Metres between a wide and a narrow stretch of the river. */
const BANK_WAVELENGTH = 32

/**
 * A river or road winding across the whole map and beyond: a curve that strays sideways from a straight line through
 * the map center. The curve is stored, so the distance to it is cheap to look up for every ground pixel.
 */
export interface Course {
  seed: number
  /** Unit direction of the straight line. */
  dirX: number
  dirZ: number
  /** Metres the curve lies to the side of the line, per `SAMPLE` metres along it. */
  bends: Float32Array
  /** Metres to the side of the line per metre away from the curve: 1 where they run parallel, more where it veers off. */
  slants: Float32Array
}

/** A course that may begin on the map, where it forks off another road. */
export interface Road extends Course {
  /** Metres along the course where it begins, `-Infinity` if it crosses the whole map. */
  from: number
}

export interface CourseShape {
  /** Radians the straight line is turned to, as in a unit's facing. */
  heading: number
  /** Metres the curve passes beside `through`, or beside the map center. */
  offset: number
  through?: Point
  /** Metres it bends to either side over `wavelength` metres. */
  meander: number
  wavelength: number
  /** Metres it swings out to one side of the first army and to the other side of the second. */
  swing?: number
}

export function makeCourse(shape: CourseShape, seed: number): Course {
  const { heading, offset, through = { x: 0, z: 0 }, meander, wavelength, swing = 0 } = shape
  const dirX = Math.sin(heading)
  const dirZ = Math.cos(heading)

  const curve = (along: number): number =>
    noise(along / wavelength, 0.5, seed) * meander + Math.sin((along / ARMY_DISTANCE) * Math.PI) * swing
  // Only a course that has to pass a certain point is moved there; others keep their bend at the map center.
  const shift = shape.through
    ? through.z * dirX - through.x * dirZ - curve(through.x * dirX + through.z * dirZ) + offset
    : offset

  const bends = Float32Array.from({ length: SAMPLES }, (_, i) => shift + curve(i * SAMPLE - REACH))
  const slants = bends.map((_, i) => {
    const before = Math.max(i - 1, 0)
    const after = Math.min(i + 1, SAMPLES - 1)
    return Math.hypot(1, (bends[after] - bends[before]) / ((after - before) * SAMPLE))
  })

  return { seed, dirX, dirZ, bends, slants }
}

function lookUp(samples: Float32Array, along: number): number {
  const at = Math.min(Math.max((along + REACH) / SAMPLE, 0), SAMPLES - 1)
  const i = Math.min(Math.floor(at), SAMPLES - 2)
  return mix(samples[i], samples[i + 1], at - i)
}

/** Metres along a course's straight line. */
export const alongCourse = (course: Course, x: number, z: number): number => x * course.dirX + z * course.dirZ

/** Metres to the right of the curve, negative to its left; exact only near the curve. */
export function besideCourse(course: Course, x: number, z: number): number {
  const along = alongCourse(course, x, z)
  return (z * course.dirX - x * course.dirZ - lookUp(course.bends, along)) / lookUp(course.slants, along)
}

/** The world position `along` a course and `beside` it. */
export function coursePoint(course: Course, along: number, beside: number): Point {
  const side = lookUp(course.bends, along) + beside * lookUp(course.slants, along)
  return { x: along * course.dirX - side * course.dirZ, z: along * course.dirZ + side * course.dirX }
}

/** Metres from the river's bank, negative in the water. The river widens and narrows along its way. */
export function bankDistance(river: Course, x: number, z: number): number {
  const beside = besideCourse(river, x, z)
  const width = noise(alongCourse(river, x, z) / BANK_WAVELENGTH, beside < 0 ? 3.5 : 9.5, river.seed)
  return Math.abs(beside) - RIVER.halfWidth * (1 + width * RIVER.widthVariation)
}

/** Metres from the edge of the nearest road, negative on it; `Infinity` on a map without roads. */
export function roadDistance(roads: readonly Road[], x: number, z: number): number {
  let nearest = Infinity
  for (const road of roads) {
    const before = Math.max(road.from - alongCourse(road, x, z), 0)
    nearest = Math.min(nearest, Math.hypot(besideCourse(road, x, z), before))
  }
  return nearest - ROAD.halfWidth
}
