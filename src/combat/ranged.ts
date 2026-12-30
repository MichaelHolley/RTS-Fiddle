import { Transform } from '@dylanebert/shallot'
import type { Resource, System, World } from '@dylanebert/shallot'
import { LASER_MISS_SPREAD, UNIT_TYPES } from '../config'
import type { FactionId, RangedStats, UnitTypeId } from '../config'
import { BattleRandom } from '../random'
import { surfaceHeight, Terrain } from '../terrain/heightmap'
import { AttackOrder, Combatant, MoveTarget, Soldier, Unit } from '../units/components'
import { bodyOf, headingOf, headingOffset, MoveSystem, unitSpeed, UnitScratch } from '../units/movement'
import { BURST_HEIGHT, showBlast } from './blast'
import { BoltSystem, launchBolt } from './bolts'
import type { Vec3 } from './bolts'
import { cooldownAfter, Melee } from './engagement'
import { canSee, giveAway } from './sight'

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

/** Metres across the flash at the muzzle of a gun that fires shells, as a share of their blast. */
const MUZZLE_FLASH = 0.35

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

const canReach = ({ range, minRange = 0 }: RangedStats, distance: number): boolean =>
  distance <= range && distance >= minRange

// Total War infantry only fire standing still: at their attack order's target, otherwise the nearest enemy unit in range.
// Any friend who sees the enemy will do.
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
    const side = faction.get(unit) as FactionId
    const ordered = world.has(unit, AttackOrder) ? orders.target.get(unit) : 0
    if (ordered !== 0) {
      const inSight = world.has(ordered, Unit) && canSee(world, side, ordered)
      const inRange = inSight && canReach(ranged, distanceBetween(unit, ordered))
      if (inRange) targets.set(unit, ordered)
      // A walker held up on its way fires at whoever is near instead.
      if (inRange || !(bodyOf(world, unit).walker && engaged.has(unit))) continue
    }

    let nearest = ranged.range
    for (const other of all) {
      if (faction.get(other) === side || !canSee(world, side, other)) continue
      const distance = distanceBetween(unit, other)
      if (distance > nearest || !canReach(ranged, distance)) continue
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
  let tx = translation.x.get(target)
  let tz = translation.z.get(target)
  const distance = Math.hypot(tx - x, tz - z)
  if (!canReach(ranged, distance)) return false

  // A shell bursts where it was aimed, so the gunner aims ahead of a marching unit.
  const victimUnit = world.storage(Soldier).unit.get(target)
  const march = world.resource(UnitScratch).marching.get(victimUnit)
  if (ranged.blast && march !== undefined) {
    const lead = (unitSpeed(world, victimUnit) * distance) / ranged.bolt.speed
    tx += Math.sin(march) * lead
    tz += Math.cos(march) * lead
  }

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
  aim[2] = tz + Math.sin(angle) * spread

  const { centerHeight, walker } = bodyOf(world, victimUnit)
  // Bolts pass at chest height; shells burst on the ground, or against the machine they hit.
  if (ranged.blast && !(hit && walker)) aim[1] = surfaceHeight(world.resource(Terrain), aim[0], aim[2]) + BURST_HEIGHT
  else aim[1] = translation.y.get(target) + centerHeight

  const { bolt: type, damage, blast } = ranged
  launchBolt(world, { type, from: muzzle, to: aim, target: hit ? world.ref(target) : 0, damage, blast, faction })
  if (blast) {
    const [flashX, flashY, flashZ] = muzzle
    showBlast(world, { x: flashX, y: flashY, z: flashZ, radius: blast.radius * MUZZLE_FLASH, faction, flash: true })
  }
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

    let gaveFire = false
    for (const eid of members.get(unit) ?? []) {
      if (fighting.has(eid) && !walker) continue
      if (ranged.arc !== undefined && !bringToBear(world, eid, enemy, ranged.arc)) continue
      if (cooldown.get(eid) > 0) continue

      let fired = false
      for (const from of ranged.muzzles) {
        const victim = victims[Math.floor(roll() * victims.length)]
        if (shoot(world, eid, from, victim, ranged, faction.get(unit) as FactionId)) fired = true
      }
      if (!fired) continue
      gaveFire = true
      cooldown.set(eid, cooldownAfter(world, ranged.interval))
    }

    // Bolts never come out of nowhere.
    if (gaveFire) giveAway(world, unit)
  }
}

export const RangedSystem: System = {
  name: 'ranged',
  group: 'fixed',
  after: [BoltSystem],
  before: [MoveSystem],
  update: fire,
}
