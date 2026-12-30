import { MeshInstance, Transform } from '@dylanebert/shallot'
import type { System, World } from '@dylanebert/shallot'
import { Soldier, SoldierAnimation, Unit } from './components'
import { cameraPosition, soldierDetail, SoldierModels } from './model'
import { bodyOf } from './movement'

const DRAWN = [Soldier, SoldierAnimation, MeshInstance]

function showSoldiers(world: World): void {
  const models = world.resource(SoldierModels)
  const unitType = world.storage(Unit).type
  const soldiers = world.storage(Soldier)
  const { translation } = world.storage(Transform)
  const animation = world.storage(SoldierAnimation)
  const { mesh } = world.storage(MeshInstance)
  const camera = cameraPosition(world)

  for (const eid of world.query(DRAWN)) {
    const unit = soldiers.unit.get(eid)
    const [x, y, z] = [translation.x.get(eid), translation.y.get(eid), translation.z.get(eid)]
    const poses = models[unitType.get(unit)][soldierDetail(camera, bodyOf(world, unit), x, y, z)]

    const { idle, run } = poses.cover && animation.covering.get(eid) ? poses.cover : poses
    const wanted = animation.running.get(eid) ? run[Math.floor(animation.phase.get(eid) * run.length)] : idle

    if (mesh.get(eid) !== wanted) mesh.set(eid, wanted)
  }
}

/**
 * Shows every soldier's pose in the detail its distance to the camera asks for. Runs every frame rather than every
 * tick, because the camera also moves while the game is paused.
 */
export const SoldierMeshSystem: System = {
  name: 'soldierMesh',
  group: 'simulation',
  update: showSoldiers,
}
