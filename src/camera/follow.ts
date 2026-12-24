import { Devices, Transform } from '@dylanebert/shallot'
import type { Resource, World } from '@dylanebert/shallot'
import { KEYS } from '../config'
import { anyKey } from '../input/keys'
import { Selected, Soldier } from '../units/components'
import type { Point } from '../units/formation'

const SOLDIERS = [Soldier]

/** Whether the camera keeps the selected units in the middle of the screen. */
const CameraFollow: Resource<{ active: boolean }> = { create: () => ({ active: false }) }

export function stopFollowing(world: World): void {
  world.resource(CameraFollow).active = false
}

/** Toggles following by key and returns the point to follow, or null while the camera is free. */
export function updateFollow(world: World): Point | null {
  const { keys } = world.resource(Devices)
  const follow = world.resource(CameraFollow)

  if (anyKey(keys.pressed, KEYS.follow) && !anyKey(keys.held, KEYS.ctrl)) follow.active = !follow.active
  if (!follow.active) return null

  const target = selectionCenter(world)
  if (!target) follow.active = false
  return target
}

/**
 * Average position of the selected soldiers, or null without any. Not `Unit.center`, which jumps on a split or join and
 * stands still while the soldiers brawl.
 */
function selectionCenter(world: World): Point | null {
  const owner = world.storage(Soldier).unit
  const { translation } = world.storage(Transform)

  let x = 0
  let z = 0
  let count = 0
  for (const eid of world.query(SOLDIERS)) {
    if (!world.has(owner.get(eid), Selected)) continue

    x += translation.x.get(eid)
    z += translation.z.get(eid)
    count++
  }

  return count > 0 ? { x: x / count, z: z / count } : null
}
