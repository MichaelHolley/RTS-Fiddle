import { expect, test } from 'bun:test'
import { PlanetId, PLANETS, OBSTACLE_GAP, PropId, SOLDIER_RADIUS } from '../config'
import { planetOf } from './planet'
import { createObstacleField, gapBetween, isBlocked, obstacleAt, placeObstacle, pushOutOfObstacles } from './collision'
import { nearDeployment, planMap } from './layout'
import { placeObstacles } from './obstacles'

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1)
/** Metres lost to rounding. */
const TOLERANCE = 1e-6

test('every map leaves soldiers a way between obstacles and open ground to deploy on', () => {
  for (const seed of SEEDS) {
    const { list } = placeObstacles(planMap(seed, planetOf(seed)))
    expect(list.length).toBeGreaterThan(0)

    const tight = list.flatMap((a, i) => {
      const crowding = list.slice(i + 1).filter((b) => {
        // The gap itself is slow to compute, and no two obstacles reach this far.
        const near = Math.abs(a.x - b.x) < 20 && Math.abs(a.z - b.z) < 20
        return near && gapBetween(a, b) < OBSTACLE_GAP - TOLERANCE
      })
      return crowding.map((b) => ({ seed, a, b }))
    })
    expect(tight).toEqual([])

    const inTheWay = list.filter(({ x, z, radius }) => nearDeployment(x, z, radius))
    expect(inTheWay).toEqual([])
  }
})

test('the first seeds cover every planet', () => {
  expect(new Set(SEEDS.map(planetOf)).size).toBe(Object.keys(PlanetId).length)
  expect(Object.values(PLANETS)).toContain(planetOf(1))
})

test('soldiers pushed out of a long obstacle end up at its nearest edge', () => {
  const wall = obstacleAt(PropId.Hangar, 3, -4, 0.7, 1)
  const field = createObstacleField()
  expect(placeObstacle(field, wall, OBSTACLE_GAP)).toBe(true)
  expect(placeObstacle(field, wall, OBSTACLE_GAP)).toBe(false)

  // From end to end along its center line, and a little to either side of it.
  for (let along = -1.2; along <= 1.2; along += 0.1) {
    for (const aside of [-1, -0.01, 0, 0.01, 1]) {
      const point = {
        x: wall.x + wall.endX * along + Math.sin(wall.yaw) * aside,
        z: wall.z + wall.endZ * along + Math.cos(wall.yaw) * aside,
      }
      const start = { ...point }

      pushOutOfObstacles(field, point, SOLDIER_RADIUS)
      expect(isBlocked(field, point.x, point.z, SOLDIER_RADIUS - TOLERANCE)).toBe(false)
      const moved = Math.hypot(point.x - start.x, point.z - start.z)
      expect(moved).toBeLessThanOrEqual(wall.radius + SOLDIER_RADIUS + TOLERANCE)
    }
  }
})
