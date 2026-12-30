import type { Resource, World } from '@dylanebert/shallot'
import { canSee } from '../combat/sight'
import { FactionId } from '../config'
import { Unit } from '../units/components'

/** The side the player commands: only its units can be selected and ordered. `switchSide.ts` changes it. */
export const Commander: Resource<{ faction: FactionId }> = { create: () => ({ faction: FactionId.Blue }) }

export function isCommanded(world: World, unit: number): boolean {
  return world.storage(Unit).faction.get(unit) === world.resource(Commander).faction
}

/** Whether the player gets to see the unit; enemies in the fog of war are hidden in every way. */
export function isInSight(world: World, unit: number): boolean {
  return canSee(world, world.resource(Commander).faction, unit)
}
