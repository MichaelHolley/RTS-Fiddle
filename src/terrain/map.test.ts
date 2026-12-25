import { expect, test } from 'bun:test'
import {
  BRIDGE,
  FORMATION_SPACING,
  MAP_SIZE,
  OBSTACLE_GAP,
  PlanetId,
  PLANETS,
  PropId,
  RIVER,
  SOLDIER_RADIUS,
  UNIT_TYPES,
} from '../config'
import { nearDeployment } from '../units/deployment'
import { planetOf } from './planet'
import { createObstacleField, gapBetween, isBlocked, obstacleAt, placeObstacle, pushOutOfObstacles } from './collision'
import { bankDistance, coursePoint } from './course'
import { crossingDistance } from './crossings'
import { planMap, siteDistance } from './layout'
import { placeObstacles } from './obstacles'
import { pointsOnMap } from './routes'

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1)
/** Metres lost to rounding. */
const TOLERANCE = 1e-6

test('every map leaves soldiers a way between obstacles and open ground to deploy on', () => {
  for (const seed of SEEDS) {
    const map = planMap(seed, planetOf(seed))
    const { list } = placeObstacles(map)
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

    const onCrossing = list.filter(({ x, z, radius }) => crossingDistance(map.crossings, x, z) < radius)
    expect(onCrossing).toEqual([])
  }
})

test('no river runs where an army deploys or through a landmark', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const { river, sites } = planMap(seed, planetOf(seed))
    if (!river) continue

    for (let along = -MAP_SIZE; along <= MAP_SIZE; along += 4) {
      const { x, z } = coursePoint(river, along, 0)
      if (Math.max(Math.abs(x), Math.abs(z)) > MAP_SIZE / 2) continue

      const flooded = nearDeployment(x, z, RIVER.halfWidth) || siteDistance(sites, x, z) < RIVER.halfWidth
      expect({ seed, along, flooded }).toEqual({ seed, along, flooded: false })
    }
  }
})

test('every river has a ford, and every road crosses it at a ford or bridge a whole unit fits on', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const { river, roads, crossings } = planMap(seed, planetOf(seed))
    if (!river) {
      expect(crossings).toEqual([])
      continue
    }
    expect(crossings.some(({ bridge }) => !bridge)).toBe(true)

    const drowned = roads
      .flatMap((road) => pointsOnMap(road, road.from))
      .filter(({ x, z }) => bankDistance(river, x, z) < 0 && crossingDistance(crossings, x, z) > 0)
    expect({ seed, drowned }).toEqual({ seed, drowned: [] })
  }

  for (const { startFiles } of Object.values(UNIT_TYPES)) {
    const width = (startFiles - 1) * FORMATION_SPACING + SOLDIER_RADIUS * 2
    expect(Math.min(RIVER.fordHalfWidth, BRIDGE.halfWidth) * 2).toBeGreaterThanOrEqual(width)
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
