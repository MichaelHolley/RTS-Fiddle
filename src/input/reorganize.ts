import type { World } from '@dylanebert/shallot'
import { UNIT_SPLIT_MIN_SOLDIERS } from '../config'
import { HeldFormation, MoveTarget, Soldier, Unit } from '../units/components'
import { planJoin, planSplit, slotToWorld } from '../units/formation'
import type { UnitPlan } from '../units/formation'
import { issueOrders, selectedPoses, soldiersByUnit, unitPose } from './commands'
import { ControlGroups, selectedUnits, setSelection } from './selection'

const SOLDIERS = [Soldier]

/** Units merge only if their keys are equal. */
function mergeKey(world: World, unit: number): string {
  const { type, faction } = world.storage(Unit)
  return `${type.get(unit)}:${faction.get(unit)}`
}

/** Whether `splitSelected` would split any unit. */
export function canSplit(world: World): boolean {
  const { unit } = world.storage(Soldier)
  const counts = new Map(selectedUnits(world).map((selected) => [selected, 0]))

  for (const eid of world.query(SOLDIERS)) {
    const count = counts.get(unit.get(eid))
    if (count !== undefined) counts.set(unit.get(eid), count + 1)
  }

  return [...counts.values()].some((count) => count >= UNIT_SPLIT_MIN_SOLDIERS)
}

/** Whether `joinSelected` would merge any units. */
export function canJoin(world: World): boolean {
  const units = selectedUnits(world)
  return new Set(units.map((unit) => mergeKey(world, unit))).size < units.length
}

// Snaps unit centers to the plan so soldiers run straight to their new slots instead of the block marching there.
function reformInPlace(world: World, plans: readonly UnitPlan[]): void {
  issueOrders(world, plans)

  const units = world.storage(Unit)
  const soldiers = world.storage(Soldier)
  const byUnit = new Map(plans.map((plan) => [plan.unit, plan]))

  for (const { unit, center } of plans) {
    units.center.x.set(unit, center.x)
    units.center.z.set(unit, center.z)
  }

  const target = { x: 0, z: 0 }
  for (const eid of world.query(SOLDIERS)) {
    const plan = byUnit.get(soldiers.unit.get(eid))
    if (!plan || world.has(eid, MoveTarget)) continue

    slotToWorld(plan.center, plan.facing, { x: soldiers.slotX.get(eid), z: soldiers.slotZ.get(eid) }, target)
    world.add(eid, MoveTarget, { ...target, heading: plan.facing })
  }
}

function editControlGroups(world: World, edit: (units: number[]) => number[]): void {
  const groups = world.resource(ControlGroups)
  for (const [key, units] of groups) groups.set(key, [...new Set(edit(units))])
}

/** The right half becomes a new unit; both halves stay selected and in the original's control groups. */
export function splitSelected(world: World): void {
  const soldiers = world.storage(Soldier)
  const { type, faction } = world.storage(Unit)
  const plans: UnitPlan[] = []
  const halves = new Map<number, number>()

  for (const [unit, members] of soldiersByUnit(world, selectedUnits(world))) {
    if (members.length < UNIT_SPLIT_MIN_SOLDIERS) continue

    const [left, right] = planSplit(unitPose(world, unit, members.length))
    const half = world.create()
    world.add(half, Unit, { type: type.get(unit), faction: faction.get(unit) })
    if (world.has(unit, HeldFormation)) {
      world.add(half, HeldFormation, { type: world.storage(HeldFormation).type.get(unit) })
    }

    const leftCount = left.layout.rows.reduce((sum, row) => sum + row.length, 0)
    members.sort((a, b) => soldiers.slotX.get(a.eid) - soldiers.slotX.get(b.eid))
    for (const { eid } of members.slice(leftCount)) soldiers.unit.set(eid, half)

    plans.push({ unit, ...left }, { unit: half, ...right })
    halves.set(unit, half)
  }

  reformInPlace(world, plans)
  editControlGroups(world, (units) =>
    units.flatMap((unit) => {
      const half = halves.get(unit)
      return half === undefined ? [unit] : [unit, half]
    }),
  )
  setSelection(world, halves.values(), true)
}

/**
 * Total War merges only units of the same type: per type and faction, the largest selected unit absorbs the others,
 * which are destroyed.
 */
export function joinSelected(world: World): void {
  const soldiers = world.storage(Soldier)
  const survivors = new Map<number, number>()
  const plans: UnitPlan[] = []
  for (const poses of Map.groupBy(selectedPoses(world), (pose) => mergeKey(world, pose.unit)).values()) {
    if (poses.length < 2) continue

    poses.sort((a, b) => b.count - a.count)
    const survivor = poses[0].unit
    for (const pose of poses.slice(1)) survivors.set(pose.unit, survivor)

    plans.push({ unit: survivor, ...planJoin(poses) })
  }

  if (plans.length === 0) return

  for (const eid of world.query(SOLDIERS)) {
    const survivor = survivors.get(soldiers.unit.get(eid))
    if (survivor !== undefined) soldiers.unit.set(eid, survivor)
  }

  for (const unit of survivors.keys()) world.destroy(unit)
  reformInPlace(world, plans)
  editControlGroups(world, (units) => units.map((unit) => survivors.get(unit) ?? unit))
}
