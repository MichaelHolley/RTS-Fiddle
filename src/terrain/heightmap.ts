import type { Resource } from '@dylanebert/shallot'
import { BRIDGE, MAP_SIZE, TERRAIN } from '../config'
import { createDeck, deckHeight } from './deck'
import type { Deck } from './deck'
import { landHeight, LandShape } from './land'
import type { Land } from './land'

const HALF_MAP = MAP_SIZE / 2
const COLUMNS = Math.round(MAP_SIZE / TERRAIN.cellSize) + 1

export interface Heightmap {
  seed: number
  land: Land
  /** Samples per side; sample `(column, row)` sits at `(column, row) * cellSize - MAP_SIZE / 2`. */
  columns: number
  heights: Float32Array
  /** The bridges, which `heights` leaves out. */
  decks: Deck[]
  min: number
  max: number
}

function generate(land: Land): Heightmap {
  const heights = new Float32Array(COLUMNS * COLUMNS)
  let min = Infinity
  let max = -Infinity
  for (let row = 0; row < COLUMNS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const x = column * TERRAIN.cellSize - HALF_MAP
      const z = row * TERRAIN.cellSize - HALF_MAP

      const height = landHeight(land, x, z)
      heights[row * COLUMNS + column] = height
      min = Math.min(min, height)
      max = Math.max(max, height)
    }
  }

  const bridges = land.layout.crossings.filter(({ bridge }) => bridge)
  const decks = bridges.map((bridge) => createDeck(bridge, land.water))
  for (const { level } of decks) max = Math.max(max, level + BRIDGE.rise)

  return { seed: land.layout.seed, land, columns: COLUMNS, heights, decks, min, max }
}

export const Terrain: Resource<Heightmap> = { create: (world) => generate(world.resource(LandShape)) }

const toGrid = (coordinate: number): number =>
  Math.min(Math.max((coordinate + HALF_MAP) / TERRAIN.cellSize, 0), COLUMNS - 1)

/** Ground height at a position on the map, bilinear between samples; past the edge it stays at the edge's height. */
export function terrainHeight({ heights }: Heightmap, x: number, z: number): number {
  const gx = toGrid(x)
  const gz = toGrid(z)

  const column = Math.min(Math.floor(gx), COLUMNS - 2)
  const row = Math.min(Math.floor(gz), COLUMNS - 2)
  const fx = gx - column
  const fz = gz - row

  const i = row * COLUMNS + column
  const top = heights[i] + (heights[i + 1] - heights[i]) * fx
  const bottom = heights[i + COLUMNS] + (heights[i + COLUMNS + 1] - heights[i + COLUMNS]) * fx
  return top + (bottom - top) * fz
}

/** Height of what soldiers stand on at a position on the map: the ground, or the bridge over it. */
export const surfaceHeight = (map: Heightmap, x: number, z: number): number =>
  Math.max(terrainHeight(map, x, z), deckHeight(map.decks, x, z))

/** Ground height anywhere, the land beyond the map included; slower than `terrainHeight` out there. */
export function groundHeight(map: Heightmap, x: number, z: number): number {
  const onMap = Math.abs(x) <= HALF_MAP && Math.abs(z) <= HALF_MAP
  return onMap ? terrainHeight(map, x, z) : landHeight(map.land, x, z)
}
