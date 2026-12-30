import type { Resource, World } from '@dylanebert/shallot'
import { FactionId } from '../config'
import { Unit } from '../units/components'

/** The side the player commands: only its units can be selected and ordered. `switchSide.ts` changes it. */
export const Commander: Resource<{ faction: FactionId }> = { create: () => ({ faction: FactionId.Blue }) }

export function isCommanded(world: World, unit: number): boolean {
  return world.storage(Unit).faction.get(unit) === world.resource(Commander).faction
}
