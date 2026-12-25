import { Transform } from '@dylanebert/shallot'
import type { System, World } from '@dylanebert/shallot'
import { surfaceHeight, Terrain } from '../terrain/heightmap'
import { Soldier } from './components'
import { SeparationSystem } from './separation'

/**
 * Metres per second soldiers rise or sink at most: faster than they run over any hill, but slow enough that one stepping
 * over the side of a bridge climbs or drops instead of jumping.
 */
const CLIMB_SPEED = 12

const SOLDIERS = [Soldier]

// Runs after separation, which settles soldiers' ground positions, obstacles included.
function standOnGround(world: World): void {
  const map = world.resource(Terrain)
  const { translation } = world.storage(Transform)
  const climb = CLIMB_SPEED * world.time.deltaTime

  for (const eid of world.query(SOLDIERS)) {
    const y = translation.y.get(eid)
    const surface = surfaceHeight(map, translation.x.get(eid), translation.z.get(eid))
    if (surface !== y) translation.y.set(eid, Math.min(Math.max(surface, y - climb), y + climb))
  }
}

export const TerrainContactSystem: System = {
  name: 'terrainContact',
  group: 'fixed',
  after: [SeparationSystem],
  update: standOnGround,
}
