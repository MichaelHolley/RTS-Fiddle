import { Devices, InputPlugin, Transform } from '@dylanebert/shallot'
import type { Plugin, Resource, System, World } from '@dylanebert/shallot'
import { drawLine, Gizmo, GizmoAsset, LinesPlugin, registerGizmo } from '@dylanebert/shallot/extras'
import { worldToViewport } from '@dylanebert/shallot/rendering'
import { Artillery } from '../combat/artillery'
import {
  CLICK_SELECT_RADIUS_PX,
  DOUBLE_CLICK_MS,
  DRAG_THRESHOLD_PX,
  KEYS,
  SELECTION_RING,
  SOLDIER_OUTLINE,
} from '../config'
import { RtsView, WorldPlugin } from '../scene/world'
import { Selected, Soldier, Unit } from '../units/components'
import { bodyReach } from '../units/bodyLine'
import { bodyOf } from '../units/movement'
import { UnitsPlugin } from '../units/units'
import { isCommanded } from './commander'
import { anyKey } from './keys'

const UNITS = [Unit]
const SOLDIERS = [Soldier]
const SELECTED_UNITS = [Unit, Selected]
const DIGIT_CODE = /^Digit(\d)$/

export interface DragState {
  startX: number
  startY: number
  currentX: number
  currentY: number
  dragging: boolean
  active: boolean
}

export const SelectionDrag: Resource<DragState> = {
  create: () => ({ startX: 0, startY: 0, currentX: 0, currentY: 0, dragging: false, active: false }),
}

const LastClick: Resource<{ unit: number; at: number }> = { create: () => ({ unit: -1, at: 0 }) }

export const ControlGroups: Resource<Map<string, number[]>> = { create: () => new Map() }

/** A selection made outside the frame loop (HUD unit cards), applied on the next setup tick. */
export const SelectionRequest: Resource<{ units: number[] | null }> = { create: () => ({ units: null }) }

const point: [number, number, number] = [0, 0, 0]

/** Ring gizmos by how far the body reaches. */
const SelectionRings: Resource<Map<number, number>> = { create: () => new Map() }

function selectionRing(world: World, reach: number): number {
  const rings = world.resource(SelectionRings)
  const known = rings.get(reach)
  if (known !== undefined) return known

  const { margin, lift, segments, color, edge } = SELECTION_RING
  const radius = reach + margin
  const ring = new GizmoAsset()

  const circle = (r: number, lineColor: number): void => {
    const vertex = (i: number): [number, number, number] => {
      const angle = (i / segments) * Math.PI * 2
      return [Math.cos(angle) * r, lift, Math.sin(angle) * r]
    }

    for (let i = 0; i < segments; i++) drawLine(ring, vertex(i), vertex(i + 1), lineColor)
  }

  // Later lines cover earlier ones, so from far away the edges disappear under the white instead of darkening it.
  circle(radius - edge, SOLDIER_OUTLINE.color)
  circle(radius + edge, SOLDIER_OUTLINE.color)
  circle(radius, color)

  const handle = registerGizmo(world, ring)
  rings.set(reach, handle)
  return handle
}

export function selectedUnits(world: World): number[] {
  return Array.from(world.query(SELECTED_UNITS))
}

export function selectedCount(world: World): number {
  let count = 0
  for (const _ of world.query(SELECTED_UNITS)) count++
  return count
}

/** Rings soldiers on foot. A walker's ring is wide enough to sink into slopes, so `markers.ts` drapes it on the ground. */
function syncRings(world: World): void {
  const soldiers = world.storage(Soldier)

  for (const eid of world.query(SOLDIERS)) {
    const unit = soldiers.unit.get(eid)
    const body = bodyOf(world, unit)
    const ringed = world.has(unit, Selected) && !body.walker
    if (ringed === world.has(eid, Gizmo)) continue

    if (ringed) {
      const handle = selectionRing(world, bodyReach(body))
      world.add(eid, Gizmo, { handle, width: SELECTION_RING.width })
    } else world.remove(eid, Gizmo)
  }
}

/** Selects those of `units` the player commands; the other side's are left out. */
export function setSelection(world: World, units: Iterable<number>, additive: boolean): void {
  const next = new Set(units)

  for (const unit of world.query(UNITS)) {
    const wasSelected = world.has(unit, Selected)
    const isSelected = isCommanded(world, unit) && (next.has(unit) || (additive && wasSelected))
    if (isSelected === wasSelected) continue

    if (isSelected) world.add(unit, Selected)
    else world.remove(unit, Selected)
  }

  syncRings(world)
}

/** Visits every soldier in view with the middle of its body in viewport pixels, and how far a machine's reaches there. */
function forEachSoldierOnScreen(
  world: World,
  visit: (unit: number, x: number, y: number, reach: number) => void,
): void {
  const camera = world.resource(RtsView).camera
  const { translation } = world.storage(Transform)
  const soldiers = world.storage(Soldier)

  for (const eid of world.query(SOLDIERS)) {
    const unit = soldiers.unit.get(eid)
    const body = bodyOf(world, unit)
    const { centerHeight, walker } = body
    point[0] = translation.x.get(eid)
    point[1] = translation.y.get(eid) + centerHeight
    point[2] = translation.z.get(eid)

    const screen = worldToViewport(world, camera, point)
    if (!screen) continue
    const [x, y] = screen

    // On foot everyone is about the size of the click radius, so only machines are measured.
    let reach = 0
    if (walker) {
      point[1] -= centerHeight
      const feet = worldToViewport(world, camera, point)
      const size = Math.max(bodyReach(body) / centerHeight, 1)
      if (feet) reach = Math.hypot(feet[0] - x, feet[1] - y) * size
    }
    visit(unit, x, y, reach)
  }
}

function selectRect(world: World, drag: DragState, additive: boolean): void {
  const minX = Math.min(drag.startX, drag.currentX)
  const maxX = Math.max(drag.startX, drag.currentX)
  const minY = Math.min(drag.startY, drag.currentY)
  const maxY = Math.max(drag.startY, drag.currentY)

  const units = new Set<number>()
  forEachSoldierOnScreen(world, (unit, x, y) => {
    if (x >= minX && x <= maxX && y >= minY && y <= maxY) units.add(unit)
  })

  setSelection(world, units, additive)
}

/** The unit of the soldier nearest to viewport point `(x, y)` within `CLICK_SELECT_RADIUS_PX` or on its body, or -1. */
export function pickUnit(world: World, x: number, y: number, wanted: (unit: number) => boolean = () => true): number {
  let nearest = -1
  let nearestDistance = CLICK_SELECT_RADIUS_PX
  forEachSoldierOnScreen(world, (unit, sx, sy, reach) => {
    if (!wanted(unit)) return
    const distance = Math.max(Math.hypot(sx - x, sy - y) - Math.max(reach - CLICK_SELECT_RADIUS_PX, 0), 0)
    if (distance > nearestDistance) return

    nearestDistance = distance
    nearest = unit
  })

  return nearest
}

function selectClick(world: World, drag: DragState, additive: boolean): void {
  const nearest = pickUnit(world, drag.currentX, drag.currentY, (unit) => isCommanded(world, unit))
  const last = world.resource(LastClick)
  const now = world.time.realElapsed * 1000

  const double = nearest >= 0 && nearest === last.unit && now - last.at <= DOUBLE_CLICK_MS

  last.unit = double ? -1 : nearest
  last.at = now

  if (double) setSelection(world, unitsLike(world, nearest), additive)
  else if (nearest >= 0) setSelection(world, [nearest], additive)
  else if (!additive) setSelection(world, [], false)
}

/** Every unit of `model`'s type and faction. */
export function unitsLike(world: World, model: number): number[] {
  const { type, faction } = world.storage(Unit)
  return Array.from(world.query(UNITS)).filter(
    (unit) => type.get(unit) === type.get(model) && faction.get(unit) === faction.get(model),
  )
}

function moveDrag(drag: DragState, x: number, y: number): void {
  drag.currentX = x
  drag.currentY = y
  if (!drag.dragging && Math.hypot(x - drag.startX, y - drag.startY) > DRAG_THRESHOLD_PX) drag.dragging = true
}

function endDrag(drag: DragState): void {
  drag.active = false
  drag.dragging = false
}

function updateDrag(world: World): void {
  const { pointer, keys } = world.resource(Devices)
  const drag = world.resource(SelectionDrag)
  // The next click calls the strike.
  const { aiming } = world.resource(Artillery)

  for (const event of pointer.buttonEvents) {
    if (event.button !== 'left') continue
    if (event.pressed) {
      if (drag.active || pointer.middle || aiming) continue

      drag.startX = drag.currentX = event.x
      drag.startY = drag.currentY = event.y
      drag.dragging = false
      drag.active = true
    } else if (drag.active) {
      moveDrag(drag, event.x, event.y)

      const additive = anyKey(keys.held, KEYS.shift)
      if (drag.dragging) selectRect(world, drag, additive)
      else selectClick(world, drag, additive)

      endDrag(drag)
    }
  }

  if (!drag.active) return
  if (pointer.left) moveDrag(drag, pointer.x, pointer.y)
  else endDrag(drag)
}

// Units are destroyed when their last soldier dies.
function pruneGroups(world: World, groups: Map<string, number[]>): void {
  for (const [key, units] of groups) {
    if (units.every((unit) => world.has(unit, Unit))) continue

    const alive = units.filter((unit) => world.has(unit, Unit))
    if (alive.length > 0) groups.set(key, alive)
    else groups.delete(key)
  }
}

function updateGroups(world: World): void {
  const { keys } = world.resource(Devices)
  const groups = world.resource(ControlGroups)

  const assign = anyKey(keys.held, KEYS.ctrl)
  const additive = anyKey(keys.held, KEYS.shift)

  pruneGroups(world, groups)
  if (assign && anyKey(keys.pressed, KEYS.selectAll)) setSelection(world, world.query(UNITS), false)

  for (const code of keys.pressed) {
    const key = DIGIT_CODE.exec(code)?.[1]
    if (key === undefined) continue

    // Both sides keep their own units under the same key.
    const group = groups.get(key) ?? []
    if (assign) {
      const units = [...group.filter((unit) => !isCommanded(world, unit)), ...selectedUnits(world)]
      if (units.length > 0) groups.set(key, units)
      else groups.delete(key)
    } else {
      const units = group.filter((unit) => isCommanded(world, unit))
      if (units.length > 0) setSelection(world, units, additive)
    }
  }
}

function applyRequest(world: World): void {
  const request = world.resource(SelectionRequest)
  if (!request.units) return

  setSelection(
    world,
    request.units.filter((unit) => world.has(unit, Unit)),
    false,
  )

  request.units = null
}

export const SelectionSystem: System = {
  name: 'selection',
  group: 'setup',
  update(world) {
    applyRequest(world)
    updateDrag(world)
    updateGroups(world)
  },
}

export const SelectionPlugin: Plugin = {
  name: 'RtsSelection',
  dependencies: [InputPlugin, LinesPlugin, WorldPlugin, UnitsPlugin],
  systems: [SelectionSystem],
}
