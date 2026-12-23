import { MeshInstance, MeshMaterial, Transform } from '@dylanebert/shallot'
import type { System, World } from '@dylanebert/shallot'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import { RADAR_SPEED } from '../config'
import { DISH_HEIGHT } from './buildings'

/** The turning part of a radar tower. */
interface Dish {
  entity: number
  yaw: number
}

const Dishes = { create: (): Dish[] => [] }

interface Tower {
  x: number
  y: number
  z: number
  yaw: number
  scale: number
}

/** Mounts a dish on a radar tower. */
export function spawnDish(world: World, { x, y, z, yaw, scale }: Tower, mesh: number, material: MaterialHandle): void {
  const entity = world.create()
  world.add(entity, Transform, {
    translation: [x, y + DISH_HEIGHT * scale, z],
    rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
    scale: [scale, scale, scale],
  })
  world.add(entity, MeshInstance, { mesh })
  world.add(entity, MeshMaterial, material)
  world.resource(Dishes).push({ entity, yaw })
}

/** Turns every radar dish with game time, so they stop while the battle is paused. */
export const RadarSystem: System = {
  name: 'radars',
  group: 'simulation',
  update(world) {
    const { rotation } = world.storage(Transform)
    for (const { entity, yaw } of world.resource(Dishes)) {
      const half = (yaw + world.time.elapsed * RADAR_SPEED) / 2
      rotation.set(entity, 0, Math.sin(half), 0, Math.cos(half))
    }
  },
}
