import { Transform } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import { UNIT_TYPES } from '../config'
import type { FormationId, UnitTypeId } from '../config'
import { HeldFormation, MoveTarget, Soldier, Unit } from '../units/components'
import { spacingOf } from '../units/heldFormation'
import { selectedUnits } from './selection'

const SOLDIERS = [Soldier]

function drilledUnits(world: World, formation: FormationId): number[] {
  const { type } = world.storage(Unit)
  return selectedUnits(world).filter((unit) => UNIT_TYPES[type.get(unit) as UnitTypeId].formations?.includes(formation))
}

/** Whether any selected unit is drilled in `formation`. */
export function canForm(world: World, formation: FormationId): boolean {
  return drilledUnits(world, formation).length > 0
}

/** Whether every selected unit that is drilled in `formation` holds it. */
export function isFormed(world: World, formation: FormationId): boolean {
  const { type } = world.storage(HeldFormation)
  const units = drilledUnits(world, formation)
  return units.length > 0 && units.every((unit) => world.has(unit, HeldFormation) && type.get(unit) === formation)
}

/**
 * Puts a unit in `formation`, or back in open order. Its slots only move closer together or further apart, so everyone
 * keeps their place in the block, and the unit carries on with its march or attack.
 */
export function setFormation(world: World, unit: number, formation: FormationId | null): void {
  const before = spacingOf(world, unit)
  if (world.has(unit, HeldFormation)) world.remove(unit, HeldFormation)
  if (formation !== null) world.add(unit, HeldFormation, { type: formation })
  const after = spacingOf(world, unit)

  const soldiers = world.storage(Soldier)
  const { translation } = world.storage(Transform)
  const heading = world.storage(Unit).facing.get(unit)

  // Copied first: adding components would change the query while it is walked.
  for (const eid of Array.from(world.query(SOLDIERS))) {
    if (soldiers.unit.get(eid) !== unit) continue
    soldiers.slotX.set(eid, (soldiers.slotX.get(eid) / before.files) * after.files)
    soldiers.slotZ.set(eid, (soldiers.slotZ.get(eid) / before.ranks) * after.ranks)

    // Gets soldiers going whose slot moved too little for them to bother; `UnitSystem` fills in the way.
    if (world.has(eid, MoveTarget)) continue
    world.add(eid, MoveTarget, { x: translation.x.get(eid), z: translation.z.get(eid), heading })
  }
}

/** Selected units drilled in `formation` take it up, or drop it if all of them already hold it. */
export function toggleFormation(world: World, formation: FormationId): void {
  const next = isFormed(world, formation) ? null : formation
  for (const unit of drilledUnits(world, formation)) setFormation(world, unit, next)
}
