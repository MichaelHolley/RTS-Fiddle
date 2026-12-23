import { MeshInstance, MeshMaterial } from '@dylanebert/shallot'
import type { Plugin, World } from '@dylanebert/shallot'
import { Outline, OutlinePlugin } from '@dylanebert/shallot/extras'
import { FactionId, SOLDIER_OUTLINE } from '../config'
import { CelMaterialPlugin } from '../scene/celMaterial'
import { WorldPlugin } from '../scene/world'
import { AnimationSystem } from './animation'
import {
  AttackOrder,
  Combatant,
  MarchSpeed,
  MoveTarget,
  Selected,
  Soldier,
  SoldierAnimation,
  SoldierGlow,
  Unit,
} from './components'
import { GlowSystem, spawnGlow } from './glow'
import { LodDebugSystem } from './lodDebug'
import { loadSoldierModels, SoldierModels } from './model'
import { MoveSystem, UnitSystem } from './movement'
import { SeparationSystem } from './separation'
import { spawnArmy } from './spawn'
import { TerrainContactSystem } from './terrainContact'

const SOLDIERS = [Soldier]

/** Gives every spawned soldier its mesh, faction paint, outline and glow. */
function dressSoldiers(world: World): void {
  const models = world.resource(SoldierModels)
  const units = world.storage(Unit)
  const soldiers = world.storage(Soldier)

  // Copied first: adding components and glow entities would change the query while it is walked.
  for (const soldier of Array.from(world.query(SOLDIERS))) {
    const unit = soldiers.unit.get(soldier)
    const faction = units.faction.get(unit)
    const model = models[units.type.get(unit)]

    world.add(soldier, MeshInstance, { mesh: model.detail.idle })
    world.add(soldier, MeshMaterial, model.materials[faction])

    // Occlusion-aware, so the band doesn't draw through trees and hills.
    world.add(soldier, Outline, { ...SOLDIER_OUTLINE, occlude: 1 })

    if (model.glow) world.add(soldier, SoldierGlow, { entity: spawnGlow(world, soldier, model.glow, faction) })
  }
}

export const UnitsPlugin: Plugin = {
  name: 'RtsUnits',
  dependencies: [WorldPlugin, CelMaterialPlugin, OutlinePlugin],
  recovery: 'stateless',
  components: [Unit, Selected, AttackOrder, MarchSpeed, Soldier, MoveTarget, SoldierAnimation, SoldierGlow, Combatant],
  systems: [
    UnitSystem,
    MoveSystem,
    SeparationSystem,
    TerrainContactSystem,
    AnimationSystem,
    GlowSystem,
    LodDebugSystem,
  ],
  async initialize(world) {
    await loadSoldierModels(world)
    for (const faction of Object.values(FactionId)) spawnArmy(world, faction)
    dressSoldiers(world)
  },
}
