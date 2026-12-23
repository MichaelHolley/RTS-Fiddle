import { MeshInstance, MeshMaterial, Transform } from '@dylanebert/shallot'
import type { System, World } from '@dylanebert/shallot'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import { WINDMILL_SPEED } from '../config'
import { SAIL_HUB } from './buildings'

const { sin, cos } = Math

/** The turning part of a windmill. */
interface Sails {
  entity: number
  yaw: number
}

const Windmills = { create: (): Sails[] => [] }

interface Mill {
  x: number
  y: number
  z: number
  yaw: number
  scale: number
}

/** Hangs a set of sails on a windmill standing at `mill`. */
export function spawnSails(world: World, { x, y, z, yaw, scale }: Mill, mesh: number, material: MaterialHandle): void {
  const front = SAIL_HUB.front * scale
  const entity = world.create()

  world.add(entity, Transform, {
    translation: [x + sin(yaw) * front, y + SAIL_HUB.height * scale, z + cos(yaw) * front],
    rotation: [0, sin(yaw / 2), 0, cos(yaw / 2)],
    scale: [scale, scale, scale],
  })
  world.add(entity, MeshInstance, { mesh })
  world.add(entity, MeshMaterial, material)
  world.resource(Windmills).push({ entity, yaw })
}

/** Turns every windmill's sails with game time, so they stop while the battle is paused. */
export const WindmillSystem: System = {
  name: 'windmills',
  group: 'simulation',
  update(world) {
    const { rotation } = world.storage(Transform)
    const half = (-world.time.elapsed * WINDMILL_SPEED) / 2

    for (const { entity, yaw } of world.resource(Windmills)) {
      // First a turn around the axle (local z), then the mill's own heading.
      rotation.set(
        entity,
        sin(yaw / 2) * sin(half),
        sin(yaw / 2) * cos(half),
        cos(yaw / 2) * sin(half),
        cos(yaw / 2) * cos(half),
      )
    }
  },
}
