import { MAP_SIZE, PROP_TYPES } from '../config'
import type { PropId } from '../config'
import type { Point } from '../units/formation'

const HALF_MAP = MAP_SIZE / 2

const MAX_REACH = Math.max(
  ...Object.values(PROP_TYPES).map(({ solid, scale }) =>
    solid ? (solid.radius + (solid.halfLength ?? 0)) * scale[1] : 0,
  ),
)

/** Metres per grid cell: at least the farthest obstacle plus the distance soldiers look ahead, so lookups stay 3×3. */
const CELL_SIZE = 10
const COLUMNS = Math.ceil(MAP_SIZE / CELL_SIZE)

/**
 * Something soldiers cannot enter: everything within `radius` of the line between its two ends, which lie `endX, endZ`
 * either side of its center. Trees and rocks have both ends in the center, which makes them circles; walls, logs and
 * houses are long. `type` indexes `PROP_TYPES`.
 */
export interface Obstacle extends Point {
  type: PropId
  radius: number
  endX: number
  endZ: number
  yaw: number
  /** Size of the mesh. */
  scale: number
}

export interface ObstacleField {
  list: Obstacle[]
  /** Indices into `list`, bucketed by the grid cell holding each obstacle's center. */
  cells: number[][]
  /** Scratch filled by `findObstacles`. */
  found: Obstacle[]
}

export function createObstacleField(): ObstacleField {
  return { list: [], cells: Array.from({ length: COLUMNS * COLUMNS }, () => []), found: [] }
}

/** The collision shape of a prop standing at a position. */
export function obstacleAt(type: PropId, x: number, z: number, yaw: number, scale: number): Obstacle {
  const { radius, halfLength = 0 } = PROP_TYPES[type].solid ?? { radius: 0 }
  const reach = halfLength * scale
  return { type, x, z, yaw, scale, radius: radius * scale, endX: Math.cos(yaw) * reach, endZ: -Math.sin(yaw) * reach }
}

/** Where on an obstacle's center line `(x, z)` is nearest, from -1 at one end to 1 at the other. */
export function nearestOnLine({ x: cx, z: cz, endX, endZ }: Obstacle, x: number, z: number): number {
  const lengthSquared = endX * endX + endZ * endZ
  if (lengthSquared === 0) return 0
  return Math.min(Math.max(((x - cx) * endX + (z - cz) * endZ) / lengthSquared, -1), 1)
}

/** Metres from `(x, z)` to an obstacle's center line; its edge is `radius` closer. */
function lineDistance(obstacle: Obstacle, x: number, z: number): number {
  const at = nearestOnLine(obstacle, x, z)
  return Math.hypot(x - obstacle.x - obstacle.endX * at, z - obstacle.z - obstacle.endZ * at)
}

const cellOf = (coordinate: number): number =>
  Math.min(Math.max(Math.floor((coordinate + HALF_MAP) / CELL_SIZE), 0), COLUMNS - 1)

/** Fills `field.found` with every obstacle whose edge is closer than `reach` to `(x, z)` and returns how many. */
export function findObstacles(field: ObstacleField, x: number, z: number, reach: number): number {
  const { list, cells, found } = field
  found.length = 0

  const span = Math.ceil((reach + MAX_REACH) / CELL_SIZE)
  const column = cellOf(x)
  const row = cellOf(z)

  for (let r = Math.max(row - span, 0); r <= Math.min(row + span, COLUMNS - 1); r++) {
    for (let c = Math.max(column - span, 0); c <= Math.min(column + span, COLUMNS - 1); c++) {
      for (const index of cells[r * COLUMNS + c]) {
        const obstacle = list[index]
        if (lineDistance(obstacle, x, z) - obstacle.radius < reach) found.push(obstacle)
      }
    }
  }

  return found.length
}

/** Whether a circle of `radius` around `(x, z)` overlaps any obstacle. */
export function isBlocked(field: ObstacleField, x: number, z: number, radius: number): boolean {
  return findObstacles(field, x, z, radius) > 0
}

/** Moves `point` to the nearest spot where a circle of `radius` around it touches no obstacle. */
export function pushOutOfObstacles(field: ObstacleField, point: Point, radius: number): void {
  const count = findObstacles(field, point.x, point.z, radius)

  // OBSTACLE_GAP keeps obstacles a soldier apart, so leaving one never lands inside another.
  for (let i = 0; i < count; i++) {
    const obstacle = field.found[i]
    const at = nearestOnLine(obstacle, point.x, point.z)
    const x = obstacle.x + obstacle.endX * at
    const z = obstacle.z + obstacle.endZ * at

    const dx = point.x - x
    const dz = point.z - z
    const distance = Math.hypot(dx, dz)
    const clearance = obstacle.radius + radius
    if (distance >= clearance) continue

    if (distance > 1e-6) {
      point.x = x + (dx * clearance) / distance
      point.z = z + (dz * clearance) / distance
      continue
    }

    // Exactly on the center line there is no nearest side: leave square to the line.
    const length = Math.hypot(obstacle.endX, obstacle.endZ)
    point.x = x + (length === 0 ? clearance : (-obstacle.endZ / length) * clearance)
    point.z = z + (length === 0 ? 0 : (obstacle.endX / length) * clearance)
  }
}

/** Metres between the edges of two obstacles, negative where they overlap. */
export function gapBetween(a: Obstacle, b: Obstacle): number {
  const cross = a.endX * b.endZ - a.endZ * b.endX
  const dx = b.x - a.x
  const dz = b.z - a.z

  if (cross !== 0) {
    const onA = (dx * b.endZ - dz * b.endX) / cross
    const onB = (dx * a.endZ - dz * a.endX) / cross
    if (Math.abs(onA) <= 1 && Math.abs(onB) <= 1) return -a.radius - b.radius
  }

  // Lines that don't cross are nearest at one of their four ends.
  const nearest = Math.min(
    lineDistance(a, b.x + b.endX, b.z + b.endZ),
    lineDistance(a, b.x - b.endX, b.z - b.endZ),
    lineDistance(b, a.x + a.endX, a.z + a.endZ),
    lineDistance(b, a.x - a.endX, a.z - a.endZ),
  )
  return nearest - a.radius - b.radius
}

/** Adds an obstacle unless it would come closer than `gap` to another; returns whether it fit. */
export function placeObstacle(field: ObstacleField, obstacle: Obstacle, gap: number): boolean {
  const reach = obstacle.radius + Math.hypot(obstacle.endX, obstacle.endZ) + gap
  const count = findObstacles(field, obstacle.x, obstacle.z, reach)
  for (let i = 0; i < count; i++) if (gapBetween(obstacle, field.found[i]) < gap) return false

  field.cells[cellOf(obstacle.z) * COLUMNS + cellOf(obstacle.x)].push(field.list.length)
  field.list.push(obstacle)
  return true
}
