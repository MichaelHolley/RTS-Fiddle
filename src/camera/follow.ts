import { Transform } from '@dylanebert/shallot'
import type { Resource, World } from '@dylanebert/shallot'
import { Selected, Soldier } from '../units/components'
import type { Point } from '../units/formation'

const SOLDIERS = [Soldier]

/** Whether the camera keeps the selected units in the middle of the screen. */
const CameraFollow: Resource<{ active: boolean }> = { create: () => ({ active: false }) }

export function isFollowing(world: World): boolean {
  return world.resource(CameraFollow).active
}

export function toggleFollowing(world: World): void {
  const follow = world.resource(CameraFollow)
  follow.active = !follow.active
}

export function stopFollowing(world: World): void {
  world.resource(CameraFollow).active = false
}

/** The point to follow, or null while the camera is free. Following ends once nothing is selected. */
export function followedPoint(world: World): Point | null {
  if (!isFollowing(world)) return null

  const target = selectionCenter(world)
  if (!target) stopFollowing(world)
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
