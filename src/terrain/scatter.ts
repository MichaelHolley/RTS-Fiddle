import type { Scatter } from '../config'
import { random } from '../random'
import { bankDistance, roadDistance } from './course'
import { crossingDistance } from './crossings'
import { fieldAt, forestDepth, siteDistance } from './layout'
import type { MapLayout } from './layout'

/** Metres of the river bank that count as shore, into the water and up the bank. */
const SHORE = [2, 5] as const
/** Metres of clear verge beside roads and around fields. */
const VERGE = 1

/** Chance that a prop reaching `radius` metres around it grows at a position. */
function chanceAt(layout: MapLayout, entry: Scatter, x: number, z: number, radius: number): number {
  const { river, roads, crossings, sites, fields } = layout
  if (roadDistance(roads, x, z) < VERGE + radius) return 0
  if (siteDistance(sites, x, z) < radius) return 0
  if (fieldAt(fields, x, z, VERGE + radius)) return 0

  if (river) {
    // Nothing grows through a bridge or hides a ford.
    if (crossingDistance(crossings, x, z) <= radius) return 0

    const bank = bankDistance(river, x, z)
    // Only plants thin enough to wade through stand in the water.
    if (bank < (radius > 0 ? radius : -SHORE[0])) return 0
    if (bank < SHORE[1]) return entry.shore ?? 0
  }

  return forestDepth(layout, x, z) > 0 ? entry.forest : entry.open
}

/**
 * Walks a jittered grid over the square `half` metres around the map center and calls `place` wherever the prop grows.
 * Every prop has its own random numbers, so changing one planet entry leaves the others where they were.
 */
export function scatterProp(
  layout: MapLayout,
  entry: Scatter,
  half: number,
  radius: number,
  place: (x: number, z: number, rand: () => number) => void,
): void {
  const { spacing, open, forest, shore = 0 } = entry
  const rand = random(layout.seed + (entry.prop + 1) * 104_651)
  const most = Math.max(open, forest, shore)
  const steps = Math.floor((half * 2) / spacing)

  for (let row = 0; row < steps; row++) {
    for (let column = 0; column < steps; column++) {
      const x = (column + rand()) * spacing - half
      const z = (row + rand()) * spacing - half

      const roll = rand()
      if (roll < most && roll < chanceAt(layout, entry, x, z, radius)) place(x, z, rand)
    }
  }
}
