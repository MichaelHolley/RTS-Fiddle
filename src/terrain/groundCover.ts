import { BACKDROP, FIELD, MAP_SIZE, PROP_TYPES, PropId } from '../config'
import { random } from '../random'
import { isBlocked } from './collision'
import type { Obstacle, ObstacleField } from './collision'
import { bankDistance } from './course'
import { crossingPoint } from './crossings'
import { localToWorld } from './layout'
import type { MapLayout } from './layout'
import { scatterProp } from './scatter'

const HALF_MAP = MAP_SIZE / 2
const CROP_SEED_OFFSET = 80_021
const FORD_SEED_OFFSET = 90_007

/** Heaps of stones tried per ford. */
const FORD_STONES = 60

/** Trees past the map edge stand this much farther apart; nobody walks among them. */
const BACKDROP_SPARSENESS = 1.5
/** Metres plants keep from walls and trunks. */
const ROOM = 0.2

/** A prop nobody bumps into: only its place and size matter. */
export type Decoration = Pick<Obstacle, 'type' | 'x' | 'z' | 'yaw' | 'scale'>

const sizeOf = (type: PropId, rand: () => number): number => {
  const [min, max] = PROP_TYPES[type].scale
  return min + (max - min) * rand()
}

function plantCrops(layout: MapLayout, obstacles: ObstacleField, out: Decoration[]): void {
  const rand = random(layout.seed + CROP_SEED_OFFSET)
  const { rowSpacing, plantSpacing } = FIELD

  for (const plot of layout.fields) {
    // Solar panels are obstacles, placed in `obstacles.ts`.
    if (PROP_TYPES[plot.use].solid) continue

    // On the ridges, which `groundPaint.ts` paints in the second half of each row.
    for (let z = -plot.halfWidth + rowSpacing * 0.75; z < plot.halfWidth - 0.5; z += rowSpacing) {
      for (let x = -plot.halfLength + 1; x < plot.halfLength - 0.5; x += plantSpacing) {
        const at = localToWorld(plot, plot.yaw, x + (rand() - 0.5) * 0.6, z + (rand() - 0.5) * 0.3)
        if (isBlocked(obstacles, at.x, at.z, ROOM)) continue
        out.push({ type: plot.use, ...at, yaw: rand() * Math.PI * 2, scale: sizeOf(plot.use, rand) })
      }
    }
  }
}

/** Stones in the shallows of every ford, thicker towards its sides, so they frame the way across. */
function strewFords({ seed, river, crossings }: MapLayout, out: Decoration[]): void {
  const rand = random(seed + FORD_SEED_OFFSET)
  if (!river) return

  for (const ford of crossings) {
    if (ford.bridge) continue

    for (let i = 0; i < FORD_STONES; i++) {
      const side = (rand() < 0.5 ? -1 : 1) * (1 - rand() ** 2 * 0.9) * (ford.halfWidth + 2)
      const at = crossingPoint(ford, (rand() * 2 - 1) * ford.halfLength, side)
      const [yaw, scale] = [rand() * Math.PI * 2, 1.4 + rand() * 2]
      if (bankDistance(river, at.x, at.z) < 1) out.push({ type: PropId.Pebbles, ...at, yaw, scale })
    }
  }
}

/** Woods and boulders on the land around the map, so it doesn't end in a bare edge. */
function plantBackdrop(layout: MapLayout, out: Decoration[]): void {
  const half = HALF_MAP + BACKDROP.treeReach

  for (const entry of layout.planet.scatter) {
    const { solid } = PROP_TYPES[entry.prop]
    if (!solid) continue

    const sparse = { ...entry, spacing: entry.spacing * BACKDROP_SPARSENESS }
    scatterProp(layout, sparse, half, solid.radius, (x, z, rand) => {
      if (Math.max(Math.abs(x), Math.abs(z)) < HALF_MAP + 2) return
      out.push({ type: entry.prop, x, z, yaw: rand() * Math.PI * 2, scale: sizeOf(entry.prop, rand) })
    })
  }
}

/** Everything that only dresses the map: grass, flowers, bushes, crops, and the woods beyond its edge. */
export function placeGroundCover(layout: MapLayout, obstacles: ObstacleField): Decoration[] {
  const cover: Decoration[] = []
  plantCrops(layout, obstacles, cover)
  strewFords(layout, cover)

  for (const entry of layout.planet.scatter) {
    const { prop } = entry
    if (PROP_TYPES[prop].solid) continue

    scatterProp(layout, entry, HALF_MAP, 0, (x, z, rand) => {
      if (isBlocked(obstacles, x, z, ROOM)) return
      cover.push({ type: prop, x, z, yaw: rand() * Math.PI * 2, scale: sizeOf(prop, rand) })
    })
  }

  plantBackdrop(layout, cover)
  return cover
}
