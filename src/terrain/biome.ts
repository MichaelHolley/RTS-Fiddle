import type { Resource } from '@dylanebert/shallot'
import { BattleSetup } from '../battleSetup'
import { BiomeId, BIOMES } from '../config'
import type { Biome } from '../config'
import { random } from '../random'

/** Keeps the biome roll from repeating the first roll of the map layout. */
const BIOME_SEED_OFFSET = 15485863

export function biomeOf(seed: number): Biome {
  const ids = Object.values(BiomeId)
  return BIOMES[ids[Math.floor(random(seed + BIOME_SEED_OFFSET)() * ids.length)]]
}

/** The land and season this battle's map is set in. */
export const MapBiome: Resource<Biome> = { create: (world) => biomeOf(world.resource(BattleSetup).seed) }
