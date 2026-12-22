import { MeshInstance, MeshMaterial, Transform } from '@dylanebert/shallot'
import type { Plugin, World } from '@dylanebert/shallot'
import { Outline, OutlinePlugin } from '@dylanebert/shallot/extras'
import { BattleSetup } from '../battleSetup'
import {
  ATTACK_JITTER,
  DEPLOY_LINE_UNITS,
  FactionId,
  FORMATION_SPACING,
  RUN_CYCLE_JITTER,
  RUN_CYCLE_LENGTH,
  SOLDIER_OUTLINE,
  UNIT_GAP,
  UNIT_TYPES,
} from '../config'
import type { UnitTypeId } from '../config'
import { BattleRandom } from '../random'
import { CelMaterialPlugin } from '../scene/celMaterial'
import { WorldPlugin } from '../scene/world'
import { Terrain, terrainHeight } from '../terrain/heightmap'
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
import { deployment } from './deployment'
import { gridLayout, slotToWorld } from './formation'
import type { Point, SlotOffset } from './formation'
import { GlowSystem, spawnGlow } from './glow'
import { LodDebugSystem } from './lodDebug'
import { loadSoldierModels, SoldierModels } from './model'
import { MoveSystem, setHeading, UnitSystem } from './movement'
import { SeparationSystem } from './separation'
import { TerrainContactSystem } from './terrainContact'

function spawnSoldier(
  world: World,
  unit: number,
  type: UnitTypeId,
  faction: FactionId,
  position: Point,
  facing: number,
  slot: SlotOffset,
): void {
  const { x, z } = position
  const model = world.resource(SoldierModels)[type]
  const stats = UNIT_TYPES[type]
  const roll = world.resource(BattleRandom)
  const soldier = world.create()
  world.add(soldier, Soldier, { unit, slotX: slot.x, slotZ: slot.z })
  world.add(soldier, Transform, { translation: [x, terrainHeight(world.resource(Terrain), x, z), z] })
  setHeading(world.storage(Transform).rotation, soldier, facing)
  const cycleLength = RUN_CYCLE_LENGTH * (1 + (roll() * 2 - 1) * RUN_CYCLE_JITTER)
  world.add(soldier, SoldierAnimation, { phase: roll(), cycleLength, lastX: x, lastZ: z, frame: -1 })
  world.add(soldier, MeshInstance, { mesh: model.detail.idle })
  world.add(soldier, MeshMaterial, model.materials[faction])
  // Occlusion-aware, so the band doesn't draw through trees and hills.
  world.add(soldier, Outline, { ...SOLDIER_OUTLINE, occlude: 1 })
  const interval = (stats.ranged ?? stats.melee).interval
  world.add(soldier, Combatant, { health: stats.health, cooldown: roll() * interval * (1 + ATTACK_JITTER) })
  if (model.glow) world.add(soldier, SoldierGlow, { entity: spawnGlow(world, soldier, model.glow) })
}

/** Army indices per deployment line, front first: each run of melee or ranged units split into even lines. */
function deployLines(army: readonly UnitTypeId[]): number[][] {
  const runs: number[][] = []
  const ranged = (i: number): boolean => UNIT_TYPES[army[i]].ranged !== undefined
  army.forEach((_, i) => {
    const run = runs.at(-1)
    if (run && ranged(run[0]) === ranged(i)) run.push(i)
    else runs.push([i])
  })
  return runs.flatMap((run) => {
    const perLine = Math.ceil(run.length / Math.ceil(run.length / DEPLOY_LINE_UNITS))
    return Array.from({ length: Math.ceil(run.length / perLine) }, (_, line) =>
      run.slice(line * perLine, (line + 1) * perLine),
    )
  })
}

// An army deploys in lines of units around its deployment origin, spaced for the largest unit.
function spawnArmy(world: World, faction: FactionId): void {
  const army = world.resource(BattleSetup).armies[faction]
  const { origin, facing } = deployment(faction)
  const layouts = army.map((type) => gridLayout(UNIT_TYPES[type].size, UNIT_TYPES[type].startFiles))
  const maxFiles = Math.max(...layouts.map((layout) => layout.rows[0].length))
  const maxRanks = Math.max(...layouts.map((layout) => layout.rows.length))
  const pitchX = (maxFiles - 1) * FORMATION_SPACING + UNIT_GAP
  const pitchZ = (maxRanks - 1) * FORMATION_SPACING + UNIT_GAP
  const lines = deployLines(army)
  const placement = new Map<number, Point>()
  lines.forEach((members, line) => {
    members.forEach((i, k) => {
      placement.set(i, { x: (k - (members.length - 1) / 2) * pitchX, z: ((lines.length - 1) / 2 - line) * pitchZ })
    })
  })
  const position: Point = { x: 0, z: 0 }

  layouts.forEach((layout, i) => {
    const offset = placement.get(i)!
    const center = slotToWorld(origin, facing, offset, { x: 0, z: 0 })
    const unit = world.create()
    const at: [number, number, number] = [center.x, 0, center.z]
    const files = layout.rows[0].length
    const ranks = layout.rows.length
    const type = army[i]
    world.add(unit, Unit, { type, faction, center: at, destination: at, facing, files, ranks })
    for (const row of layout.rows) {
      for (const slot of row) {
        spawnSoldier(world, unit, type, faction, slotToWorld(center, facing, slot, position), facing, slot)
      }
    }
  })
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
  },
}
