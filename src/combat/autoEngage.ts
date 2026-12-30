import { Transform } from '@dylanebert/shallot'
import type { Resource, System, World } from '@dylanebert/shallot'
import { MELEE_ENGAGE_RANGE, UNIT_TYPES } from '../config'
import type { FactionId, UnitTypeId } from '../config'
import { AttackOrder, HeldFormation, MarchSpeed, Soldier, Unit } from '../units/components'
import { AttackSystem } from './attack'
import { Melee } from './engagement'
import { canSee, SightSystem } from './sight'

const UNITS = [Unit]
const SOLDIERS = [Soldier]

/** Axis-aligned box around a unit's soldiers, wherever they stand, and the soldiers in it. */
interface UnitBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  soldiers: number[]
}

const AutoEngageScratch: Resource<Map<number, UnitBounds>> = { create: () => new Map() }

function measureUnits(world: World, bounds: Map<number, UnitBounds>): void {
  const soldiers = world.storage(Soldier)
  const { translation } = world.storage(Transform)

  for (const box of bounds.values()) box.soldiers.length = 0
  for (const eid of world.query(SOLDIERS)) {
    const unit = soldiers.unit.get(eid)
    const x = translation.x.get(eid)
    const z = translation.z.get(eid)
    let box = bounds.get(unit)
    if (!box) {
      box = { minX: x, maxX: x, minZ: z, maxZ: z, soldiers: [] }
      bounds.set(unit, box)
    }

    if (box.soldiers.length === 0) {
      box.minX = box.maxX = x
      box.minZ = box.maxZ = z
    }

    box.soldiers.push(eid)
    box.minX = Math.min(box.minX, x)
    box.maxX = Math.max(box.maxX, x)
    box.minZ = Math.min(box.minZ, z)
    box.maxZ = Math.max(box.maxZ, z)
  }

  for (const [unit, box] of bounds) if (box.soldiers.length === 0) bounds.delete(unit)
}

/**
 * Total War with guard mode off: a halted melee unit with no attack order and no fight attacks the unit of the
 * nearest enemy soldier in sight within `MELEE_ENGAGE_RANGE` of its center, so it moves on to the next enemy after a kill.
 * A unit in formation stays where it was put.
 * Reads last tick's melee state, so a unit is only idle once the fight around it has ended.
 */
function autoEngage(world: World): void {
  const units = world.storage(Unit)
  const { engaged, closing } = world.resource(Melee)

  const idle: number[] = []
  for (const unit of world.query(UNITS)) {
    if (world.has(unit, AttackOrder) || engaged.has(unit) || closing.has(unit)) continue
    if (UNIT_TYPES[units.type.get(unit) as UnitTypeId].ranged || world.has(unit, HeldFormation)) continue

    const x = units.center.x.get(unit)
    const z = units.center.z.get(unit)
    if (x !== units.destination.x.get(unit) || z !== units.destination.z.get(unit)) continue
    idle.push(unit)
  }
  if (idle.length === 0) return

  const bounds = world.resource(AutoEngageScratch)
  measureUnits(world, bounds)

  const { translation } = world.storage(Transform)
  for (const unit of idle) {
    const cx = units.center.x.get(unit)
    const cz = units.center.z.get(unit)
    const faction = units.faction.get(unit) as FactionId

    let nearest = MELEE_ENGAGE_RANGE
    let target = -1
    for (const [enemy, box] of bounds) {
      if (units.faction.get(enemy) === faction || !canSee(world, faction, enemy)) continue

      // Only units whose box comes within range are worth checking soldier by soldier.
      const gapX = Math.max(box.minX - cx, cx - box.maxX, 0)
      const gapZ = Math.max(box.minZ - cz, cz - box.maxZ, 0)
      if (Math.hypot(gapX, gapZ) >= nearest) continue

      for (const eid of box.soldiers) {
        const distance = Math.hypot(translation.x.get(eid) - cx, translation.z.get(eid) - cz)
        if (distance >= nearest) continue
        nearest = distance
        target = enemy
      }
    }

    if (target === -1) continue
    if (world.has(unit, MarchSpeed)) world.remove(unit, MarchSpeed)
    world.add(unit, AttackOrder, { target })
  }
}

export const AutoEngageSystem: System = {
  name: 'autoEngage',
  group: 'fixed',
  after: [SightSystem],
  before: [AttackSystem],
  update: autoEngage,
}
