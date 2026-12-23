import { PROP_COLORS, PropId } from '../config'
import type { Biome } from '../config'
import type { Image } from '@dylanebert/shallot/rendering'
import type { Geometry } from '../scene/gltf'
import { rgbaImage } from '../scene/image'
import * as buildings from './buildings'
import { PALETTE_ORDER } from './lowPoly'
import * as plants from './plants'
import * as stones from './stones'

/** Builds each prop's mesh variants; props of one kind differ by variant, size and heading. */
export const PROP_MESHES: Record<PropId, () => Geometry[]> = {
  [PropId.Boulder]: stones.rocks,
  [PropId.Rock]: stones.rocks,
  [PropId.Oak]: plants.oaks,
  [PropId.Birch]: plants.birches,
  [PropId.Pine]: plants.pines,
  [PropId.Poplar]: plants.poplars,
  [PropId.DeadTree]: plants.deadTrees,
  [PropId.Stump]: plants.stumps,
  [PropId.Log]: plants.logs,

  [PropId.Cottage]: buildings.cottages,
  [PropId.Barn]: buildings.barns,
  [PropId.Windmill]: buildings.windmills,
  [PropId.Well]: buildings.wells,
  [PropId.Haystack]: buildings.haystacks,
  [PropId.Cart]: buildings.carts,
  [PropId.Fence]: buildings.fences,
  [PropId.FieldWall]: stones.fieldWalls,

  [PropId.BrokenTower]: stones.brokenTowers,
  [PropId.RuinWall]: stones.ruinWalls,
  [PropId.Pillar]: stones.pillars,
  [PropId.Menhir]: stones.menhirs,
  [PropId.Tent]: buildings.tents,
  [PropId.Campfire]: buildings.campfires,

  [PropId.Grass]: plants.grassTufts,
  [PropId.Flowers]: plants.flowers,
  [PropId.Bush]: plants.bushes,
  [PropId.Reeds]: plants.reeds,
  [PropId.Pebbles]: stones.pebbles,
  [PropId.Wheat]: plants.wheat,
  [PropId.Cabbage]: plants.cabbages,
}

/** The texture every prop mesh takes its colors from: one pixel per color, repainted for the biome. */
export function paletteImage(biome: Biome): Image {
  const colors = { ...PROP_COLORS, ...biome.props }
  const pixels = PALETTE_ORDER.flatMap((name) => {
    const color = colors[name]
    return [color >> 16, (color >> 8) & 0xff, color & 0xff, 0xff]
  })
  return rgbaImage(PALETTE_ORDER.length, 1, Uint8Array.from(pixels))
}
