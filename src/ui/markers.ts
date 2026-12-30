import { Devices, Transform } from '@dylanebert/shallot'
import type { Plugin, Resource, System, World } from '@dylanebert/shallot'
import { drawLine, LinesPlugin } from '@dylanebert/shallot/extras'
import { Artillery } from '../combat/artillery'
import { ARTILLERY, FACTIONS, SELECTION_RING, SOLDIER_OUTLINE, UNIT_TYPES } from '../config'
import type { FactionId, Spacing, UnitTypeId } from '../config'
import { isInSight } from '../input/commander'
import { Commands, CommandPlugin } from '../input/commands'
import { pickGround } from '../input/ground'
import { surfaceHeight, Terrain } from '../terrain/heightmap'
import type { Heightmap } from '../terrain/heightmap'
import { bodyReach } from '../units/bodyLine'
import { AttackOrder, Selected, Soldier, Unit } from '../units/components'
import { footprint, slotToWorld } from '../units/formation'
import type { Point, SlotOffset } from '../units/formation'
import { spacingOf } from '../units/heldFormation'
import { bodyOf } from '../units/movement'

const LIFT = 0.15
/** Longest straight piece of a marker line, so lines follow the ground over hills. */
const SEGMENT_LENGTH = 2

const MARKER_COLOR = 0xffe666
const ATTACK_COLOR = 0xff4d4d
const GROUND_COLOR = 0x476642
const LINE_WIDTH = 2

const ARROW_BASE = 0.6
const ARROW_TIP = 1.8
const ARROW_HALF_WIDTH = 1.2

const RING_SECONDS = 0.5
const RING_SEGMENTS = 32
const RING_START_RADIUS = 0.5
const RING_END_RADIUS = 1.5

const LINE = { width: LINE_WIDTH }
/** How far the range circle's color fades from `MARKER_COLOR` toward the ground, so it reads as a hint, not an order. */
const RANGE_FADE = 0.6
const RANGE_LINE = { width: 1 }
const SELECTION_LINE = { width: SELECTION_RING.width }
/** Metres from one dark edge of the crosshair's lines to the other, which keep it visible on any ground. */
const CROSSHAIR_EDGE = 0.25
const CROSSHAIR_LINE = { width: 4 }
/** Where each hair starts and ends, and how wide the inner circle is, as shares of the blast's radius. */
const HAIR = [0.12, 1.2] as const
const INNER_CIRCLE = 0.45

interface Ring {
  point: Point
  elapsed: number
}

const MoveRing: Resource<{ ring: Ring | null }> = { create: () => ({ ring: null }) }

const SOLDIERS = [Soldier]
const SELECTED_UNITS = [Unit, Selected]
const SELECTED_ATTACKERS = [Unit, Selected, AttackOrder]

const cornerPoint: Point = { x: 0, z: 0 }
const cornerOffset: SlotOffset = { x: 0, z: 0 }
const corners: Point[] = Array.from({ length: 4 }, () => ({ x: 0, z: 0 }))
const arrow: Point[] = Array.from({ length: 3 }, () => ({ x: 0, z: 0 }))

const destination: Point = { x: 0, z: 0 }
const rangeCenter: Point = { x: 0, z: 0 }
const walkerCenter: Point = { x: 0, z: 0 }

const segmentStart: [number, number, number] = [0, 0, 0]
const segmentEnd: [number, number, number] = [0, 0, 0]

function setCorner(corner: Point, center: Point, facing: number, x: number, z: number): void {
  cornerOffset.x = x
  cornerOffset.z = z

  slotToWorld(center, facing, cornerOffset, cornerPoint)

  corner.x = cornerPoint.x
  corner.z = cornerPoint.z
}

function groundPoint(map: Heightmap, x: number, z: number, out: [number, number, number]): void {
  out[0] = x
  out[1] = surfaceHeight(map, x, z) + LIFT
  out[2] = z
}

function drawGroundLine(world: World, from: Point, to: Point, color: number, line = LINE): void {
  const map = world.resource(Terrain)
  const pieces = Math.max(Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / SEGMENT_LENGTH), 1)

  groundPoint(map, from.x, from.z, segmentEnd)
  for (let i = 1; i <= pieces; i++) {
    segmentStart[0] = segmentEnd[0]
    segmentStart[1] = segmentEnd[1]
    segmentStart[2] = segmentEnd[2]

    const t = i / pieces
    groundPoint(map, from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, segmentEnd)
    drawLine(world, segmentStart, segmentEnd, color, line)
  }
}

function drawFootprint(
  world: World,
  center: Point,
  facing: number,
  files: number,
  ranks: number,
  spacing: Spacing,
  color = MARKER_COLOR,
): void {
  const { halfWidth, front, back } = footprint(files, ranks, spacing)

  setCorner(corners[0], center, facing, -halfWidth, front)
  setCorner(corners[1], center, facing, halfWidth, front)
  setCorner(corners[2], center, facing, halfWidth, back)
  setCorner(corners[3], center, facing, -halfWidth, back)

  for (let i = 0; i < 4; i++) drawGroundLine(world, corners[i], corners[(i + 1) % 4], color)

  setCorner(arrow[0], center, facing, -ARROW_HALF_WIDTH, front + ARROW_BASE)
  setCorner(arrow[1], center, facing, 0, front + ARROW_TIP)
  setCorner(arrow[2], center, facing, ARROW_HALF_WIDTH, front + ARROW_BASE)
  drawGroundLine(world, arrow[0], arrow[1], color)
  drawGroundLine(world, arrow[1], arrow[2], color)
}

function drawDestinations(world: World): void {
  const units = world.storage(Unit)
  const { target } = world.storage(AttackOrder)

  for (const unit of world.query(SELECTED_UNITS)) {
    // Attackers show where they are headed only while they hunt a target they lost sight of.
    if (world.has(unit, AttackOrder) && isInSight(world, target.get(unit))) continue

    destination.x = units.destination.x.get(unit)
    destination.z = units.destination.z.get(unit)
    if (destination.x === units.center.x.get(unit) && destination.z === units.center.z.get(unit)) continue

    const spacing = spacingOf(world, unit)
    drawFootprint(world, destination, units.facing.get(unit), units.files.get(unit), units.ranks.get(unit), spacing)
  }
}

// An attacker's destination follows its target, so the target is outlined instead.
function drawAttackTargets(world: World): void {
  const units = world.storage(Unit)
  const orders = world.storage(AttackOrder)
  const targets = new Set<number>()
  for (const unit of world.query(SELECTED_ATTACKERS)) targets.add(orders.target.get(unit))

  for (const target of targets) {
    if (!world.has(target, Unit) || !isInSight(world, target)) continue

    destination.x = units.center.x.get(target)
    destination.z = units.center.z.get(target)

    drawFootprint(
      world,
      destination,
      units.facing.get(target),
      units.files.get(target),
      units.ranks.get(target),
      spacingOf(world, target),
      ATTACK_COLOR,
    )
  }
}

function drawPreview(world: World): void {
  const { preview } = world.resource(Commands)
  if (!preview) return

  for (const { unit, layout, center, facing } of preview) {
    drawFootprint(world, center, facing, layout.rows[0].length, layout.rows.length, spacingOf(world, unit))
  }
}

function lerpChannel(from: number, to: number, t: number): number {
  return Math.round(from + (to - from) * t)
}

function fadedColor(t: number): number {
  const r = lerpChannel(MARKER_COLOR >> 16, GROUND_COLOR >> 16, t)
  const g = lerpChannel((MARKER_COLOR >> 8) & 0xff, (GROUND_COLOR >> 8) & 0xff, t)
  const b = lerpChannel(MARKER_COLOR & 0xff, GROUND_COLOR & 0xff, t)

  return (r << 16) | (g << 8) | b
}

function drawGroundCircle(
  world: World,
  center: Point,
  radius: number,
  segments: number,
  color: number,
  line: { width: number },
): void {
  const map = world.resource(Terrain)
  const { x, z } = center

  groundPoint(map, x + radius, z, segmentEnd)
  for (let i = 1; i <= segments; i++) {
    segmentStart[0] = segmentEnd[0]
    segmentStart[1] = segmentEnd[1]
    segmentStart[2] = segmentEnd[2]

    const angle = (i / segments) * Math.PI * 2
    groundPoint(map, x + Math.cos(angle) * radius, z + Math.sin(angle) * radius, segmentEnd)
    drawLine(world, segmentStart, segmentEnd, color, line)
  }
}

function drawRing(world: World, ring: Ring): void {
  const t = ring.elapsed / RING_SECONDS
  const radius = RING_START_RADIUS + (RING_END_RADIUS - RING_START_RADIUS) * t
  drawGroundCircle(world, ring.point, radius, RING_SEGMENTS, fadedColor(t), LINE)
}

// Units fire all around, not in a forward arc, so the range is a full circle around the unit's center.
function drawRanges(world: World): void {
  const units = world.storage(Unit)
  const color = fadedColor(RANGE_FADE)

  for (const unit of world.query(SELECTED_UNITS)) {
    const ranged = UNIT_TYPES[units.type.get(unit) as UnitTypeId].ranged
    if (!ranged) continue

    rangeCenter.x = units.center.x.get(unit)
    rangeCenter.z = units.center.z.get(unit)

    const segments = Math.ceil((Math.PI * 2 * ranged.range) / SEGMENT_LENGTH)
    drawGroundCircle(world, rangeCenter, ranged.range, segments, color, RANGE_LINE)
  }
}

/** Selection rings of walkers, following the ground under them; soldiers on foot get theirs in `selection.ts`. */
function drawWalkerRings(world: World): void {
  const owner = world.storage(Soldier).unit
  const { translation } = world.storage(Transform)
  const { margin, edge, segments, color } = SELECTION_RING

  for (const eid of world.query(SOLDIERS)) {
    const unit = owner.get(eid)
    if (!world.has(unit, Selected)) continue
    const body = bodyOf(world, unit)
    if (!body.walker) continue

    walkerCenter.x = translation.x.get(eid)
    walkerCenter.z = translation.z.get(eid)

    const radius = bodyReach(body) + margin
    drawGroundCircle(world, walkerCenter, radius - edge, segments, SOLDIER_OUTLINE.color, SELECTION_LINE)
    drawGroundCircle(world, walkerCenter, radius + edge, segments, SOLDIER_OUTLINE.color, SELECTION_LINE)
    drawGroundCircle(world, walkerCenter, radius, segments, color, SELECTION_LINE)
  }
}

/** A crosshair lying on the ground, its outer circle as wide as the explosion. */
function drawCrosshair(world: World, at: Point, color: number): void {
  const { radius } = ARTILLERY.blast
  const segments = Math.ceil((Math.PI * 2 * radius) / (SEGMENT_LENGTH / 2))
  const ink = SOLDIER_OUTLINE.color

  for (const r of [radius, radius * INNER_CIRCLE]) {
    drawGroundCircle(world, at, r - CROSSHAIR_EDGE, segments, ink, CROSSHAIR_LINE)
    drawGroundCircle(world, at, r + CROSSHAIR_EDGE, segments, ink, CROSSHAIR_LINE)
    drawGroundCircle(world, at, r, segments, color, CROSSHAIR_LINE)
  }

  const [near, far] = [HAIR[0] * radius, HAIR[1] * radius]
  for (const [dx, dz] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    const hair = (side: number, hairColor: number): void => {
      const from = { x: at.x + dx * near - dz * side, z: at.z + dz * near + dx * side }
      const to = { x: at.x + dx * far - dz * side, z: at.z + dz * far + dx * side }
      drawGroundLine(world, from, to, hairColor, CROSSHAIR_LINE)
    }

    hair(-CROSSHAIR_EDGE, ink)
    hair(CROSSHAIR_EDGE, ink)
    hair(0, color)
  }
}

/** Yellow under the cursor while aiming; in the color of the side that called it until the shell lands. */
function drawArtillery(world: World): void {
  const { aiming, batteries } = world.resource(Artillery)
  batteries.forEach(({ target }, faction) => {
    if (target) drawCrosshair(world, target, FACTIONS[faction as FactionId].color)
  })

  const { pointer } = world.resource(Devices)
  const at = aiming && pointer.hover ? pickGround(world, pointer.x, pointer.y) : null
  if (at) drawCrosshair(world, at, MARKER_COLOR)
}

function drawMoveRing(world: World): void {
  const commands = world.resource(Commands)
  const state = world.resource(MoveRing)

  if (commands.ping) {
    state.ring = { point: commands.ping, elapsed: 0 }
    commands.ping = null
  }

  const { ring } = state
  if (!ring) return

  ring.elapsed += world.time.realDeltaTime
  if (ring.elapsed >= RING_SECONDS) {
    state.ring = null
    return
  }

  drawRing(world, ring)
}

const MarkersSystem: System = {
  name: 'markers',
  group: 'simulation',
  update(world) {
    drawDestinations(world)
    drawAttackTargets(world)
    drawRanges(world)
    drawWalkerRings(world)
    drawPreview(world)
    drawArtillery(world)
    drawMoveRing(world)
  },
}

export const MarkersPlugin: Plugin = {
  name: 'RtsMarkers',
  dependencies: [LinesPlugin, CommandPlugin],
  systems: [MarkersSystem],
}
