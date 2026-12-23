import type { Image } from '@dylanebert/shallot/rendering'
import { BACKDROP, MAP_SIZE, TERRAIN } from '../config'
import type { Geometry } from '../scene/gltf'
import { rgbaImage } from '../scene/image'
import { groundPainter } from './groundPaint'
import { terrainHeight } from './heightmap'
import type { Heightmap } from './heightmap'
import { landHeight } from './land'

const HALF_MAP = MAP_SIZE / 2

/** Metres from the map center to the far end of the land around it. */
const BACKDROP_HALF = HALF_MAP + BACKDROP.reach
/** Rings of triangles between the map edge and the horizon, each deeper than the last. */
const BACKDROP_RINGS = 34

type HeightAt = (x: number, z: number) => number

/** One vertex per heightmap sample, UVs spanning the whole map once. */
export function terrainGeometry(map: Heightmap): Geometry {
  const { columns, heights } = map
  const { cellSize } = TERRAIN
  const vertices = new Float32Array(columns * columns * 8)

  const at = (column: number, row: number): number =>
    heights[Math.min(Math.max(row, 0), columns - 1) * columns + Math.min(Math.max(column, 0), columns - 1)]

  for (let row = 0; row < columns; row++) {
    for (let column = 0; column < columns; column++) {
      const nx = (at(column - 1, row) - at(column + 1, row)) / (2 * cellSize)
      const nz = (at(column, row - 1) - at(column, row + 1)) / (2 * cellSize)
      const length = Math.hypot(nx, 1, nz)

      const u = column / (columns - 1)
      const v = row / (columns - 1)

      vertices.set(
        [u * MAP_SIZE - HALF_MAP, at(column, row), v * MAP_SIZE - HALF_MAP, u, nx / length, 1 / length, nz / length, v],
        (row * columns + column) * 8,
      )
    }
  }

  const cells = columns - 1
  const indices = new Uint32Array(cells * cells * 6)
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const a = row * columns + column
      indices.set([a, a + columns, a + 1, a + 1, a + columns, a + columns + 1], (row * cells + column) * 6)
    }
  }

  return { vertices, indices }
}

/** The map's outermost heightmap samples in order around it, as offsets from its center. */
function mapEdge(): [number, number][] {
  const cells = Math.round(MAP_SIZE / TERRAIN.cellSize)
  const side = Array.from({ length: cells }, (_, i) => (i / cells) * MAP_SIZE - HALF_MAP)
  return [
    ...side.map((at): [number, number] => [at, -HALF_MAP]),
    ...side.map((at): [number, number] => [HALF_MAP, at]),
    ...side.map((at): [number, number] => [-at, HALF_MAP]),
    ...side.map((at): [number, number] => [-HALF_MAP, -at]),
  ]
}

/**
 * The land around the map: square rings growing outward from the map's own edge vertices, so there is no seam, with
 * triangles that get larger towards the horizon.
 */
export function backdropGeometry(map: Heightmap): Geometry {
  const edge = mapEdge()
  const vertices = new Float32Array(edge.length * (BACKDROP_RINGS + 1) * 8)

  for (let ring = 0; ring <= BACKDROP_RINGS; ring++) {
    const reach = BACKDROP.reach * (ring / BACKDROP_RINGS) ** 1.6
    const scale = 1 + reach / HALF_MAP
    const probe = Math.max(TERRAIN.cellSize, reach / 25)

    edge.forEach(([ex, ez], i) => {
      const x = ex * scale
      const z = ez * scale
      const y = ring === 0 ? terrainHeight(map, x, z) : landHeight(map.land, x, z)

      const nx = (landHeight(map.land, x - probe, z) - landHeight(map.land, x + probe, z)) / (2 * probe)
      const nz = (landHeight(map.land, x, z - probe) - landHeight(map.land, x, z + probe)) / (2 * probe)
      const length = Math.hypot(nx, 1, nz)

      const u = (x / BACKDROP_HALF + 1) / 2
      const v = (z / BACKDROP_HALF + 1) / 2
      vertices.set([x, y, z, u, nx / length, 1 / length, nz / length, v], (ring * edge.length + i) * 8)
    })
  }

  const indices = new Uint32Array(edge.length * BACKDROP_RINGS * 6)
  for (let ring = 0; ring < BACKDROP_RINGS; ring++) {
    for (let i = 0; i < edge.length; i++) {
      const next = (i + 1) % edge.length
      const a = ring * edge.length + i
      const b = ring * edge.length + next
      const c = a + edge.length
      const e = b + edge.length
      indices.set([a, b, c, b, e, c], (ring * edge.length + i) * 6)
    }
  }

  return { vertices, indices }
}

/** Paints a square of ground reaching `half` metres from the map center. */
function paintGround(map: Heightmap, size: number, half: number, skip: number, heightAt: HeightAt): Image {
  const texel = (half * 2) / size
  const paint = groundPainter(map.land.layout, texel)
  const color = [0, 0, 0, 255]

  // Clamped, so colors round to the nearest byte instead of truncating.
  const pixels = new Uint8ClampedArray(size * size * 4)

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) * texel - half
      const z = (py + 0.5) * texel - half
      if (Math.max(Math.abs(x), Math.abs(z)) < skip) continue

      const height = heightAt(x, z)
      const slope = Math.hypot(heightAt(x + texel, z) - height, heightAt(x, z + texel) - height) / texel

      paint({ x, z, height, slope, px, py }, color)
      const i = (py * size + px) * 4
      pixels[i] = color[0]
      pixels[i + 1] = color[1]
      pixels[i + 2] = color[2]
      pixels[i + 3] = color[3]
    }
  }

  return rgbaImage(size, size, pixels)
}

export const groundColors = (map: Heightmap): Image =>
  paintGround(map, TERRAIN.textureSize, HALF_MAP, 0, (x, z) => terrainHeight(map, x, z))

/** The ground around the map; the part under the map itself is never seen and stays unpainted. */
export function backdropColors(map: Heightmap): Image {
  const skip = HALF_MAP - (BACKDROP_HALF * 8) / BACKDROP.textureSize
  return paintGround(map, BACKDROP.textureSize, BACKDROP_HALF, skip, (x, z) => landHeight(map.land, x, z))
}
