import { Transform } from '@dylanebert/shallot'
import type { Resource, System, Vector4Field, World } from '@dylanebert/shallot'
import {
  SOLDIER_CATCH_UP,
  SOLDIER_RADIUS,
  SOLDIER_SPRINT,
  UNIT_DRIFT_DISTANCE,
  UNIT_REFORM_DISTANCE,
  UNIT_STRAGGLER_SHARE,
  UNIT_TYPES,
} from '../config'
import type { Body, UnitTypeId } from '../config'
import { findObstacles, isBlocked, nearestOnLine, pushOutOfObstacles } from '../terrain/collision'
import type { Obstacle, ObstacleField } from '../terrain/collision'
import { paceAt } from '../terrain/land'
import { Layout } from '../terrain/layout'
import { Obstacles } from '../terrain/obstacles'
import { MarchSpeed, MoveTarget, Soldier, Unit } from './components'
import { slotToWorld } from './formation'
import type { Point, SlotOffset } from './formation'
import { formationOf, slotHeading } from './heldFormation'

const ARRIVE_DISTANCE = 0.1

/** Metres ahead a soldier starts walking around an obstacle. */
const STEER_LOOKAHEAD = 2
// Each pass bends past one more obstacle, enough to thread the gap between neighbouring trees.
const STEER_PASSES = 3
/**
 * Ticks a soldier sticks to the side it chose, so it doesn't zigzag between two obstacles that disagree. Long enough to
 * round a boulder, short enough not to circle a clump of trees.
 */
const STEER_COMMITMENT = 60
/** Metres it sticks to it at least, or slow units would turn back before they reach the end of a fence. */
const STEER_COMMITMENT_DISTANCE = 4.8

/** Radians off its heading at which a walker stops walking and only turns. */
const WALKER_TURN_ONLY = 0.6

const UNITS = [Unit]
const SOLDIERS = [Soldier]
const MOVERS = [Soldier, MoveTarget]

/** The walkers of a marching unit: how many there are, how many are at their goal, and the sum of the centers they imply. */
interface WalkerGroup {
  count: number
  arrived: number
  x: number
  z: number
}

export const UnitScratch: Resource<{
  sizes: Map<number, number>
  stragglers: Map<number, number>
  /** Soldiers of each unit in the river, and the sum of the paces they keep there (see `paceAt`). */
  wading: Map<number, number>
  wadingPace: Map<number, number>
  marching: Map<number, number>
  walkers: Map<number, WalkerGroup>

  center: Point
  offset: SlotOffset
  slot: Point
}> = {
  create: () => ({
    sizes: new Map(),
    stragglers: new Map(),
    wading: new Map(),
    wadingPace: new Map(),
    marching: new Map(),
    walkers: new Map(),

    center: { x: 0, z: 0 },
    offset: { x: 0, z: 0 },
    slot: { x: 0, z: 0 },
  }),
}

export function setHeading(rotation: Vector4Field, eid: number, heading: number): void {
  rotation.set(eid, 0, Math.sin(heading / 2), 0, Math.cos(heading / 2))
}

export function headingOf(rotation: Vector4Field, eid: number): number {
  return 2 * Math.atan2(rotation.y.get(eid), rotation.w.get(eid))
}

/** Radians from a soldier's heading to `target`, the short way round. */
export function headingOffset(rotation: Vector4Field, eid: number, target: number): number {
  const current = headingOf(rotation, eid)
  return Math.atan2(Math.sin(target - current), Math.cos(target - current))
}

/** Turns a soldier toward `target` by at most `maxTurn` radians; returns how many are left. */
function turnToward(rotation: Vector4Field, eid: number, target: number, maxTurn: number): number {
  const delta = headingOffset(rotation, eid, target)
  if (Math.abs(delta) <= maxTurn) {
    setHeading(rotation, eid, target)
    return 0
  }

  setHeading(rotation, eid, target - delta + Math.sign(delta) * maxTurn)
  return Math.abs(delta) - maxTurn
}

export function bodyOf(world: World, unit: number): Body {
  return UNIT_TYPES[world.storage(Unit).type.get(unit) as UnitTypeId].body
}

function typeSpeed(world: World, unit: number): number {
  return UNIT_TYPES[world.storage(Unit).type.get(unit) as UnitTypeId].speed
}

/** Soldiers walk a little faster than their unit, to stay in their slots. Walkers lead theirs. */
const usualPace = (walker = false): number => (walker ? 1 : SOLDIER_CATCH_UP)

/** Metres per second a unit marches at on its own, in the formation it holds. */
export function ownSpeed(world: World, unit: number): number {
  return typeSpeed(world, unit) * (formationOf(world, unit)?.pace ?? 1)
}

/** Metres per second a unit marches at, on its own or with others. */
export function unitSpeed(world: World, unit: number): number {
  const own = ownSpeed(world, unit)
  return world.has(unit, MarchSpeed) ? Math.min(world.storage(MarchSpeed).speed.get(unit), own) : own
}

function isIdle(world: World, unit: number): boolean {
  const { center, destination } = world.storage(Unit)
  return center.x.get(unit) === destination.x.get(unit) && center.z.get(unit) === destination.z.get(unit)
}

function soldierSlot(world: World, soldier: number, unit: number): Point {
  const { center, offset, slot } = world.resource(UnitScratch)
  const units = world.storage(Unit)
  const soldiers = world.storage(Soldier)

  center.x = units.center.x.get(unit)
  center.z = units.center.z.get(unit)
  offset.x = soldiers.slotX.get(soldier)
  offset.z = soldiers.slotZ.get(soldier)

  return slotToWorld(center, units.facing.get(unit), offset, slot)
}

function setMoveTarget(world: World, eid: number, slot: Point, heading: number): void {
  if (!world.has(eid, MoveTarget)) {
    world.add(eid, MoveTarget, { x: slot.x, z: slot.z, heading })
    return
  }

  const targets = world.storage(MoveTarget)
  targets.x.set(eid, slot.x)
  targets.z.set(eid, slot.z)
  targets.heading.set(eid, heading)
}

/**
 * Share of its speed a unit marches at. While more than `UNIT_STRAGGLER_SHARE` of its soldiers wade through a river, the
 * whole unit slows down with them, so it stays together until its last ranks are across.
 */
function unitPace(world: World, unit: number): number {
  const { sizes, wading, wadingPace } = world.resource(UnitScratch)
  const count = wading.get(unit) ?? 0
  return count > (sizes.get(unit) ?? 0) * UNIT_STRAGGLER_SHARE ? (wadingPace.get(unit) ?? 0) / count : 1
}

/**
 * Walkers don't follow their unit's center: waiting for them, it would get them caught behind every fence. Each heads
 * straight for its own slot at the destination instead, and `centerOnWalkers` moves the center along with them.
 */
function leadWalker(world: World, eid: number, unit: number): void {
  const { sizes, marching, walkers, center: end, offset, slot: goal } = world.resource(UnitScratch)
  const { destination, facing } = world.storage(Unit)
  const soldiers = world.storage(Soldier)
  const { translation } = world.storage(Transform)
  const x = translation.x.get(eid)
  const z = translation.z.get(eid)

  end.x = destination.x.get(unit)
  end.z = destination.z.get(unit)
  offset.x = soldiers.slotX.get(eid)
  offset.z = soldiers.slotZ.get(eid)
  slotToWorld(end, facing.get(unit), offset, goal)

  let group = walkers.get(unit)
  if (!group) walkers.set(unit, (group = { count: 0, arrived: 0, x: 0, z: 0 }))
  group.count++
  group.x += x - (goal.x - end.x)
  group.z += z - (goal.z - end.z)

  pushOutOfObstacles(world.resource(Obstacles), goal, SOLDIER_RADIUS)

  // Several walkers can be sent to the same spot at an obstacle's edge, where they keep each other from arriving.
  const left = Math.hypot(goal.x - x, goal.z - z)
  if (left <= (sizes.get(unit) === 1 ? ARRIVE_DISTANCE : UNIT_REFORM_DISTANCE)) group.arrived++

  const arrived = left <= ARRIVE_DISTANCE
  const heading = arrived ? facing.get(unit) : Math.atan2(goal.x - x, goal.z - z)
  if (!arrived) marching.set(unit, heading)
  setMoveTarget(world, eid, goal, heading)
}

/** Puts the center of each marching walker unit in the middle of its walkers, or at the destination once all are there. */
function centerOnWalkers(world: World): void {
  const { marching, walkers } = world.resource(UnitScratch)
  const { center, destination } = world.storage(Unit)

  for (const [unit, { count, arrived, x, z }] of walkers) {
    const halted = arrived === count
    if (halted) marching.delete(unit)
    center.x.set(unit, halted ? destination.x.get(unit) : x / count)
    center.z.set(unit, halted ? destination.z.get(unit) : z / count)
  }
}

/**
 * A unit's center only advances while no more than `UNIT_STRAGGLER_SHARE` of its soldiers are beyond reform distance of
 * their slot, so the block stays whole without one soldier caught on a rock or a friend halting everyone.
 * Soldiers whose slot is inside an obstacle don't count: they walk around it and rejoin once the slot comes out.
 * Only a halted unit moves blocked slots to the obstacle's edge; doing that on the march would crowd many slots onto
 * one short stretch of edge.
 */
function updateUnits(world: World): void {
  const obstacles = world.resource(Obstacles)
  const layout = world.resource(Layout)
  const { sizes, stragglers, wading, wadingPace, marching, walkers } = world.resource(UnitScratch)
  const units = world.storage(Unit)
  const soldiers = world.storage(Soldier)
  const { translation } = world.storage(Transform)

  sizes.clear()
  stragglers.clear()
  wading.clear()
  wadingPace.clear()
  marching.clear()
  walkers.clear()

  for (const eid of world.query(SOLDIERS)) {
    const unit = soldiers.unit.get(eid)
    sizes.set(unit, (sizes.get(unit) ?? 0) + 1)

    const pace = paceAt(layout, translation.x.get(eid), translation.z.get(eid))
    if (pace < 1) {
      wading.set(unit, (wading.get(unit) ?? 0) + 1)
      wadingPace.set(unit, (wadingPace.get(unit) ?? 0) + pace)
    }

    const slot = soldierSlot(world, eid, unit)
    if (isBlocked(obstacles, slot.x, slot.z, SOLDIER_RADIUS)) continue
    const lag = Math.hypot(slot.x - translation.x.get(eid), slot.z - translation.z.get(eid))
    if (lag > UNIT_REFORM_DISTANCE) stragglers.set(unit, (stragglers.get(unit) ?? 0) + 1)
  }

  const { center, destination } = units
  for (const unit of world.query(UNITS)) {
    const dx = destination.x.get(unit) - center.x.get(unit)
    const dz = destination.z.get(unit) - center.z.get(unit)
    const remaining = Math.hypot(dx, dz)
    if (remaining === 0 || bodyOf(world, unit).walker) continue

    if ((stragglers.get(unit) ?? 0) <= (sizes.get(unit) ?? 0) * UNIT_STRAGGLER_SHARE) {
      const step = unitSpeed(world, unit) * unitPace(world, unit) * world.time.deltaTime
      if (remaining <= step) {
        center.x.set(unit, destination.x.get(unit))
        center.z.set(unit, destination.z.get(unit))
        continue
      }

      center.x.set(unit, center.x.get(unit) + (dx / remaining) * step)
      center.z.set(unit, center.z.get(unit) + (dz / remaining) * step)
    }

    marching.set(unit, Math.atan2(dx, dz))
  }

  for (const eid of world.query(SOLDIERS)) {
    const unit = soldiers.unit.get(eid)
    if (bodyOf(world, unit).walker && !isIdle(world, unit)) {
      leadWalker(world, eid, unit)
      continue
    }

    const slot = soldierSlot(world, eid, unit)
    const heading = marching.get(unit)
    if (heading !== undefined) {
      setMoveTarget(world, eid, slot, heading)
      continue
    }

    pushOutOfObstacles(obstacles, slot, SOLDIER_RADIUS)
    const drift = Math.hypot(slot.x - translation.x.get(eid), slot.z - translation.z.get(eid))
    if (!world.has(eid, MoveTarget) && drift <= UNIT_DRIFT_DISTANCE) continue
    setMoveTarget(world, eid, slot, slotHeading(world, eid, unit))
  }

  centerOnWalkers(world)
}

/** The part of an obstacle in a soldier's way: how far off it is and how far to the side it lies. */
interface Blocker {
  obstacle: Obstacle | null
  range: number
  side: number
  /** Whether the path crosses the obstacle's center line, rather than only brushing one of its ends. */
  crossed: boolean
}

const blocker: Blocker = { obstacle: null, range: 0, side: 0, crossed: false }

/** Finds the nearest obstacle a soldier walking along `heading` would bump into within `distance`. */
function findBlocker(
  field: ObstacleField,
  count: number,
  x: number,
  z: number,
  heading: number,
  distance: number,
): void {
  const forwardX = Math.sin(heading)
  const forwardZ = Math.cos(heading)
  blocker.obstacle = null
  blocker.range = Infinity

  for (let i = 0; i < count; i++) {
    const obstacle = field.found[i]
    const clearance = obstacle.radius + SOLDIER_RADIUS
    const ox = obstacle.x - x
    const oz = obstacle.z - z

    // How far to the side, and ahead, the obstacle's center line is where the soldier would meet it: where its path
    // crosses the line, or else the end that comes nearest to the path.
    const side = forwardX * oz - forwardZ * ox
    const ahead = ox * forwardX + oz * forwardZ
    const endSide = forwardX * obstacle.endZ - forwardZ * obstacle.endX
    const endAhead = obstacle.endX * forwardX + obstacle.endZ * forwardZ
    const at = endSide === 0 ? -Math.sign(endAhead) : Math.min(Math.max(-side / endSide, -1), 1)

    const meetSide = side + endSide * at
    const meetAhead = ahead + endAhead * at
    if (meetAhead <= 0 || Math.abs(meetSide) >= clearance) continue

    const range = Math.hypot(meetSide, meetAhead)
    if (range - clearance > distance || range >= blocker.range) continue

    blocker.obstacle = obstacle
    blocker.range = range
    blocker.side = meetSide
    blocker.crossed = endSide !== 0 && Math.abs(at) < 1
  }
}

/**
 * Which way to turn around a blocker: past the near side of an end the path only brushes, or, when a long obstacle lies
 * across the path, round the end that makes the shorter detour. Each step along it shortens that detour, so nobody
 * turns back halfway.
 */
function chooseTurn(way: Blocker, x: number, z: number, targetX: number, targetZ: number): number {
  const { obstacle, side, crossed } = way
  if (!obstacle || !crossed) return side > 0 ? 1 : -1

  const { x: cx, z: cz, endX, endZ } = obstacle
  const detour = (end: number): number =>
    Math.hypot(cx + endX * end - x, cz + endZ * end - z) +
    Math.hypot(cx + endX * end - targetX, cz + endZ * end - targetZ)

  const end = detour(1) < detour(-1) ? 1 : -1
  // The end lies to the side of the line to the obstacle's other end that a turn towards it takes.
  const towards = (cx + endX * end - x) * (cz - endZ * end - z) - (cz + endZ * end - z) * (cx - endX * end - x)
  return towards > 0 ? 1 : -1
}

/** The heading that just clears an obstacle when turning `turn` (1 or -1) around it. */
function headingAround(obstacle: Obstacle, x: number, z: number, turn: number): number {
  const clearance = obstacle.radius + SOLDIER_RADIUS

  // Seen from the nearest point of the center line both ends lie within a quarter turn, so their angles never wrap.
  const at = nearestOnLine(obstacle, x, z)
  const ahead = Math.atan2(obstacle.x + obstacle.endX * at - x, obstacle.z + obstacle.endZ * at - z)

  let widest = -Infinity
  for (let end = -1; end <= 1; end += 2) {
    const ox = obstacle.x + obstacle.endX * end - x
    const oz = obstacle.z + obstacle.endZ * end - z
    const bearing = Math.atan2(ox, oz) - ahead
    const offset = Math.asin(Math.min(clearance / Math.hypot(ox, oz), 1))
    widest = Math.max(widest, Math.atan2(Math.sin(bearing), Math.cos(bearing)) * turn + offset)
  }

  return ahead + widest * turn
}

/** The heading a soldier walks along, and its `MoveTarget.turn`. */
const course = { heading: 0, turn: 0 }

/** `heading` bent past everything in the way by turning `turn` around each obstacle, further the same way each time. */
function bendAround(
  field: ObstacleField,
  count: number,
  x: number,
  z: number,
  heading: number,
  distance: number,
  turn: number,
): number {
  let bent = heading
  for (let pass = 0; pass < STEER_PASSES; pass++) {
    findBlocker(field, count, x, z, bent, distance)
    if (!blocker.obstacle) break
    bent = headingAround(blocker.obstacle, x, z, turn)
  }

  return bent
}

/**
 * Sets `course` toward the target `(dx, dz)` away, bent past obstacles in the way so the soldier walks around them, not
 * into them. With unflattened slots a formation parts around both sides of one. The chosen side holds for `commitment`
 * ticks, so the soldier never zigzags.
 */
function steer(
  obstacles: ObstacleField,
  x: number,
  z: number,
  dx: number,
  dz: number,
  distance: number,
  commitment: number,
): void {
  const count = findObstacles(obstacles, x, z, SOLDIER_RADIUS + STEER_LOOKAHEAD)
  const direct = Math.atan2(dx, dz)

  findBlocker(obstacles, count, x, z, direct, distance)
  if (!blocker.obstacle) {
    course.turn = 0
    course.heading = direct
    return
  }

  if (course.turn !== 0) {
    const turn = Math.sign(course.turn)
    course.turn -= turn
    course.heading = bendAround(obstacles, count, x, z, direct, distance, turn)
    return
  }

  let turn = chooseTurn(blocker, x, z, x + dx, z + dz)
  let heading = bendAround(obstacles, count, x, z, direct, distance, turn)

  // A neighbouring obstacle can block that side. Turning back would lose sight of the first obstacle and start over,
  // forever, so take the other side if it leads on.
  if (Math.cos(heading - direct) < 0) {
    const other = bendAround(obstacles, count, x, z, direct, distance, -turn)
    if (Math.cos(other - direct) >= 0) {
      turn = -turn
      heading = other
    }
  }

  course.turn = turn * commitment
  course.heading = heading
}

function moveSoldiers(world: World): void {
  const layout = world.resource(Layout)
  const obstacles = world.resource(Obstacles)
  const { translation, rotation } = world.storage(Transform)
  const targets = world.storage(MoveTarget)
  const soldiers = world.storage(Soldier)

  for (const eid of world.query(MOVERS)) {
    const x = translation.x.get(eid)
    const z = translation.z.get(eid)
    const dx = targets.x.get(eid) - x
    const dz = targets.z.get(eid) - z
    const distance = Math.hypot(dx, dz)

    const unit = soldiers.unit.get(eid)
    const { turnSpeed, walker } = bodyOf(world, unit)
    const maxTurn = turnSpeed * world.time.deltaTime

    // Stragglers run as fast as their type can, even while their unit keeps pace with a slower one.
    const straggling = !walker && distance > UNIT_REFORM_DISTANCE
    const speed = straggling ? typeSpeed(world, unit) * SOLDIER_SPRINT : unitSpeed(world, unit) * usualPace(walker)
    const step = speed * paceAt(layout, x, z) * world.time.deltaTime
    if (distance <= ARRIVE_DISTANCE || distance <= step) {
      if (dx !== 0) translation.x.set(eid, targets.x.get(eid))
      if (dz !== 0) translation.z.set(eid, targets.z.get(eid))
      const left = turnToward(rotation, eid, targets.heading.get(eid), maxTurn)
      if (left === 0 && isIdle(world, unit)) world.remove(eid, MoveTarget)
      continue
    }

    const turn = targets.turn.get(eid)
    course.turn = turn
    const usualStep = unitSpeed(world, unit) * usualPace(walker) * world.time.deltaTime
    const commitment = Math.max(Math.round(STEER_COMMITMENT_DISTANCE / usualStep), STEER_COMMITMENT)
    steer(obstacles, x, z, dx, dz, distance, commitment)
    if (course.turn !== turn) targets.turn.set(eid, course.turn)

    // A walker sidesteps obstacles, facing its way ahead: it is too slow to turn around each tree.
    const { heading } = course
    const facing = walker ? Math.atan2(dx, dz) : heading
    const left = turnToward(rotation, eid, facing, maxTurn)
    const stride = walker ? step * Math.max(1 - left / WALKER_TURN_ONLY, 0) : step

    translation.x.set(eid, x + Math.sin(heading) * stride)
    translation.z.set(eid, z + Math.cos(heading) * stride)
  }
}

export const UnitSystem: System = {
  name: 'units',
  group: 'fixed',
  update: updateUnits,
}

export const MoveSystem: System = {
  name: 'move',
  group: 'fixed',
  after: [UnitSystem],
  update: moveSoldiers,
}
