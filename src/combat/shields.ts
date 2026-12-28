import { Transform } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import { Soldier, Unit } from '../units/components'
import { formationOf } from '../units/heldFormation'
import { UnitScratch } from '../units/movement'

/**
 * What is left of `damage` from an attacker at `(x, z)` once the shields of the soldier's formation took their share.
 * They cover the front of the unit, not of the soldier: one that turns to fight on a flank leaves the wall open there.
 */
export function pastShields(
  world: World,
  soldier: number,
  x: number,
  z: number,
  attack: 'melee' | 'bolts',
  damage: number,
): number {
  const unit = world.storage(Soldier).unit.get(soldier)
  const shields = formationOf(world, unit)?.shields
  if (!shields) return damage

  // On the march soldiers carry their shields toward where they walk.
  const front = world.resource(UnitScratch).marching.get(unit) ?? world.storage(Unit).facing.get(unit)
  const { translation } = world.storage(Transform)
  const bearing = Math.atan2(x - translation.x.get(soldier), z - translation.z.get(soldier))
  const offset = Math.abs(Math.atan2(Math.sin(bearing - front), Math.cos(bearing - front)))

  return offset <= shields.arc ? damage * (1 - shields[attack]) : damage
}
