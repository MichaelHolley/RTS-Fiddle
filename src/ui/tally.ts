import { Transform } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import { FactionId, UNIT_TYPES } from '../config'
import type { UnitTypeId } from '../config'
import { Combatant, Soldier, Unit } from '../units/components'

const SOLDIERS = [Soldier, Combatant, Transform]
const UNITS = [Unit]

export interface Strength {
  soldiers: number
  health: number
}

export interface UnitStrength extends Strength {
  /** Summed positions of the living soldiers; divided by `soldiers` they give the middle of the unit. */
  x: number
  y: number
  z: number
}

export interface Tally {
  units: Map<number, UnitStrength>
  /** Indexed by `FactionId`. */
  factions: (Strength & { units: number })[]
}

function emptyFactions(): Tally['factions'] {
  return Object.values(FactionId).map(() => ({ soldiers: 0, health: 0, units: 0 }))
}

/** The unit's health from 0 to 1, against a full-strength unit of its type. */
export function healthShare(world: World, unit: number, { soldiers, health }: Strength): number {
  const stats = UNIT_TYPES[world.storage(Unit).type.get(unit) as UnitTypeId]
  return health / (Math.max(stats.size, soldiers) * stats.health)
}

/** Living soldiers and their summed health per unit and per faction; reuses `tally` between frames. */
export function countArmies(world: World, tally: Tally = { units: new Map(), factions: emptyFactions() }): Tally {
  const soldiers = world.storage(Soldier)
  const { health } = world.storage(Combatant)
  const { faction } = world.storage(Unit)
  const { translation } = world.storage(Transform)

  for (const strength of tally.units.values()) {
    strength.soldiers = 0
    strength.health = 0
    strength.x = 0
    strength.y = 0
    strength.z = 0
  }

  for (const side of tally.factions) {
    side.soldiers = 0
    side.health = 0
    side.units = 0
  }

  for (const unit of world.query(UNITS)) {
    if (!tally.units.has(unit)) tally.units.set(unit, { soldiers: 0, health: 0, x: 0, y: 0, z: 0 })
    tally.factions[faction.get(unit)].units++
  }

  for (const eid of world.query(SOLDIERS)) {
    const unit = soldiers.unit.get(eid)
    const strength = tally.units.get(unit)
    if (!strength) continue
    const side = tally.factions[faction.get(unit)]
    const hp = health.get(eid)

    strength.soldiers++
    strength.health += hp
    strength.x += translation.x.get(eid)
    strength.y += translation.y.get(eid)
    strength.z += translation.z.get(eid)
    side.soldiers++
    side.health += hp
  }

  for (const unit of tally.units.keys()) if (!world.has(unit, Unit)) tally.units.delete(unit)

  return tally
}
