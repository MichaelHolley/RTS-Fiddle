import { Transform } from '@dylanebert/shallot'
import type { System, World } from '@dylanebert/shallot'
import { MELEE_ENGAGE_RANGE, UNIT_TYPES } from '../config'
import type { UnitTypeId } from '../config'
import { AttackOrder, MarchSpeed, Soldier, Unit } from '../units/components'
import { AttackSystem } from './attack'
import { Melee } from './engagement'

const UNITS = [Unit]
const SOLDIERS = [Soldier]

/**
 * Total War with guard mode off: a halted melee unit with no attack order and no fight attacks the unit of the
 * nearest enemy soldier within `MELEE_ENGAGE_RANGE` of its center, so it moves on to the next enemy after a kill.
 * Reads last tick's melee state, so a unit is only idle once the fight around it has ended.
 */
function autoEngage(world: World): void {
  const units = world.storage(Unit)
  const { engaged, closing } = world.resource(Melee)
  const idle: number[] = []
  for (const unit of world.query(UNITS)) {
    if (world.has(unit, AttackOrder) || engaged.has(unit) || closing.has(unit)) continue
    if (UNIT_TYPES[units.type.get(unit) as UnitTypeId].ranged) continue
    const x = units.center.x.get(unit)
    const z = units.center.z.get(unit)
    if (x !== units.destination.x.get(unit) || z !== units.destination.z.get(unit)) continue
    idle.push(unit)
  }
  if (idle.length === 0) return

  const soldiers = world.storage(Soldier)
  const { translation } = world.storage(Transform)
  const targets = idle.map(() => -1)
  const distances = idle.map(() => MELEE_ENGAGE_RANGE)
  for (const eid of world.query(SOLDIERS)) {
    const enemy = soldiers.unit.get(eid)
    const faction = units.faction.get(enemy)
    const x = translation.x.get(eid)
    const z = translation.z.get(eid)
    for (let i = 0; i < idle.length; i++) {
      const unit = idle[i]
      if (units.faction.get(unit) === faction) continue
      const dx = x - units.center.x.get(unit)
      const dz = z - units.center.z.get(unit)
      // Cheap reject first: this runs for every idle unit against every soldier each tick.
      if (Math.abs(dx) >= distances[i] || Math.abs(dz) >= distances[i]) continue
      const distance = Math.hypot(dx, dz)
      if (distance >= distances[i]) continue
      distances[i] = distance
      targets[i] = enemy
    }
  }

  for (let i = 0; i < idle.length; i++) {
    if (targets[i] === -1) continue
    const unit = idle[i]
    if (world.has(unit, MarchSpeed)) world.remove(unit, MarchSpeed)
    world.add(unit, AttackOrder, { target: targets[i] })
  }
}

export const AutoEngageSystem: System = {
  name: 'autoEngage',
  group: 'fixed',
  before: [AttackSystem],
  update: autoEngage,
}
