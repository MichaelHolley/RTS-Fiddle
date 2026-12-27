import { Transform } from '@dylanebert/shallot'
import type { Resource, System, World } from '@dylanebert/shallot'
import { FACTIONS, LASER_MISS_SPREAD, UNIT_TYPES } from '../config'
import type { FactionId, RangedStats, UnitTypeId } from '../config'
import { BattleRandom } from '../random'
import { AttackOrder, Combatant, MoveTarget, Soldier, Unit } from '../units/components'
import { bodyOf, headingOf, headingOffset, MoveSystem, UnitScratch } from '../units/movement'
import { BoltSystem, launchBolt } from './bolts'
import type { Vec3 } from './bolts'
import { cooldownAfter, Melee } from './engagement'

const UNITS = [Unit]
const SOLDIERS = [Soldier, Combatant]

interface RangedState {
  members: Map<number, number[]>
  /** The enemy unit each halted ranged unit fires at this tick. */
  targets: Map<number, number>
}

export const Ranged: Resource<RangedState> = {
  create: () => ({ members: new Map(), targets: new Map() }),
}

/** Radians off its target a soldier with a firing arc doesn't bother to turn for. */
const AIM_TOLERANCE = 0.01

const muzzle: Vec3 = [0, 0, 0]
const aim: Vec3 = [0, 0, 0]

function groupMembers(world: World, members: Map<number, number[]>): void {
  for (const list of members.values()) list.length = 0

  const soldiers = world.storage(Soldier)
  for (const eid of world.query(SOLDIERS)) {
    const unit = soldiers.unit.get(eid)
    const list = members.get(unit)
    if (list) list.push(eid)
    else members.set(unit, [eid])
  }

  for (const [unit, list] of members) if (list.length === 0) members.delete(unit)
}

function rangedStats(world: World, unit: number): RangedStats | undefined {
  return UNIT_TYPES[world.storage(Unit).type.get(unit) as UnitTypeId].ranged
}

// Total War infantry only fire standing still: at their attack order's target, otherwise the nearest enemy unit in range.
function pickTargets(world: World, targets: Map<number, number>): void {
  targets.clear()
  const { marching } = world.resource(UnitScratch)
  const { engaged } = world.resource(Melee)
  const { center, faction } = world.storage(Unit)
  const orders = world.storage(AttackOrder)
  const all = Array.from(world.query(UNITS))

  const distanceBetween = (a: number, b: number): number =>
    Math.hypot(center.x.get(b) - center.x.get(a), center.z.get(b) - center.z.get(a))

  for (const unit of all) {
    const ranged = rangedStats(world, unit)
    if (!ranged || marching.has(unit)) continue
    const ordered = world.has(unit, AttackOrder) ? orders.target.get(unit) : 0
    if (ordered !== 0) {
      const inRange = world.has(ordered, Unit) && distanceBetween(unit, ordered) <= ranged.range
      if (inRange) targets.set(unit, ordered)
      // A walker held up on its way fires at whoever is near instead.
      if (inRange || !(bodyOf(world, unit).walker && engaged.has(unit))) continue
    }

    let nearest = ranged.range
    for (const other of all) {
      if (faction.get(other) === faction.get(unit)) continue
      const distance = distanceBetween(unit, other)
      if (distance > nearest) continue
      nearest = distance
      targets.set(unit, other)
    }
  }
}

function faceTarget(world: World, eid: number, x: number, z: number, heading: number): void {
  if (world.has(eid, MoveTarget)) world.storage(MoveTarget).heading.set(eid, heading)
  else world.add(eid, MoveTarget, { x, z, heading })
}

/** Fires one of the soldier's muzzles; returns false, firing nothing, while the target is out of range. */
function shoot(
  world: World,
  eid: number,
  [right, up, ahead]: RangedStats['muzzles'][number],
  target: number,
  ranged: RangedStats,
  faction: FactionId,
): boolean {
  const { translation, rotation } = world.storage(Transform)
  const x = translation.x.get(eid)
  const z = translation.z.get(eid)
  const tx = translation.x.get(target)
  const tz = translation.z.get(target)
  if (Math.hypot(tx - x, tz - z) > ranged.range) return false

  const roll = world.resource(BattleRandom)
  const hit = roll() < ranged.accuracy
  const spread = hit ? 0 : LASER_MISS_SPREAD
  const angle = roll() * Math.PI * 2

  const forwardX = Math.sin(headingOf(rotation, eid))
  const forwardZ = Math.cos(headingOf(rotation, eid))
  muzzle[0] = x + forwardX * ahead - forwardZ * right
  muzzle[1] = translation.y.get(eid) + up
  muzzle[2] = z + forwardZ * ahead + forwardX * right
  aim[0] = tx + Math.cos(angle) * spread
  aim[1] = translation.y.get(target) + bodyOf(world, world.storage(Soldier).unit.get(target)).centerHeight
  aim[2] = tz + Math.sin(angle) * spread

  launchBolt(world, ranged.bolt, muzzle, aim, hit ? world.ref(target) : 0, ranged.damage, FACTIONS[faction].color)
  if (ranged.arc === undefined) faceTarget(world, eid, x, z, Math.atan2(tx - x, tz - z))
  return true
}

/** Turns a soldier with a firing arc toward the unit it fires at; returns whether that is in its arc yet. */
function bringToBear(world: World, eid: number, enemy: number, arc: number): boolean {
  const { translation, rotation } = world.storage(Transform)
  const { center } = world.storage(Unit)
  const x = translation.x.get(eid)
  const z = translation.z.get(eid)

  const bearing = Math.atan2(center.x.get(enemy) - x, center.z.get(enemy) - z)
  const offset = Math.abs(headingOffset(rotation, eid, bearing))
  if (offset > AIM_TOLERANCE) faceTarget(world, eid, x, z, bearing)
  return offset <= arc
}

/** Each ready soldier of a halted ranged unit fires at a random soldier of its unit's target, if that one is in range. */
function fire(world: World): void {
  const { members, targets } = world.resource(Ranged)
  const roll = world.resource(BattleRandom)
  const { fighting } = world.resource(Melee)
  const { faction } = world.storage(Unit)
  const { cooldown } = world.storage(Combatant)

  groupMembers(world, members)
  pickTargets(world, targets)

  for (const [unit, enemy] of targets) {
    const ranged = rangedStats(world, unit)!
    const { walker } = bodyOf(world, unit)
    const victims = members.get(enemy)
    if (!victims) continue
    for (const eid of members.get(unit) ?? []) {
      if (fighting.has(eid) && !walker) continue
      if (ranged.arc !== undefined && !bringToBear(world, eid, enemy, ranged.arc)) continue
      if (cooldown.get(eid) > 0) continue

      let fired = false
      for (const from of ranged.muzzles) {
        const victim = victims[Math.floor(roll() * victims.length)]
        if (shoot(world, eid, from, victim, ranged, faction.get(unit) as FactionId)) fired = true
      }
      if (fired) cooldown.set(eid, cooldownAfter(world, ranged.interval))
    }
  }
}

export const RangedSystem: System = {
  name: 'ranged',
  group: 'fixed',
  after: [BoltSystem],
  before: [MoveSystem],
  update: fire,
}
