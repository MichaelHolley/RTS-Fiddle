import { Devices, Viewports } from '@dylanebert/shallot'
import type { Plugin, Resource, System, World } from '@dylanebert/shallot'
import { Orbit, OrbitPlugin } from '@dylanebert/shallot/extras'
import { CAMERA, KEYS, MAP_SIZE } from '../config'
import { pickGround } from '../input/ground'
import { anyKey } from '../input/keys'
import { RtsView, WorldPlugin } from '../scene/world'
import { type Heightmap, Terrain, terrainHeight } from '../terrain/heightmap'

const HALF_MAP = MAP_SIZE / 2
const ZOOM_STEP = 0.1
const DRAG_ROTATE_SPEED = 0.005
/** Per second, how quickly the orbit target eases to the ground height under it. */
const HEIGHT_FOLLOW_RATE = 4

const NO_KEYS: ReadonlySet<string> = new Set()

/**
 * Pan still owed by zoom-to-cursor. Orbit eases distance but snaps pan, so the pan is eased here
 * at Orbit's own rate, keeping the point under the cursor in place while the zoom plays out.
 */
const ZoomPan: Resource<{ x: number; z: number }> = { create: () => ({ x: 0, z: 0 }) }

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Total War-style tilt: pitch eases from `CAMERA.nearPitch` to `CAMERA.farPitch` as the camera zooms out.
 * Interpolated on log distance, since each wheel step scales distance by a constant factor,
 * so every step tilts by the same angle.
 */
function zoomPitch(distance: number): number {
  const t = Math.log(distance / CAMERA.minDistance) / Math.log(CAMERA.maxDistance / CAMERA.minDistance)
  return CAMERA.nearPitch + (CAMERA.farPitch - CAMERA.nearPitch) * clamp(t, 0, 1)
}

/** Raises `pitch` so the camera stays `CAMERA.groundClearance` above the terrain under it, e.g. behind a hill. */
function clearGround(
  terrain: Heightmap,
  pitch: number,
  yaw: number,
  distance: number,
  panX: number,
  panY: number,
  panZ: number,
): number {
  const reach = distance * Math.cos(pitch)
  const ground = terrainHeight(terrain, panX + reach * Math.sin(yaw), panZ + reach * Math.cos(yaw))
  const lift = (ground + CAMERA.groundClearance - panY) / distance
  return lift <= Math.sin(pitch) ? pitch : Math.asin(Math.min(lift, 1))
}

function axis(
  held: ReadonlySet<string>,
  positive: readonly string[],
  negative: readonly string[],
  edgePositive: boolean,
  edgeNegative: boolean,
): number {
  const plus = edgePositive || anyKey(held, positive)
  const minus = edgeNegative || anyKey(held, negative)
  return Number(plus) - Number(minus)
}

function updateCamera(world: World): void {
  const { keys, pointer } = world.resource(Devices)
  // Ctrl+letter is a command (Ctrl+A select all), not a camera move
  const held = anyKey(keys.held, KEYS.ctrl) ? NO_KEYS : keys.held
  const orbit = world.storage(Orbit)
  const eid = world.resource(RtsView).camera
  // Real time, so the camera moves while paused and at the same rate at any game speed
  const dt = world.time.realDeltaTime

  let yaw = orbit.yaw.get(eid)
  yaw += (Number(anyKey(held, KEYS.rotateRight)) - Number(anyKey(held, KEYS.rotateLeft))) * CAMERA.rotateSpeed * dt
  if (pointer.middle) yaw -= pointer.deltaX * DRAG_ROTATE_SPEED

  let panX = orbit.pan.x.get(eid)
  let panZ = orbit.pan.z.get(eid)
  const zoomPan = world.resource(ZoomPan)

  if (pointer.scroll !== 0) {
    const before = orbit.distance.get(eid)
    const after = clamp(before * (1 + Math.sign(pointer.scroll) * ZOOM_STEP), CAMERA.minDistance, CAMERA.maxDistance)
    orbit.distance.set(eid, after)

    // Zoom toward (or away from) the ground under the cursor, as in Total War: a camera at the
    // same pitch that shrinks its distance by `after / before` keeps that point on screen if
    // its target moves toward the point by the remaining fraction.
    const focus = pointer.hover ? pickGround(world, pointer.x, pointer.y) : null
    if (focus) {
      const pull = 1 - after / before
      zoomPan.x += (focus.x - panX - zoomPan.x) * pull
      zoomPan.z += (focus.z - panZ - zoomPan.z) * pull
    }
  }

  const ease = 1 - (1 - orbit.smoothness.get(eid)) ** (dt * 60)
  panX += zoomPan.x * ease
  panZ += zoomPan.z * ease
  zoomPan.x -= zoomPan.x * ease
  zoomPan.z -= zoomPan.z * ease

  const view = pointer.hover && !pointer.middle ? world.resource(Viewports).get(0) : undefined
  const forwardAmount = axis(
    held,
    KEYS.panForward,
    KEYS.panBack,
    view !== undefined && pointer.y < CAMERA.edgePanPx,
    view !== undefined && pointer.y > view.cssHeight - CAMERA.edgePanPx,
  )
  const rightAmount = axis(
    held,
    KEYS.panRight,
    KEYS.panLeft,
    view !== undefined && pointer.x > view.cssWidth - CAMERA.edgePanPx,
    view !== undefined && pointer.x < CAMERA.edgePanPx,
  )

  if (forwardAmount !== 0 || rightAmount !== 0) {
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    // Orbit places the camera at (sin yaw, cos yaw) from the target: forward = -(sin, cos), right = forward x up
    const moveX = -sin * forwardAmount + cos * rightAmount
    const moveZ = -cos * forwardAmount - sin * rightAmount
    const scale = (CAMERA.panSpeed * orbit.distance.get(eid) * dt) / Math.hypot(moveX, moveZ)
    panX += moveX * scale
    panZ += moveZ * scale
  }

  panX = clamp(panX, -HALF_MAP, HALF_MAP)
  panZ = clamp(panZ, -HALF_MAP, HALF_MAP)
  const terrain = world.resource(Terrain)
  const ground = terrainHeight(terrain, panX, panZ)
  const panY = orbit.pan.y.get(eid) + (ground - orbit.pan.y.get(eid)) * Math.min(HEIGHT_FOLLOW_RATE * dt, 1)

  const distance = orbit.distance.get(eid)
  const pitch = clearGround(terrain, zoomPitch(distance), yaw, distance, panX, panY, panZ)

  orbit.yaw.set(eid, yaw)
  orbit.pitch.set(eid, pitch)
  orbit.pan.set(eid, panX, panY, panZ)
}

const RtsCameraSystem: System = {
  name: 'control',
  group: 'setup',
  update: updateCamera,
}

export const RtsCameraPlugin: Plugin = {
  name: 'RtsCamera',
  dependencies: [OrbitPlugin, WorldPlugin],
  systems: [RtsCameraSystem],
}
