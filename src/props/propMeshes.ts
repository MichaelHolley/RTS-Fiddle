import { PROP_COLORS, PROP_GLOW, PropId } from '../config'
import type { Planet, PropColor } from '../config'
import type { Image } from '@dylanebert/shallot/rendering'
import { glowAlpha } from '../scene/color'
import type { Geometry } from '../scene/gltf'
import { rgbaImage } from '../scene/image'
import * as buildings from './buildings'
import { PALETTE_ORDER } from './lowPoly'
import * as machines from './machines'
import * as plants from './plants'
import * as stones from './stones'

/** Builds each prop's mesh variants; props of one kind differ by variant, size and heading. */
export const PROP_MESHES: Record<PropId, () => Geometry[]> = {
  [PropId.Boulder]: stones.rocks,
  [PropId.Rock]: stones.rocks,
  [PropId.Spire]: stones.spires,
  [PropId.Basalt]: stones.basalt,
  [PropId.Crystal]: stones.crystals,
  [PropId.Vent]: stones.vents,
  [PropId.Bones]: stones.bones,

  [PropId.Redwood]: plants.redwoods,
  [PropId.Pine]: plants.pines,
  [PropId.Oak]: plants.oaks,
  [PropId.Birch]: plants.birches,
  [PropId.Gnarltree]: plants.gnarltrees,
  [PropId.Mushroom]: plants.mushrooms,
  [PropId.Cactus]: plants.cacti,
  [PropId.DeadTree]: plants.deadTrees,
  [PropId.Log]: plants.logs,

  [PropId.Habitat]: buildings.habitats,
  [PropId.Hangar]: buildings.hangars,
  [PropId.Radar]: buildings.radars,
  [PropId.Generator]: buildings.generators,
  [PropId.Condenser]: buildings.condensers,
  [PropId.FuelTank]: buildings.fuelTanks,
  [PropId.Crates]: machines.crates,
  [PropId.SolarPanel]: buildings.solarPanels,
  [PropId.LaserFence]: buildings.laserFences,
  [PropId.Beacon]: buildings.beacons,

  [PropId.Shuttle]: machines.shuttles,
  [PropId.Speeder]: machines.speeders,
  [PropId.Turret]: machines.turrets,
  [PropId.Barricade]: machines.barricades,

  [PropId.WreckHull]: machines.wreckHulls,
  [PropId.WreckEngine]: machines.wreckEngines,
  [PropId.HullPlate]: machines.hullPlates,
  [PropId.WalkerWreck]: machines.walkerWrecks,
  [PropId.Monolith]: stones.monoliths,
  [PropId.Altar]: stones.altars,

  [PropId.Grass]: plants.grassTufts,
  [PropId.Flowers]: plants.flowers,
  [PropId.Bush]: plants.bushes,
  [PropId.Fern]: plants.ferns,
  [PropId.Reeds]: plants.reeds,
  [PropId.Pebbles]: stones.pebbles,
  [PropId.Shards]: stones.shards,
  [PropId.GlowPod]: plants.glowPods,
  [PropId.Grain]: plants.grain,
  [PropId.Podplant]: plants.podplants,
}

/** Multiplies the brightness of an sRGB color. */
const shaded = (color: number, by: number): number =>
  [16, 8, 0].reduce((sum, shift) => sum | (Math.min(Math.round(((color >> shift) & 0xff) * by), 255) << shift), 0)

/** Bridges are paved like the planet's roads and built of its rock, so they belong to the land around them. */
const bridgeColors = ({ ground }: Planet): Partial<Record<PropColor, number>> => ({
  paving: ground.paved,
  pavingLight: shaded(ground.paved, 1.08),
  pavingDark: shaded(ground.paved, 0.92),
  marking: ground.marking,
  masonry: shaded(ground.rock, 1.05),
  masonryLight: shaded(ground.rock, 1.35),
})

/**
 * The texture every prop mesh takes its colors from: one pixel per color, repainted for the planet. Glowing colors are
 * see-through by as much as they glow, which `celMaterial.ts` turns into light.
 */
export function paletteImage(planet: Planet): Image {
  const colors = { ...PROP_COLORS, ...bridgeColors(planet), ...planet.props }
  const pixels = PALETTE_ORDER.flatMap((name) => {
    const color = colors[name]
    return [color >> 16, (color >> 8) & 0xff, color & 0xff, glowAlpha(PROP_GLOW[name] ?? 0)]
  })
  return rgbaImage(PALETTE_ORDER.length, 1, Uint8Array.from(pixels))
}
