import { Transform } from '@dylanebert/shallot'
import type { Resource, System, World } from '@dylanebert/shallot'
import { startingSoldiers } from '../battleSetup'
import { ATTACK_JITTER, FactionId, MELEE_REACH, MELEE_SEEK_RADIUS, SOLDIER_RADIUS, UNIT_TYPES } from '../config'
import type { UnitTypeId } from '../config'
import { BattleRandom } from '../random'
import { cellBucket, createCellGrid, fillCellGrid } from '../units/cellGrid'
import type { CellGrid } from '../units/cellGrid'
import { Combatant, MoveTarget, Soldier, Unit } from '../units/components'
import { slotToWorld } from '../units/formation'
import type { Point } from '../units/formation'
import { formationOf } from '../units/heldFormation'
import { bodyOf, headingOf, MoveSystem, UnitScratch, UnitSystem } from '../units/movement'
import { pastShields } from './shields'

const SOLDIERS = [Soldier, Combatant]

/** Where a long body can touch enemies, as shares of its `halfLength`; a round one only does around its center. */
const LONG_BODY = [0, 1, -1]
const ROUND_BODY = [0]

/** One faction's soldiers, bucketed so a soldier's enemy search walks only enemy soldiers. Long bodies are in it several times. */
interface FactionGrid {
  cells: CellGrid
  eids: Uint32Array
  xs: Float32Array
  zs: Float32Array
  /** Metres each body is wider than a soldier on foot, which brings it closer to its enemies. */
  bulk: Float32Array
  count: number
}

interface MeleeState {
  /** Soldiers within blow reach of an enemy this tick; they fight instead of firing, except for walkers. */
  fighting: Set<number>
  /** Units with a soldier fighting this tick. */
  engaged: Set<number>
  wasEngaged: Set<number>
  /** Halted units with a soldier leaving its slot to close with an enemy this tick. */
  closing: Set<number>

  /** Indexed by `FactionId`. */
  grids: FactionGrid[]

  slot: Point
  offset: Point
  center: Point
}

export const Melee: Resource<MeleeState> = {
  create(world) {
    const capacity = startingSoldiers(world) * LONG_BODY.length

    return {
      fighting: new Set(),
      engaged: new Set(),
      wasEngaged: new Set(),
      closing: new Set(),

      grids: Object.values(FactionId).map(() => ({
        // Cells as wide as the seek radius, so the 3×3 neighbouring cells hold every enemy worth closing with.
        cells: createCellGrid(MELEE_SEEK_RADIUS, capacity),
        eids: new Uint32Array(capacity),
        xs: new Float32Array(capacity),
        zs: new Float32Array(capacity),
        bulk: new Float32Array(capacity),
        count: 0,
      })),

      slot: { x: 0, z: 0 },
      offset: { x: 0, z: 0 },
      center: { x: 0, z: 0 },
    }
  },
}

/** Seconds until a soldier's next blow or shot. */
export function cooldownAfter(world: World, interval: number): number {
  return interval * (1 + (world.resource(BattleRandom)() * 2 - 1) * ATTACK_JITTER)
}

function setMoveTarget(world: World, eid: number, x: number, z: number, heading: number): void {
  if (!world.has(eid, MoveTarget)) {
    world.add(eid, MoveTarget, { x, z, heading })
    return
  }

  const targets = world.storage(MoveTarget)
  targets.x.set(eid, x)
  targets.z.set(eid, z)
  targets.heading.set(eid, heading)
}

function slotOf(world: World, state: MeleeState, eid: number, unit: number): Point {
  const units = world.storage(Unit)
  const soldiers = world.storage(Soldier)

  state.center.x = units.center.x.get(unit)
  state.center.z = units.center.z.get(unit)
  state.offset.x = soldiers.slotX.get(eid)
  state.offset.z = soldiers.slotZ.get(eid)

  return slotToWorld(state.center, units.facing.get(unit), state.offset, state.slot)
}

function collect(world: World, grids: FactionGrid[]): void {
  const { faction } = world.storage(Unit)
  const soldiers = world.storage(Soldier)
  const { cooldown, stomp } = world.storage(Combatant)
  const { translation, rotation } = world.storage(Transform)
  const dt = world.time.deltaTime

  for (const grid of grids) grid.count = 0

  for (const eid of world.query(SOLDIERS)) {
    const grid = grids[faction.get(soldiers.unit.get(eid))]
    const { radius, halfLength = 0 } = bodyOf(world, soldiers.unit.get(eid))
    const heading = halfLength === 0 ? 0 : headingOf(rotation, eid)

    for (const part of halfLength === 0 ? ROUND_BODY : LONG_BODY) {
      const i = grid.count++
      grid.eids[i] = eid
      grid.xs[i] = translation.x.get(eid) + Math.sin(heading) * halfLength * part
      grid.zs[i] = translation.z.get(eid) + Math.cos(heading) * halfLength * part
      grid.bulk[i] = radius - SOLDIER_RADIUS
    }

    const left = cooldown.get(eid)
    if (left > 0) cooldown.set(eid, Math.max(left - dt, 0))
    const stompLeft = stomp.get(eid)
    if (stompLeft > 0) stomp.set(eid, Math.max(stompLeft - dt, 0))
  }

  for (const grid of grids) fillCellGrid(grid.cells, grid.xs, grid.zs, grid.count)
}

/**
 * Soldiers within `MELEE_REACH` of an enemy trade blows, whether their unit is marching or not. Soldiers of a halted
 * melee unit leave their slot to close with enemies within `MELEE_SEEK_RADIUS` of it, so two blocks that meet dissolve
 * into a brawl as in Total War; the leash to the slot stops them chasing a fleeing enemy across the map.
 * Soldiers in formation keep their slots and only fight who comes within reach.
 * A marching unit halts the moment it first makes contact; ordered away afterwards, it disengages.
 */
function engage(world: World): void {
  const state = world.resource(Melee)
  const { grids, fighting } = state
  const { marching } = world.resource(UnitScratch)
  const units = world.storage(Unit)
  const soldiers = world.storage(Soldier)
  const combatants = world.storage(Combatant)

  const previous = state.wasEngaged
  state.wasEngaged = state.engaged
  state.engaged = previous
  state.engaged.clear()
  state.closing.clear()
  fighting.clear()

  collect(world, grids)

  for (const own of grids) {
    for (let i = 0; i < own.count; i++) {
      const eid = own.eids[i]
      const x = own.xs[i]
      const z = own.zs[i]
      const column = own.cells.columns[i]
      const row = own.cells.rows[i]
      const unit = soldiers.unit.get(eid)
      const type = UNIT_TYPES[units.type.get(unit) as UnitTypeId]
      const halted = !marching.has(unit)
      const formation = formationOf(world, unit)
      const seeks = halted && !type.ranged && !formation
      // Metres to the middle of a soldier on foot whose body touches this one's.
      const bodies = type.body.radius + SOLDIER_RADIUS

      let slot: Point | undefined
      let foe: FactionGrid | undefined
      let foeIndex = -1
      let foeDistance = Infinity
      let quarry: FactionGrid | undefined
      let quarryIndex = -1
      let quarryDistance = Infinity

      for (const enemy of grids) {
        if (enemy === own) continue
        const { bucketHead, nextInBucket, columns, rows } = enemy.cells

        for (let r = row - 1; r <= row + 1; r++) {
          for (let c = column - 1; c <= column + 1; c++) {
            for (let j = bucketHead[cellBucket(enemy.cells, c, r)]; j !== -1; j = nextInBucket[j]) {
              if (columns[j] !== c || rows[j] !== r) continue
              const distance = Math.hypot(enemy.xs[j] - x, enemy.zs[j] - z) - enemy.bulk[j]
              if (distance < foeDistance) {
                foe = enemy
                foeIndex = j
                foeDistance = distance
              }

              if (!seeks || distance >= quarryDistance) continue
              slot ??= slotOf(world, state, eid, unit)
              if (Math.hypot(enemy.xs[j] - slot.x, enemy.zs[j] - slot.z) - enemy.bulk[j] > MELEE_SEEK_RADIUS) continue

              quarry = enemy
              quarryIndex = j
              quarryDistance = distance
            }
          }
        }
      }

      if (foe && foeDistance <= bodies + MELEE_REACH) {
        fighting.add(eid)
        state.engaged.add(unit)

        const { walker } = type.body
        const cooldown = walker ? combatants.stomp : combatants.cooldown
        if (cooldown.get(eid) <= 0) {
          const target = foe.eids[foeIndex]
          const damage = type.melee.damage * (formation?.strike ?? 1)
          const dealt = pastShields(world, target, x, z, 'melee', damage)
          combatants.health.set(target, combatants.health.get(target) - dealt)
          cooldown.set(eid, cooldownAfter(world, type.melee.interval))
        }

        // A walker keeps facing what it fires at.
        if (halted && !walker) setMoveTarget(world, eid, x, z, Math.atan2(foe.xs[foeIndex] - x, foe.zs[foeIndex] - z))
        continue
      }

      if (!quarry) continue
      state.closing.add(unit)

      const qx = quarry.xs[quarryIndex]
      const qz = quarry.zs[quarryIndex]
      const dx = qx - x
      const dz = qz - z
      const bulk = quarry.bulk[quarryIndex]
      const stop = (bodies + bulk) / (quarryDistance + bulk)
      setMoveTarget(world, eid, qx - dx * stop, qz - dz * stop, Math.atan2(dx, dz))
    }
  }

  for (const unit of state.engaged) {
    if (state.wasEngaged.has(unit) || !marching.has(unit)) continue
    units.destination.x.set(unit, units.center.x.get(unit))
    units.destination.z.set(unit, units.center.z.get(unit))
    marching.delete(unit)
  }
}

export const EngagementSystem: System = {
  name: 'engagement',
  group: 'fixed',
  after: [UnitSystem],
  before: [MoveSystem],
  update: engage,
}
