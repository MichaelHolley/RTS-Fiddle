import { BACKDROP, MAP_SIZE, RIVER } from '../config'
import type { Geometry } from '../scene/gltf'
import type { Land } from './land'
import { coursePoint } from './layout'
import type { Course } from './layout'

/** Metres along the river per strip of triangles. */
const STEP = 5
/** Metres the water reaches under its banks, which hide its edge. */
const OVERLAP = 2

/** A flat ribbon of water along the river, on past the map into the backdrop. UVs are metres across and along it. */
export function riverGeometry(river: Course, { water }: Land): Geometry {
  const half = (MAP_SIZE / 2 + BACKDROP.reach) * 1.1
  const strips = Math.ceil((half * 2) / STEP)
  const width = RIVER.halfWidth * (1 + RIVER.widthVariation) + OVERLAP

  const vertices = new Float32Array((strips + 1) * 2 * 8)
  for (let i = 0; i <= strips; i++) {
    const along = i * STEP - half
    for (const [side, edge] of [-width, width].entries()) {
      const { x, z } = coursePoint(river, along, edge)
      vertices.set([x, water, z, edge, 0, 1, 0, along], (i * 2 + side) * 8)
    }
  }

  const indices = new Uint32Array(strips * 6)
  for (let i = 0; i < strips; i++) {
    const a = i * 2
    indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6)
  }

  return { vertices, indices }
}
