import type { Resource, System, World } from '@dylanebert/shallot'
import { FORMATION_SPACING } from '../config'
import { Combatant, Soldier, SoldierGlow, Unit } from '../units/components'
import { gridLayout } from '../units/formation'
import type { GridLayout, SlotOffset } from '../units/formation'
import { MoveSystem } from '../units/movement'
import { Melee } from './engagement'
import { Ranged, RangedSystem } from './ranged'

const SOLDIERS = [Soldier, Combatant]
const SLOT_EPSILON = 0.01

interface DeathState {
  /** Units that lost soldiers and have not closed ranks yet. */
  depleted: Set<number>
  survivors: Map<number, number[]>
}

const Deaths: Resource<DeathState> = { create: () => ({ depleted: new Set(), survivors: new Map() }) }

/**
 * Gives each survivor a slot in `layout` while moving as few as possible: a soldier whose slot still exists keeps it,
 * and the gaps are filled front to back by the nearest soldiers left over, usually from the rear rank.
 */
function fillGaps(world: World, survivors: readonly number[], layout: GridLayout, advance: number): void {
  const soldiers = world.storage(Soldier)
  const open: SlotOffset[] = []
  const taken = new Set<number>()

  const key = (x: number, z: number): string => `${Math.round(x / SLOT_EPSILON)}:${Math.round(z / SLOT_EPSILON)}`
  const holders = new Map(
    survivors.map((eid) => [key(soldiers.slotX.get(eid), soldiers.slotZ.get(eid) - advance), eid]),
  )

  for (const slot of layout.rows.flat()) {
    const holder = holders.get(key(slot.x, slot.z))
    if (holder === undefined) open.push(slot)
    else taken.add(holder)
  }

  const spare = survivors.filter((eid) => !taken.has(eid))
  for (const slot of open) {
    let best = 0
    let bestDistance = Infinity
    spare.forEach((eid, i) => {
      const distance = Math.hypot(soldiers.slotX.get(eid) - slot.x, soldiers.slotZ.get(eid) - advance - slot.z)
      if (distance < bestDistance) {
        best = i
        bestDistance = distance
      }
    })

    const [eid] = spare.splice(best, 1)
    soldiers.slotX.set(eid, slot.x)
    soldiers.slotZ.set(eid, slot.z)
  }

  for (const eid of taken) soldiers.slotZ.set(eid, soldiers.slotZ.get(eid) - advance)
}

/**
 * Survivors close ranks: the block keeps its files and loses rear ranks. The center moves up so the front rank stays
 * put, as rear ranks step forward to fill the front in Total War, instead of the whole block backing off the fight.
 */
function closeRanks(world: World, unit: number, survivors: readonly number[]): void {
  const units = world.storage(Unit)
  const facing = units.facing.get(unit)

  const layout = gridLayout(survivors.length, Math.min(units.files.get(unit), survivors.length))
  const advance = ((units.ranks.get(unit) - layout.rows.length) * FORMATION_SPACING) / 2
  if (advance !== 0) {
    const { center, destination } = units
    const halted = center.x.get(unit) === destination.x.get(unit) && center.z.get(unit) === destination.z.get(unit)

    const x = center.x.get(unit) + Math.sin(facing) * advance
    const z = center.z.get(unit) + Math.cos(facing) * advance
    center.x.set(unit, x)
    center.z.set(unit, z)

    if (halted) {
      destination.x.set(unit, x)
      destination.z.set(unit, z)
    }
  }

  units.files.set(unit, layout.rows[0].length)
  units.ranks.set(unit, layout.rows.length)
  fillGaps(world, survivors, layout, advance)
}

/**
 * Removes soldiers out of health; a unit with no soldiers left is destroyed. Units in melee, firing or under fire hold
 * off closing ranks until that fight ends, so survivors keep fighting where they stand instead of walking to new slots.
 */
function removeDead(world: World): void {
  const { depleted, survivors } = world.resource(Deaths)
  const { engaged, closing } = world.resource(Melee)
  const { targets } = world.resource(Ranged)
  const soldiers = world.storage(Soldier)
  const { health } = world.storage(Combatant)
  const glows = world.storage(SoldierGlow)

  const dead = [...world.query(SOLDIERS)].filter((eid) => health.get(eid) <= 0)
  for (const eid of dead) {
    depleted.add(soldiers.unit.get(eid))
    if (world.has(eid, SoldierGlow)) world.destroy(glows.entity.get(eid))
    world.destroy(eid)
  }

  if (depleted.size === 0) return

  survivors.clear()
  for (const unit of depleted) survivors.set(unit, [])
  for (const eid of world.query(SOLDIERS)) survivors.get(soldiers.unit.get(eid))?.push(eid)

  const inFight = new Set([...engaged, ...closing, ...targets.keys(), ...targets.values()])

  for (const [unit, members] of survivors) {
    if (!world.has(unit, Unit)) depleted.delete(unit)
    else if (members.length === 0) {
      world.destroy(unit)
      depleted.delete(unit)
    } else if (!inFight.has(unit)) {
      closeRanks(world, unit, members)
      depleted.delete(unit)
    }
  }
}

export const DeathSystem: System = {
  name: 'death',
  group: 'fixed',
  after: [RangedSystem],
  before: [MoveSystem],
  update: removeDead,
}
