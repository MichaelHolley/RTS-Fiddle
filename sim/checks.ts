import { Transform } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import { Melee } from '../src/combat/engagement'
import { MAP_SIZE, SOLDIER_RADIUS, UNIT_REFORM_DISTANCE } from '../src/config'
import { isBlocked, pushOutOfObstacles } from '../src/terrain/collision'
import { Obstacles } from '../src/terrain/obstacles'
import { Combatant, Soldier, Unit } from '../src/units/components'
import { slotToWorld } from '../src/units/formation'
import type { Point } from '../src/units/formation'
import { nearestAlong } from '../src/units/bodyLine'
import { bodyOf, headingOf } from '../src/units/movement'

const HALF_MAP = MAP_SIZE / 2
/** Metres a soldier may overlap an obstacle, for rounding in 32-bit positions. */
const OBSTACLE_TOLERANCE = 0.05

/** Share of a machine's radius nobody may stand within; crowds may push a little into the rest. */
const MACHINE_CORE = 0.6

/** Seconds without progress after which a unit or soldier counts as stuck. */
const STUCK_SECONDS = 15
/** Metres to cover within `STUCK_SECONDS` to count as progress. */
const STUCK_DISTANCE = 1

/** Metres two slots may differ and still be the same one. */
const SLOT_TOLERANCE = 0.1

const UNITS = [Unit]
const SOLDIERS = [Soldier, Combatant]

/** Where a marching unit last made progress, and when. */
interface March extends Point {
  since: number
}

/** The slot a soldier is out of, and the closest it has come to it and when. */
interface Stray {
  slot: Point
  distance: number
  since: number
}

export type Report = (check: string, detail: string) => void

/** Rules every battle must keep, whatever the orders. Returns a function to call about once per simulated second. */
export function createChecks(world: World, report: Report): (seconds: number) => void {
  const marches = new Map<number, March>()
  const strays = new Map<number, Stray>()

  return (seconds) => {
    const members = checkSoldiers(world, report)
    checkMachines(world, report)
    checkMarches(world, marches, seconds, report)
    checkFormations(world, members, strays, seconds, report)
  }
}

function checkSoldiers(world: World, report: Report): Map<number, number[]> {
  const obstacles = world.resource(Obstacles)
  const soldiers = world.storage(Soldier)
  const { health } = world.storage(Combatant)
  const { translation } = world.storage(Transform)

  const members = new Map<number, number[]>()
  const slots = new Set<string>()
  for (const unit of world.query(UNITS)) members.set(unit, [])

  for (const eid of world.query(SOLDIERS)) {
    const x = translation.x.get(eid)
    const z = translation.z.get(eid)
    const at = `soldier ${eid} at (${x.toFixed(1)}, ${z.toFixed(1)})`

    if (![x, translation.y.get(eid), z, health.get(eid)].every(Number.isFinite)) {
      report('invalid number', at)
      continue
    }
    if (Math.abs(x) > HALF_MAP || Math.abs(z) > HALF_MAP) report('off the map', at)
    if (isBlocked(obstacles, x, z, SOLDIER_RADIUS - OBSTACLE_TOLERANCE)) report('inside an obstacle', at)

    const unit = soldiers.unit.get(eid)
    const unitMembers = members.get(unit)
    if (!unitMembers) {
      report('soldier without a unit', `${at} belongs to missing unit ${unit}`)
      continue
    }
    unitMembers.push(eid)

    const slot = `${unit}:${soldiers.slotX.get(eid).toFixed(2)}:${soldiers.slotZ.get(eid).toFixed(2)}`
    if (slots.has(slot)) report('two soldiers in one slot', `${at} in unit ${unit}`)
    slots.add(slot)
  }

  for (const [unit, list] of members) if (list.length === 0) report('unit without soldiers', `unit ${unit}`)
  return members
}

/** Soldiers go around a machine, never through it. */
function checkMachines(world: World, report: Report): void {
  const { unit } = world.storage(Soldier)
  const { translation, rotation } = world.storage(Transform)
  const everyone = Array.from(world.query(SOLDIERS))

  for (const machine of everyone) {
    const body = bodyOf(world, unit.get(machine))
    if (!body.walker) continue
    const heading = headingOf(rotation, machine)

    for (const eid of everyone) {
      const dx = translation.x.get(eid) - translation.x.get(machine)
      const dz = translation.z.get(eid) - translation.z.get(machine)
      const along = nearestAlong(body, heading, dx, dz)
      const distance = Math.hypot(dx - Math.sin(heading) * along, dz - Math.cos(heading) * along)
      if (eid === machine || distance >= body.radius * MACHINE_CORE) continue
      report('inside a machine', `soldier ${eid} in ${machine}`)
    }
  }
}

/** Units in melee stay where the fight is, out of formation. */
function inMelee(world: World, unit: number): boolean {
  const { engaged, closing } = world.resource(Melee)
  return engaged.has(unit) || closing.has(unit)
}

function isMarching(world: World, unit: number): boolean {
  const { center, destination } = world.storage(Unit)
  return center.x.get(unit) !== destination.x.get(unit) || center.z.get(unit) !== destination.z.get(unit)
}

/** A marching unit must keep advancing. */
function checkMarches(world: World, marches: Map<number, March>, seconds: number, report: Report): void {
  const { center } = world.storage(Unit)

  for (const unit of world.query(UNITS)) {
    if (!isMarching(world, unit) || inMelee(world, unit)) {
      marches.delete(unit)
      continue
    }

    const x = center.x.get(unit)
    const z = center.z.get(unit)
    const last = marches.get(unit)
    if (!last || Math.hypot(x - last.x, z - last.z) >= STUCK_DISTANCE) marches.set(unit, { x, z, since: seconds })
    else if (seconds - last.since >= STUCK_SECONDS) {
      report('stuck on the march', `unit ${unit} at (${x.toFixed(1)}, ${z.toFixed(1)})`)
    }
  }
}

/**
 * Every soldier of a halted unit must reach its slot, or the obstacle's edge if the slot is in one. Followed per soldier
 * and slot, since casualties and new orders keep handing out new slots.
 */
function checkFormations(
  world: World,
  members: Map<number, number[]>,
  strays: Map<number, Stray>,
  seconds: number,
  report: Report,
): void {
  const obstacles = world.resource(Obstacles)
  const { center, facing } = world.storage(Unit)
  const soldiers = world.storage(Soldier)
  const { translation } = world.storage(Transform)

  for (const [unit, eids] of members) {
    const exempt = isMarching(world, unit) || inMelee(world, unit)
    const at = { x: center.x.get(unit), z: center.z.get(unit) }

    for (const eid of eids) {
      const offset = { x: soldiers.slotX.get(eid), z: soldiers.slotZ.get(eid) }
      const slot = slotToWorld(at, facing.get(unit), offset, { x: 0, z: 0 })
      pushOutOfObstacles(obstacles, slot, SOLDIER_RADIUS)
      const distance = Math.hypot(translation.x.get(eid) - slot.x, translation.z.get(eid) - slot.z)
      if (exempt || distance <= UNIT_REFORM_DISTANCE) {
        strays.delete(eid)
        continue
      }

      const last = strays.get(eid)
      const sameSlot = last && Math.hypot(slot.x - last.slot.x, slot.z - last.slot.z) < SLOT_TOLERANCE
      if (!sameSlot || distance <= last.distance - STUCK_DISTANCE) strays.set(eid, { slot, distance, since: seconds })
      else if (seconds - last.since >= STUCK_SECONDS) {
        report('cannot reach its slot', `soldier ${eid} of unit ${unit}, ${distance.toFixed(1)} m away`)
      }
    }
  }
}
