import { Transform } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import { BattleSetup } from '../battleSetup'
import { ATTACK_JITTER, DEPLOY_LINE_UNITS, RUN_CYCLE_JITTER, UNIT_GAP, UNIT_TYPES } from '../config'
import type { FactionId, UnitTypeId } from '../config'
import { BattleRandom } from '../random'
import { Terrain, terrainHeight } from '../terrain/heightmap'
import { Combatant, Soldier, SoldierAnimation, Unit } from './components'
import { deployment } from './deployment'
import { depthBeyondSoldier, gridLayout, slotToWorld, widthBeyondSoldier } from './formation'
import type { Point, SlotOffset } from './formation'
import { setHeading } from './movement'

function spawnSoldier(
  world: World,
  unit: number,
  type: UnitTypeId,
  position: Point,
  facing: number,
  slot: SlotOffset,
): void {
  const { x, z } = position
  const stats = UNIT_TYPES[type]
  const roll = world.resource(BattleRandom)

  const soldier = world.create()
  world.add(soldier, Soldier, { unit, slotX: slot.x, slotZ: slot.z })
  world.add(soldier, Transform, { translation: [x, terrainHeight(world.resource(Terrain), x, z), z] })
  setHeading(world.storage(Transform).rotation, soldier, facing)

  const cycleLength = stats.body.cycleLength * (1 + (roll() * 2 - 1) * RUN_CYCLE_JITTER)
  world.add(soldier, SoldierAnimation, { phase: roll(), cycleLength, lastX: x, lastZ: z, lastHeading: facing })

  const interval = (stats.ranged ?? stats.melee).interval
  world.add(soldier, Combatant, { health: stats.health, cooldown: roll() * interval * (1 + ATTACK_JITTER) })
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

/**
 * Creates a faction's units and soldiers in lines around its deployment origin, spaced for the largest unit. They have
 * everything the simulation needs but no meshes, so a battle also runs without a GPU.
 */
export function spawnArmy(world: World, faction: FactionId): void {
  const army = world.resource(BattleSetup).armies[faction]
  const { origin, facing } = deployment(faction)

  const layouts = army.map((type) => {
    const { size, startFiles, body } = UNIT_TYPES[type]
    return gridLayout(size, startFiles, body.spacing)
  })
  const widths = layouts.map(({ rows }, i) => widthBeyondSoldier(rows[0].length, UNIT_TYPES[army[i]].body.spacing))
  const depths = layouts.map(({ rows }, i) => depthBeyondSoldier(rows.length, UNIT_TYPES[army[i]].body.spacing))
  const pitchX = Math.max(...widths) + UNIT_GAP
  const pitchZ = Math.max(...depths) + UNIT_GAP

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
        spawnSoldier(world, unit, type, slotToWorld(center, facing, slot, position), facing, slot)
      }
    }
  })
}
