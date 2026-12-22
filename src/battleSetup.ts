import type { Resource, World } from '@dylanebert/shallot'
import { FactionId, FACTIONS, UNIT_TYPES } from './config'
import type { UnitTypeId } from './config'

const RANDOM_SEEDS = 1_000_000

export interface BattleSetup {
  /** Decides the map and every dice roll: the same seed and orders replay the same battle. */
  seed: number
  /** Each faction's units at the start, front line first. */
  armies: Record<FactionId, readonly UnitTypeId[]>
}

/** What a battle starts from. Change it in the app's `setup` hook: plugins read it while they initialize. */
export const BattleSetup: Resource<BattleSetup> = {
  create: () => ({
    seed: Math.floor(Math.random() * RANDOM_SEEDS),
    armies: {
      [FactionId.Blue]: FACTIONS[FactionId.Blue].army,
      [FactionId.Red]: FACTIONS[FactionId.Red].army,
    },
  }),
}

/** Soldiers in both armies at the start, and so the most there ever are. */
export function startingSoldiers(world: World): number {
  const { armies } = world.resource(BattleSetup)
  let soldiers = 0
  for (const army of Object.values(armies)) for (const type of army) soldiers += UNIT_TYPES[type].size
  return soldiers
}
