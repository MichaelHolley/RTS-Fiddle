import type { Resource } from '@dylanebert/shallot'
import { BattleSetup } from '../battleSetup'
import { PlanetId, PLANETS } from '../config'
import type { Planet } from '../config'
import { random } from '../random'

/**
 * Keeps the planet roll from repeating the first roll of the map layout. This one also gives map seeds 1 to 7 the seven
 * planets in the order of `PlanetId`, which makes each easy to look at.
 */
const PLANET_SEED_OFFSET = 935763

export function planetOf(seed: number): Planet {
  const ids = Object.values(PlanetId)
  return PLANETS[ids[Math.floor(random(seed + PLANET_SEED_OFFSET)() * ids.length)]]
}

/** The world this battle's map is set on. */
export const MapPlanet: Resource<Planet> = { create: (world) => planetOf(world.resource(BattleSetup).seed) }
