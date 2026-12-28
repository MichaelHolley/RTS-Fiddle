import { MeshInstance, Transform } from '@dylanebert/shallot'
import type { System, World } from '@dylanebert/shallot'
import { RUN_MIN_SPEED } from '../config'
import { Soldier, SoldierAnimation, Unit } from './components'
import { holdsRoof } from './heldFormation'
import { cameraPosition, soldierDetail, SoldierModels } from './model'
import { bodyOf, headingOf, headingOffset } from './movement'
import { TerrainContactSystem } from './terrainContact'

const ANIMATED = [Soldier, SoldierAnimation]

// Steps are measured from actual displacement so separation pushes and formation catch-up animate too.
function animateSoldiers(world: World): void {
  const models = world.resource(SoldierModels)
  const unitType = world.storage(Unit).type
  const soldiers = world.storage(Soldier)
  const { translation, rotation } = world.storage(Transform)
  const camera = cameraPosition(world)
  const animation = world.storage(SoldierAnimation)
  const { mesh } = world.storage(MeshInstance)

  const minStep = RUN_MIN_SPEED * world.time.deltaTime

  for (const eid of world.query(ANIMATED)) {
    const x = translation.x.get(eid)
    const z = translation.z.get(eid)
    const y = translation.y.get(eid)
    const unit = soldiers.unit.get(eid)
    const body = bodyOf(world, unit)

    let step = Math.hypot(x - animation.lastX.get(eid), z - animation.lastZ.get(eid))
    // A walker turning on the spot steps around instead of spinning on planted feet.
    if (body.walker) {
      step = Math.max(step, Math.abs(headingOffset(rotation, eid, animation.lastHeading.get(eid))) * body.radius)
      animation.lastHeading.set(eid, headingOf(rotation, eid))
    }
    animation.lastX.set(eid, x)
    animation.lastZ.set(eid, z)

    const model = models[unitType.get(unit)]
    const poses = model[soldierDetail(camera, body, x, y, z)]
    const { idle, run } = poses.cover && holdsRoof(world, eid, unit) ? poses.cover : poses

    let wanted = idle
    if (step > minStep) {
      const phase = (animation.phase.get(eid) + step / animation.cycleLength.get(eid)) % 1
      animation.phase.set(eid, phase)
      wanted = run[Math.floor(phase * run.length)]
    }

    if (mesh.get(eid) !== wanted) mesh.set(eid, wanted)
  }
}

export const AnimationSystem: System = {
  name: 'soldierAnimation',
  group: 'fixed',
  after: [TerrainContactSystem],
  update: animateSoldiers,
}
