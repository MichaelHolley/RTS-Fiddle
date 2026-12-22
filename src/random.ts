import type { Resource } from '@dylanebert/shallot'
import { BattleSetup } from './battleSetup'

/** Keeps the battle's rolls from repeating the obstacle scatter's, which starts from the bare seed. */
const BATTLE_SEED_OFFSET = 104729

/** Seeded uniform random numbers in [0, 1) (mulberry32). */
export function random(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0

    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The battle's dice, used in place of `Math.random` so a seed replays the same battle. */
export const BattleRandom: Resource<() => number> = {
  create: (world) => random(world.resource(BattleSetup).seed + BATTLE_SEED_OFFSET),
}
