import { Devices, InputPlugin, lookAtRotation, Transform, Viewports } from '@dylanebert/shallot'
import type { Plugin, Resource, System, World } from '@dylanebert/shallot'
import { CAMERA, FactionId, KEYS, MAP_SIZE } from '../config'
import { pickGround } from '../input/ground'
import { anyKey } from '../input/keys'
import { RtsView, WorldPlugin } from '../scene/world'
import { groundHeight, type Heightmap, Terrain, terrainHeight } from '../terrain/heightmap'
import { deployment } from '../units/deployment'
import { followedPoint, stopFollowing } from './follow'

const HALF_MAP = MAP_SIZE / 2
const ZOOM_STEP = 0.1
const DRAG_ROTATE_SPEED = 0.005

/** Per second, how quickly the orbit target eases to the ground height under it. */
const HEIGHT_FOLLOW_RATE = 4
/** Fraction of the way to its target the camera eases in a 60th of a second. */
const SMOOTHNESS = 0.3

const NO_KEYS: ReadonlySet<string> = new Set()

/** Direction and distance from the point the camera looks at to the camera. */
interface OrbitPose {
  yaw: number
  /** Radians above the horizon. */
  pitch: number
  distance: number
}

interface CameraOrbit extends OrbitPose {
  /** The point on the ground the camera looks at. */
  pan: { x: number; y: number; z: number }
  /** The eased pose on screen, following the wanted one above; null jumps straight to it on the next frame. */
  shown: OrbitPose | null
}

/**
 * Where the player wants the camera. Kept here instead of in Shallot's `Orbit`, which eases on game time and so freezes
 * zoom and rotation while the game is paused and drags them out in slow motion.
 */
export const CameraOrbit: Resource<CameraOrbit> = {
  create() {
    const { origin } = deployment(FactionId.Blue)
    const distance = (CAMERA.minDistance + CAMERA.maxDistance) / 2

    return {
      yaw: CAMERA.yaw,
      pitch: zoomPitch(distance),
      distance,
      pan: { x: origin.x, y: 0, z: origin.z },
      shown: null,
    }
  },
}

/**
 * Pan still owed by zoom-to-cursor. Key pans move the camera at once, but this part is eased at the same rate as the
 * distance, keeping the point under the cursor in place while the zoom plays out.
 */
const ZoomPan: Resource<{ x: number; z: number }> = { create: () => ({ x: 0, z: 0 }) }

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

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
  const ground = groundHeight(terrain, panX + reach * Math.sin(yaw), panZ + reach * Math.cos(yaw))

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
  const orbit = world.resource(CameraOrbit)
  // Real time, so the camera moves while paused and at the same rate at any game speed
  const dt = world.time.realDeltaTime

  let { yaw } = orbit
  yaw += (Number(anyKey(held, KEYS.rotateRight)) - Number(anyKey(held, KEYS.rotateLeft))) * CAMERA.rotateSpeed * dt
  if (pointer.middle) yaw -= pointer.deltaX * DRAG_ROTATE_SPEED

  let { x: panX, z: panZ } = orbit.pan
  const zoomPan = world.resource(ZoomPan)
  const followed = followedPoint(world)

  if (pointer.scroll !== 0) {
    const before = orbit.distance
    const after = clamp(before * (1 + Math.sign(pointer.scroll) * ZOOM_STEP), CAMERA.minDistance, CAMERA.maxDistance)
    orbit.distance = after

    // Zoom toward (or away from) the ground under the cursor, as in Total War: a camera at the
    // same pitch that shrinks its distance by `after / before` keeps that point on screen if
    // its target moves toward the point by the remaining fraction.
    // While following, the zoom stays on the followed units instead.
    const focus = pointer.hover && !followed ? pickGround(world, pointer.x, pointer.y) : null
    if (focus) {
      const pull = 1 - after / before
      zoomPan.x += (focus.x - panX - zoomPan.x) * pull
      zoomPan.z += (focus.z - panZ - zoomPan.z) * pull
    }
  }

  const ease = 1 - (1 - SMOOTHNESS) ** (dt * 60)
  panX += zoomPan.x * ease
  panZ += zoomPan.z * ease
  zoomPan.x -= zoomPan.x * ease
  zoomPan.z -= zoomPan.z * ease

  if (followed) {
    const followEase = 1 - Math.exp(-CAMERA.followRate * dt)
    panX += (followed.x - panX) * followEase
    panZ += (followed.z - panZ) * followEase
  }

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
    stopFollowing(world)

    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)

    // The camera sits at (sin yaw, cos yaw) from the target: forward = -(sin, cos), right = forward x up
    const moveX = -sin * forwardAmount + cos * rightAmount
    const moveZ = -cos * forwardAmount - sin * rightAmount
    const scale = (CAMERA.panSpeed * orbit.distance * dt) / Math.hypot(moveX, moveZ)
    panX += moveX * scale
    panZ += moveZ * scale
  }

  panX = clamp(panX, -HALF_MAP, HALF_MAP)
  panZ = clamp(panZ, -HALF_MAP, HALF_MAP)
  const terrain = world.resource(Terrain)
  const ground = terrainHeight(terrain, panX, panZ)
  const panY = orbit.pan.y + (ground - orbit.pan.y) * Math.min(HEIGHT_FOLLOW_RATE * dt, 1)

  const { distance } = orbit
  orbit.yaw = yaw
  orbit.pitch = clearGround(terrain, zoomPitch(distance), yaw, distance, panX, panY, panZ)
  orbit.pan.x = panX
  orbit.pan.y = panY
  orbit.pan.z = panZ

  placeCamera(world, orbit, ease)
}

/** Eases the shown pose toward the wanted one and moves the camera there. */
function placeCamera(world: World, orbit: CameraOrbit, ease: number): void {
  const { yaw, pitch, distance, pan } = orbit
  const shown = (orbit.shown ??= { yaw, pitch, distance })

  shown.yaw += (yaw - shown.yaw) * ease
  shown.pitch += (pitch - shown.pitch) * ease
  shown.distance += (distance - shown.distance) * ease

  const reach = shown.distance * Math.cos(shown.pitch)
  const x = pan.x + reach * Math.sin(shown.yaw)
  const y = pan.y + shown.distance * Math.sin(shown.pitch)
  const z = pan.z + reach * Math.cos(shown.yaw)

  const { camera } = world.resource(RtsView)
  const { translation, rotation } = world.storage(Transform)

  translation.set(camera, x, y, z)
  rotation.set(camera, ...lookAtRotation(x, y, z, pan.x, pan.y, pan.z))
}

const RtsCameraSystem: System = {
  name: 'control',
  group: 'setup',
  update: updateCamera,
}

export const RtsCameraPlugin: Plugin = {
  name: 'RtsCamera',
  dependencies: [InputPlugin, WorldPlugin],
  systems: [RtsCameraSystem],
}
