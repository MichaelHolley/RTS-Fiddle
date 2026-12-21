import { Devices, MeshInstance } from '@dylanebert/shallot'
import type { System, World } from '@dylanebert/shallot'
import { KEYS } from '../config'
import { anyKey } from '../input/keys'
import { Soldier, SoldierGlow, Unit } from './components'
import { SoldierModels } from './model'

const GLOWING = [Soldier, SoldierGlow]

// Temporary debug view: G hides and shows the soldiers' glowing parts. Removing `MeshInstance` rather than shrinking
// the glow also skips its draw cost, so frame rates can be compared.
function toggleGlow(world: World): void {
  const { keys } = world.resource(Devices)
  if (!anyKey(keys.pressed, KEYS.glowDebug) || anyKey(keys.held, KEYS.ctrl)) return

  const models = world.resource(SoldierModels)
  const unitType = world.storage(Unit).type
  const soldiers = world.storage(Soldier)
  const glows = world.storage(SoldierGlow)

  for (const eid of world.query(GLOWING)) {
    const glow = models[unitType.get(soldiers.unit.get(eid))].glow
    if (!glow) continue
    const target = glows.entity.get(eid)
    if (world.has(target, MeshInstance)) world.remove(target, MeshInstance)
    else world.add(target, MeshInstance, { mesh: glow.frames.idle })
  }
}

export const GlowDebugSystem: System = {
  name: 'soldierGlowDebug',
  group: 'simulation',
  update: toggleGlow,
}
