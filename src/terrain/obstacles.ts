import type { Resource } from '@dylanebert/shallot'
import { FIELD, MAP_SIZE, OBSTACLE_GAP, PROP_TYPES, PropId, ROAD, SITE_TYPES } from '../config'
import type { SitePart } from '../config'
import { random } from '../random'
import { nearDeployment } from '../units/deployment'
import { createObstacleField, obstacleAt, placeObstacle } from './collision'
import type { ObstacleField } from './collision'
import { bankDistance, coursePoint, roadDistance } from './course'
import type { Road } from './course'
import { crossingDistance } from './crossings'
import { Layout, localToWorld } from './layout'
import type { Field, MapLayout, Site } from './layout'
import { scatterProp } from './scatter'

const HALF_MAP = MAP_SIZE / 2
const SITE_SEED_OFFSET = 60_013

/** Tries per piece of a site before it is left out. */
const PART_TRIES = 6
/** Share of its slice of the circle a piece may stray from an even spread. */
const PART_JITTER = 0.35
/** Metres from the edge of the road to its light posts. */
const BEACON_VERGE = 1
/** Metres between the pieces of a site, wide enough for a few files of soldiers. */
const SITE_PIECE_GAP = 2

const between = (rand: () => number, [min, max]: readonly [number, number]): number => min + (max - min) * rand()

/** Adds a solid prop unless it would crowd another, block a road or crossing, or stand where an army deploys. */
function place(
  field: ObstacleField,
  layout: MapLayout,
  type: PropId,
  { x, z }: { x: number; z: number },
  yaw: number,
  scale: number,
  gap: number,
): boolean {
  const obstacle = obstacleAt(type, x, z, yaw, scale)
  const { radius, endX, endZ } = obstacle
  if (nearDeployment(x, z, radius + Math.hypot(endX, endZ))) return false

  const inTheWay = [-1, 0, 1].some((end) => {
    const [px, pz] = [x + endX * end, z + endZ * end]
    return roadDistance(layout.roads, px, pz) < radius || crossingDistance(layout.crossings, px, pz) < radius
  })
  return !inTheWay && placeObstacle(field, obstacle, gap)
}

/** Which way a piece standing at `angle` around its site turns. A prop's front looks along its local z axis. */
function headingOf({ facing }: SitePart, site: Site, angle: number, rand: () => number): number {
  if (facing === 'anywhere') return rand() * Math.PI * 2
  if (facing === 'site') return site.yaw
  return facing === 'outward' ? angle : angle + Math.PI
}

function buildPart(field: ObstacleField, layout: MapLayout, site: Site, part: SitePart, rand: () => number): void {
  const { prop, distance, facing } = part
  const count = Math.round(between(rand, part.count))
  const start = site.yaw + rand() * Math.PI * 2

  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < PART_TRIES; attempt++) {
      const jitter = facing === 'anywhere' || attempt > 0 ? (rand() - 0.5) * 2 * PART_JITTER : 0
      const angle = start + ((i + jitter) / count) * Math.PI * 2
      const at = localToWorld(site, angle, 0, between(rand, distance))

      const yaw = headingOf(part, site, angle, rand)
      if (place(field, layout, prop, at, yaw, between(rand, PROP_TYPES[prop].scale), SITE_PIECE_GAP)) break
    }
  }
}

/** Fills a field with rows of solar panels; crops are only decoration, see `groundCover.ts`. */
function buildArray(field: ObstacleField, layout: MapLayout, plot: Field): void {
  const { solid } = PROP_TYPES[plot.use]
  if (!solid) return

  const step = ((solid.halfLength ?? 0) + solid.radius) * 2 + FIELD.panelGap
  const columns = Math.floor((plot.halfLength * 2) / step)
  const rows = Math.floor((plot.halfWidth * 2) / FIELD.panelRowSpacing)

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = (column + 0.5 - columns / 2) * step
      const z = (row + 0.5 - rows / 2) * FIELD.panelRowSpacing
      place(field, layout, plot.use, localToWorld(plot, plot.yaw, x, z), plot.yaw, 1, OBSTACLE_GAP)
    }
  }
}

/** Sets light posts along a road, on alternating sides. */
function lightRoad(field: ObstacleField, layout: MapLayout, road: Road): void {
  const { river } = layout
  // Enough to reach the corners of the map.
  const posts = Math.floor((MAP_SIZE * Math.SQRT2) / ROAD.beaconSpacing)

  for (let i = 0; i < posts; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const along = (i + 0.5 - posts / 2) * ROAD.beaconSpacing
    if (along < road.from) continue

    const at = coursePoint(road, along, side * (ROAD.halfWidth + BEACON_VERGE))
    if (Math.max(Math.abs(at.x), Math.abs(at.z)) > HALF_MAP - BEACON_VERGE) continue
    if (river && bankDistance(river, at.x, at.z) < BEACON_VERGE) continue

    place(field, layout, PropId.Beacon, at, 0, 1, OBSTACLE_GAP)
  }
}

/** Lines a field's edges with fences, leaving gaps between the pieces. */
function buildBorder(field: ObstacleField, layout: MapLayout, plot: Field, rand: () => number): void {
  const prop = SITE_TYPES[plot.site.type].border
  if (prop === undefined) return

  const { solid } = PROP_TYPES[prop]
  const step = ((solid?.halfLength ?? 0) + (solid?.radius ?? 0)) * 2 + FIELD.borderGap
  const { halfLength, halfWidth, yaw } = plot
  const sides = [
    { along: halfLength, out: halfWidth, turn: 0 },
    { along: halfLength, out: halfWidth, turn: Math.PI },
    { along: halfWidth, out: halfLength, turn: Math.PI / 2 },
    { along: halfWidth, out: halfLength, turn: -Math.PI / 2 },
  ]

  for (const { along, out, turn } of sides) {
    const pieces = Math.floor((along * 2) / step)
    for (let i = 0; i < pieces; i++) {
      if (rand() >= FIELD.borderChance) continue

      const at = localToWorld(plot, yaw + turn, (i + 0.5 - pieces / 2) * step, out + 0.8)
      place(field, layout, prop, at, yaw + turn, 1, OBSTACLE_GAP)
    }
  }
}

/** Builds the sites and field borders, then scatters the planet's plants and rocks around them. */
export function placeObstacles(layout: MapLayout): ObstacleField {
  const field = createObstacleField()
  const rand = random(layout.seed + SITE_SEED_OFFSET)

  for (const site of layout.sites) {
    for (const part of SITE_TYPES[site.type].parts) buildPart(field, layout, site, part, rand)
  }
  for (const plot of layout.fields) {
    buildBorder(field, layout, plot, rand)
    buildArray(field, layout, plot)
  }
  for (const road of layout.roads) lightRoad(field, layout, road)

  for (const entry of layout.planet.scatter) {
    const { solid, scale } = PROP_TYPES[entry.prop]
    if (!solid) continue

    const reach = (solid.radius + (solid.halfLength ?? 0)) * scale[1]
    scatterProp(layout, entry, HALF_MAP, reach, (x, z, roll) => {
      place(field, layout, entry.prop, { x, z }, roll() * Math.PI * 2, between(roll, scale), OBSTACLE_GAP)
    })
  }

  return field
}

export const Obstacles: Resource<ObstacleField> = { create: (world) => placeObstacles(world.resource(Layout)) }
