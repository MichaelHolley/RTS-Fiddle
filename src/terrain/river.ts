import { BACKDROP, MAP_SIZE, RIVER } from '../config'
import type { Geometry } from '../scene/gltf'
import { coursePoint } from './course'
import type { Course } from './course'
import { fordShare } from './crossings'
import type { Land } from './land'

/** Metres along the river per strip of triangles, and triangles' edges across it, fine enough to shade its fords. */
const STEP = 2.5
const COLUMNS = 8
/** Metres the water reaches under its banks, which hide its edge. */
const OVERLAP = 2
/** Metres beside a ford over which the water clears, longer than it takes to get shallow so the river never looks cut. */
const CLEARING = 20

/**
 * A flat ribbon of water along the river, on past the map into the backdrop. UVs are metres across and along it; the
 * second set's x is how much of a ford it is, from 0 to 1.
 */
export function riverGeometry(river: Course, { water, layout }: Land): Geometry {
  const half = (MAP_SIZE / 2 + BACKDROP.reach) * 1.1
  const strips = Math.ceil((half * 2) / STEP)
  const width = RIVER.halfWidth * (1 + RIVER.widthVariation) + OVERLAP
  const row = COLUMNS + 1

  const vertices = new Float32Array((strips + 1) * row * 8)
  const uv1 = new Float32Array((strips + 1) * row * 2)
  for (let i = 0; i <= strips; i++) {
    const along = i * STEP - half
    for (let column = 0; column <= COLUMNS; column++) {
      const edge = ((column / COLUMNS) * 2 - 1) * width
      const { x, z } = coursePoint(river, along, edge)
      vertices.set([x, water, z, edge, 0, 1, 0, along], (i * row + column) * 8)
      uv1[(i * row + column) * 2] = fordShare(layout.crossings, x, z, CLEARING)
    }
  }

  const indices = new Uint32Array(strips * COLUMNS * 6)
  for (let i = 0; i < strips; i++) {
    for (let column = 0; column < COLUMNS; column++) {
      const a = i * row + column
      indices.set([a, a + 1, a + row, a + 1, a + row + 1, a + row], (i * COLUMNS + column) * 6)
    }
  }

  return { vertices, uv1, indices }
}
