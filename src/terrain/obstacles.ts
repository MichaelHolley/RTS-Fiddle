import type { Resource } from '@dylanebert/shallot'
import { FIELD, MAP_SIZE, OBSTACLE_GAP, PROP_TYPES, ROAD, SITE_TYPES } from '../config'
import type { PropId, SitePart } from '../config'
import { random } from '../random'
import { createObstacleField, obstacleAt, placeObstacle } from './collision'
import type { ObstacleField } from './collision'
import { besideCourse, Layout, localToWorld, nearDeployment } from './layout'
import type { Field, MapLayout, Site } from './layout'
import { scatterProp } from './scatter'

const HALF_MAP = MAP_SIZE / 2
const SITE_SEED_OFFSET = 60_013

/** Tries per piece of a site before it is left out. */
const PART_TRIES = 6
/** Share of its slice of the circle a piece may stray from an even spread. */
const PART_JITTER = 0.35
/** Metres between the pieces of a site, wide enough for a few files of soldiers. */
const SITE_PIECE_GAP = 2

const between = (rand: () => number, [min, max]: readonly [number, number]): number => min + (max - min) * rand()

/** Adds a solid prop unless it would crowd another, block the road or stand where an army deploys. */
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

  const onRoad = [-1, 0, 1].some(
    (end) => Math.abs(besideCourse(layout.road, x + endX * end, z + endZ * end)) < ROAD.halfWidth + radius,
  )
  return !onRoad && placeObstacle(field, obstacle, gap)
}

function buildPart(field: ObstacleField, layout: MapLayout, site: Site, part: SitePart, rand: () => number): void {
  const { prop, distance, scattered = false } = part
  const count = Math.round(between(rand, part.count))
  const start = site.yaw + rand() * Math.PI * 2

  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < PART_TRIES; attempt++) {
      const jitter = scattered || attempt > 0 ? (rand() - 0.5) * 2 * PART_JITTER : 0
      const angle = start + ((i + jitter) / count) * Math.PI * 2
      const at = localToWorld(site, angle, 0, between(rand, distance))

      // A prop's front looks along its local z axis, so half a turn from outward faces the center.
      const yaw = scattered ? rand() * Math.PI * 2 : angle + Math.PI
      if (place(field, layout, prop, at, yaw, between(rand, PROP_TYPES[prop].scale), SITE_PIECE_GAP)) break
    }
  }
}

/** Lines a field's edges with walls or fences, leaving gaps between the pieces. */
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

/** Builds the sites and field borders, then scatters the biome's trees and rocks around them. */
export function placeObstacles(layout: MapLayout): ObstacleField {
  const field = createObstacleField()
  const rand = random(layout.seed + SITE_SEED_OFFSET)

  for (const site of layout.sites) {
    for (const part of SITE_TYPES[site.type].parts) buildPart(field, layout, site, part, rand)
  }
  for (const plot of layout.fields) buildBorder(field, layout, plot, rand)

  for (const entry of layout.biome.scatter) {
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
