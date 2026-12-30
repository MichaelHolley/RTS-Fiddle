import { Transform } from '@dylanebert/shallot'
import type { Resource, System, World } from '@dylanebert/shallot'
import { FactionId, MAP_SIZE, SIGHT, UNIT_TYPES } from '../config'
import type { UnitTypeId } from '../config'
import { Terrain, terrainHeight } from '../terrain/heightmap'
import type { Heightmap } from '../terrain/heightmap'
import { Soldier, Unit } from '../units/components'
import { bodyOf } from '../units/movement'

const UNITS = [Unit]
const SOLDIERS = [Soldier]

const HALF_MAP = MAP_SIZE / 2
/** Cells per side of the map. */
export const SIGHT_CELLS = Math.round(MAP_SIZE / SIGHT.cellSize)

/** Metres along a line of sight between looks at the ground, and between lines at their far end; below a cell, so none is skipped. */
const STEP = SIGHT.cellSize * 0.7
/** Refreshes a unit stays spotted for. */
const LINGER = Math.ceil(SIGHT.linger / SIGHT.interval)

interface SightState {
  /** Indexed by `FactionId`: 1 for each cell of the map that side sees, 0 for the rest, in rows along x. */
  seen: Uint8Array[]
  /** Units in their enemies' sight, with the refreshes until they are lost again. */
  spotted: Map<number, number>
  /** Units their enemies have spotted at least once. */
  found: Set<number>
  /** The side that looks next, and the seconds until then. */
  next: number
  wait: number
}

export const Sight: Resource<SightState> = {
  create: () => ({
    seen: Object.values(FactionId).map(() => new Uint8Array(SIGHT_CELLS * SIGHT_CELLS)),
    spotted: new Map(),
    found: new Set(),
    next: 0,
    wait: 0,
  }),
}

/** Whether `faction` knows where the unit is: its own always, an enemy only while spotted. */
export function canSee(world: World, faction: FactionId, unit: number): boolean {
  return world.storage(Unit).faction.get(unit) === faction || world.resource(Sight).spotted.has(unit)
}

/** Shows the unit to its enemies for a moment, wherever it stands. */
export function giveAway(world: World, unit: number): void {
  const { spotted, found } = world.resource(Sight)
  spotted.set(unit, LINGER)
  found.add(unit)
}

/** The cell a position lies in, or -1 off the map. */
function cellAt(x: number, z: number): number {
  const column = Math.floor((x + HALF_MAP) / SIGHT.cellSize)
  const row = Math.floor((z + HALF_MAP) / SIGHT.cellSize)
  if (column < 0 || row < 0 || column >= SIGHT_CELLS || row >= SIGHT_CELLS) return -1
  return row * SIGHT_CELLS + column
}

/**
 * Marks everything in view from one spot. Along each line outward, the steepest ground so far is the horizon: what
 * stands behind it shows only if it reaches above it.
 */
function lookAround(map: Heightmap, seen: Uint8Array, x: number, eye: number, z: number, range: number): void {
  const lines = Math.ceil((Math.PI * 2 * range) / STEP)

  for (let line = 0; line < lines; line++) {
    const angle = (line / lines) * Math.PI * 2
    const dx = Math.sin(angle)
    const dz = Math.cos(angle)

    let horizon = -Infinity
    for (let distance = 0; distance <= range; distance += STEP) {
      const [px, pz] = [x + dx * distance, z + dz * distance]
      const cell = cellAt(px, pz)
      if (cell === -1) break

      const ground = terrainHeight(map, px, pz) - eye
      if (distance <= SIGHT.near || (ground + SIGHT.targetHeight) / distance >= horizon) seen[cell] = 1
      if (distance > 0) horizon = Math.max(horizon, ground / distance)
    }
  }
}

/** Looks around from one soldier of each unit type per `lookoutSpacing` square, as those around them see the same. */
function refreshSeen(world: World, side: number, seen: Uint8Array): void {
  const map = world.resource(Terrain)
  const { type, faction } = world.storage(Unit)
  const owner = world.storage(Soldier).unit
  const { translation } = world.storage(Transform)

  seen.fill(0)

  const posted = new Set<string>()
  for (const eid of world.query(SOLDIERS)) {
    const unit = owner.get(eid)
    if (faction.get(unit) !== side) continue

    const x = translation.x.get(eid)
    const z = translation.z.get(eid)
    const [column, row] = [Math.floor(x / SIGHT.lookoutSpacing), Math.floor(z / SIGHT.lookoutSpacing)]

    const post = `${type.get(unit)}:${column}:${row}`
    if (posted.has(post)) continue
    posted.add(post)

    const eye = translation.y.get(eid) + bodyOf(world, unit).centerHeight * 2
    lookAround(map, seen, x, eye, z, UNIT_TYPES[type.get(unit) as UnitTypeId].sight)
  }
}

/** Looks for the units of `side`'s enemies on the ground it sees. */
function refreshSpotted(world: World, side: number, { seen, spotted, found }: SightState): void {
  const { faction } = world.storage(Unit)
  const owner = world.storage(Soldier).unit
  const { translation } = world.storage(Transform)

  // Entity ids are reused, so a new unit must not inherit what was known of a dead one.
  const alive = new Set(world.query(UNITS))
  for (const unit of spotted.keys()) if (!alive.has(unit)) spotted.delete(unit)
  for (const unit of found) if (!alive.has(unit)) found.delete(unit)

  for (const [unit, left] of spotted) {
    if (faction.get(unit) === side) continue
    if (left > 1) spotted.set(unit, left - 1)
    else spotted.delete(unit)
  }

  for (const eid of world.query(SOLDIERS)) {
    const unit = owner.get(eid)
    if (faction.get(unit) === side || spotted.get(unit) === LINGER) continue

    const cell = cellAt(translation.x.get(eid), translation.z.get(eid))
    if (cell !== -1 && seen[side][cell] === 1) giveAway(world, unit)
  }
}

function refreshSide(world: World, side: number): void {
  const state = world.resource(Sight)
  refreshSeen(world, side, state.seen[side])
  refreshSpotted(world, side, state)
}

/** Works out at once what every side sees. */
export function refreshSight(world: World): void {
  for (const side of Object.values(FactionId)) refreshSide(world, side)
}

/** Each side looks a few times a second, as soldiers cover little ground in between, and in turn to spread the work. */
export const SightSystem: System = {
  name: 'sight',
  group: 'fixed',
  update(world) {
    const state = world.resource(Sight)
    state.wait -= world.time.deltaTime
    if (state.wait > 0) return

    state.wait += SIGHT.interval / state.seen.length
    refreshSide(world, state.next)
    state.next = (state.next + 1) % state.seen.length
  },
}
