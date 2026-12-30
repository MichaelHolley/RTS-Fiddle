import { Devices, InputPlugin, Transform } from '@dylanebert/shallot'
import type { Plugin, Resource, System, World } from '@dylanebert/shallot'
import { Artillery } from '../combat/artillery'
import { FRONTAGE_DRAG_THRESHOLD_PX, UNIT_TYPES } from '../config'
import type { UnitTypeId } from '../config'
import { AttackOrder, MarchSpeed, Soldier, Unit } from '../units/components'
import { assignSlots, gridLayout, planFrontage, planMove } from '../units/formation'
import type { Placed, Point, UnitPlan, UnitPose } from '../units/formation'
import { spacingOf } from '../units/heldFormation'
import { ownSpeed } from '../units/movement'
import { UnitsPlugin } from '../units/units'
import { isInSight } from './commander'
import { pickGround } from './ground'
import { pickUnit, selectedCount, selectedUnits, SelectionPlugin } from './selection'

const SOLDIERS = [Soldier]

export interface CommandState {
  drag: { startX: number; startY: number; anchor: Point } | null
  /** Frontage plans shown while a right drag is past the drag threshold. */
  preview: UnitPlan[] | null
  /** Point of a move order issued without a drag; the marker consumer takes it and resets it to null. */
  ping: Point | null
}

export const Commands: Resource<CommandState> = {
  create: () => ({ drag: null, preview: null, ping: null }),
}

export function soldiersByUnit(world: World, units: readonly number[]): Map<number, Placed[]> {
  const byUnit = new Map(units.map((unit) => [unit, [] as Placed[]]))
  const soldiers = world.storage(Soldier)
  const { translation } = world.storage(Transform)

  for (const eid of world.query(SOLDIERS)) {
    byUnit.get(soldiers.unit.get(eid))?.push({ eid, x: translation.x.get(eid), z: translation.z.get(eid) })
  }

  return byUnit
}

export function unitPose(world: World, unit: number, count: number): UnitPose {
  const { center, facing, files, type } = world.storage(Unit)
  const { ranged } = UNIT_TYPES[type.get(unit) as UnitTypeId]

  return {
    unit,
    x: center.x.get(unit),
    z: center.z.get(unit),
    facing: facing.get(unit),
    count,
    files: files.get(unit),
    spacing: spacingOf(world, unit),
    ranged: ranged !== undefined,
  }
}

export function selectedPoses(world: World): UnitPose[] {
  const byUnit = soldiersByUnit(world, selectedUnits(world))
  return [...byUnit].map(([unit, soldiers]) => unitPose(world, unit, soldiers.length))
}

// Measured from where units are headed, so re-clicking mid-march keeps the layout the player set even though
// faster units have pulled ahead. Attackers' destinations chase their target, so they count from where they stand.
function movePoses(world: World): UnitPose[] {
  const { destination } = world.storage(Unit)

  return selectedPoses(world).map((pose) =>
    world.has(pose.unit, AttackOrder)
      ? pose
      : { ...pose, x: destination.x.get(pose.unit), z: destination.z.get(pose.unit) },
  )
}

function updatePreview(world: World, state: CommandState, x: number, y: number): void {
  const { drag } = state
  if (!drag) return

  // A click whose pointer jitters a few pixels would otherwise become a tiny frontage facing a random direction.
  if (Math.hypot(x - drag.startX, y - drag.startY) <= FRONTAGE_DRAG_THRESHOLD_PX) {
    state.preview = null
    return
  }

  const end = pickGround(world, x, y)
  if (end) state.preview = planFrontage(drag.anchor, end, selectedPoses(world))
}

export function cancelDrag(state: CommandState): void {
  state.drag = null
  state.preview = null
}

export function issueOrders(world: World, plans: readonly UnitPlan[]): void {
  const units = world.storage(Unit)
  const soldiers = world.storage(Soldier)

  const byUnit = soldiersByUnit(
    world,
    plans.map((plan) => plan.unit),
  )
  for (const { unit, layout, center, facing } of plans) {
    if (world.has(unit, AttackOrder)) world.remove(unit, AttackOrder)
    if (world.has(unit, MarchSpeed)) world.remove(unit, MarchSpeed)

    units.destination.x.set(unit, center.x)
    units.destination.z.set(unit, center.z)
    units.facing.set(unit, facing)
    units.files.set(unit, layout.rows[0].length)
    units.ranks.set(unit, layout.rows.length)

    for (const [eid, slot] of assignSlots(byUnit.get(unit) ?? [], layout, facing)) {
      soldiers.slotX.set(eid, slot.x)
      soldiers.slotZ.set(eid, slot.z)
    }
  }
}

/** Units ordered together march at the slowest one's speed, so a mixed selection keeps its arrangement on the way. */
function issueGroupOrders(world: World, plans: readonly UnitPlan[]): void {
  issueOrders(world, plans)

  const speed = Math.min(...plans.map((plan) => ownSpeed(world, plan.unit)))
  for (const { unit } of plans) if (ownSpeed(world, unit) > speed) world.add(unit, MarchSpeed, { speed })
}

/**
 * Total War right-click on an enemy: each of `units` of another faction turns to face the target and attacks it.
 * Units of the target's own faction ignore the order. Returns whether any unit was ordered; -1 is no target.
 */
export function orderAttack(world: World, units: readonly number[], target: number): boolean {
  if (target === -1) return false

  const { center, faction } = world.storage(Unit)
  const attackers = units.filter((unit) => faction.get(unit) !== faction.get(target))
  if (attackers.length === 0) return false

  const at = { x: center.x.get(target), z: center.z.get(target) }
  for (const [unit, soldiers] of soldiersByUnit(world, attackers)) {
    const { x, z, files, spacing } = unitPose(world, unit, soldiers.length)
    const layout = gridLayout(soldiers.length, files, spacing)

    issueOrders(world, [{ unit, layout, center: at, facing: Math.atan2(at.x - x, at.z - z) }])
    world.add(unit, AttackOrder, { target })
  }

  return true
}

function updateCommands(world: World): void {
  const { pointer } = world.resource(Devices)
  const state = world.resource(Commands)
  // The next right-click calls the strike off.
  const { aiming } = world.resource(Artillery)

  for (const event of pointer.buttonEvents) {
    if (event.button !== 'right') continue
    if (event.pressed) {
      if (state.drag || pointer.middle || aiming || selectedCount(world) === 0) continue

      const anchor = pickGround(world, event.x, event.y)
      if (anchor) state.drag = { startX: event.x, startY: event.y, anchor }
    } else if (state.drag) {
      updatePreview(world, state, event.x, event.y)
      const { anchor } = state.drag

      const target = pickUnit(world, event.x, event.y, (unit) => isInSight(world, unit))
      if (state.preview) {
        issueGroupOrders(world, state.preview)
      } else if (!orderAttack(world, selectedUnits(world), target)) {
        issueGroupOrders(world, planMove(anchor, movePoses(world)))
        state.ping = anchor
      }

      cancelDrag(state)
    }
  }

  if (!state.drag) return
  if (pointer.right) updatePreview(world, state, pointer.x, pointer.y)
  else cancelDrag(state)
}

export const CommandSystem: System = {
  name: 'commands',
  group: 'setup',
  update: updateCommands,
}

export const CommandPlugin: Plugin = {
  name: 'RtsCommands',
  dependencies: [InputPlugin, UnitsPlugin, SelectionPlugin],
  systems: [CommandSystem],
}
