import { Transform } from '@dylanebert/shallot'
import type { Resource, System, World } from '@dylanebert/shallot'
import { startingSoldiers } from '../battleSetup'
import { FORMATION_SPACING, SOLDIER_RADIUS, UNIT_REFORM_DISTANCE } from '../config'
import type { Body } from '../config'
import { isBlocked, pushOutOfObstacles } from '../terrain/collision'
import type { ObstacleField } from '../terrain/collision'
import { Obstacles } from '../terrain/obstacles'
import type { Point } from './formation'
import { bodyReach, nearestAlong } from './bodyLine'
import { cellBucket, createCellGrid, fillCellGrid } from './cellGrid'
import type { CellGrid } from './cellGrid'
import { MoveTarget, Soldier, Unit } from './components'
import { bodyOf, headingOf, MoveSystem, UnitScratch } from './movement'

// Half the formation spacing lets a soldier fit exactly between two neighbours of another unit. As a share of the
// distance bodies otherwise keep, so that it holds for machines as well.
const PASS_SEPARATION = FORMATION_SPACING / 2 / (SOLDIER_RADIUS * 2)

// As wide as the distance between two soldiers on foot, so they only search the 3×3 cells around them. A bigger body
// searches further, for everyone smaller than itself.
const CELL_SIZE = SOLDIER_RADIUS * 2

// Each pass undoes a little of the last one's work; repeating settles crowds pressed against obstacles instead of jittering.
const SOLVER_PASSES = 3
const position: Point = { x: 0, z: 0 }

const SOLDIERS = [Soldier]

interface Grid {
  cells: CellGrid

  eids: Uint32Array
  units: Uint32Array
  factions: Uint32Array
  /** March heading of the soldier's unit, or a straggler's own; NaN for soldiers standing in formation. */
  headings: Float32Array
  /** 1 for soldiers walking back to their place in a halted unit. */
  stragglers: Uint8Array
  radii: Float32Array
  bodies: Body[]
  /** Where long bodies point; 0 for round ones. */
  turned: Float32Array

  xs: Float32Array
  zs: Float32Array
}

const SeparationGrid: Resource<Grid> = {
  create(world) {
    const capacity = startingSoldiers(world)

    return {
      cells: createCellGrid(CELL_SIZE, capacity),

      eids: new Uint32Array(capacity),
      units: new Uint32Array(capacity),
      factions: new Uint32Array(capacity),
      headings: new Float32Array(capacity),
      stragglers: new Uint8Array(capacity),
      radii: new Float32Array(capacity),
      bodies: [],
      turned: new Float32Array(capacity),

      xs: new Float32Array(capacity),
      zs: new Float32Array(capacity),
    }
  },
}

/** Picks who keeps their path when soldiers of different units overlap, or -1 if neither unit is marching. */
function rightOfWay({ units, headings, radii }: Grid, i: number, j: number): number {
  if (radii[i] !== radii[j]) return radii[i] > radii[j] ? i : j

  const iMarching = !Number.isNaN(headings[i])
  const jMarching = !Number.isNaN(headings[j])
  if (iMarching && jMarching) return units[i] < units[j] ? i : j
  if (iMarching) return i
  if (jMarching) return j
  return -1
}

/**
 * Sideways rather than along the contact normal, so head-on contacts part the formation instead of shoving it ahead.
 * `(dx, dz)` leads from the leader to the yielder. Returns false, moving nobody, when the step would land in an obstacle.
 */
function stepAside(
  { headings, xs, zs }: Grid,
  obstacles: ObstacleField,
  leader: number,
  yielder: number,
  dx: number,
  dz: number,
  apart: number,
): boolean {
  // Around a standing machine, soldiers step aside from their own path.
  const heading = Number.isNaN(headings[leader]) ? headings[yielder] : headings[leader]
  if (Number.isNaN(heading)) return false

  const forwardX = Math.sin(heading)
  const forwardZ = Math.cos(heading)
  const along = dx * forwardX + dz * forwardZ
  const lateral = dz * forwardX - dx * forwardZ
  const clear = Math.sqrt(apart * apart - along * along)
  const push = (lateral < 0 ? -clear : clear) - lateral

  const x = xs[yielder] - forwardZ * push
  const z = zs[yielder] + forwardX * push
  if (isBlocked(obstacles, x, z, SOLDIER_RADIUS)) return false

  xs[yielder] = x
  zs[yielder] = z
  return true
}

// Friendly units pass through each other, and a halted unit lets its stragglers through to their places, also past each
// other; otherwise soldiers of the same unit, and enemies, keep full body distance.
function separatePair(grid: Grid, obstacles: ObstacleField, i: number, j: number): void {
  const { units, factions, stragglers, radii, bodies: shapes, turned, xs, zs } = grid
  let dx = xs[j] - xs[i]
  let dz = zs[j] - zs[i]

  // Long bodies touch at the points of their middle lines nearest to each other.
  if (shapes[i].halfLength !== undefined) {
    const along = nearestAlong(shapes[i], turned[i], dx, dz)
    dx -= Math.sin(turned[i]) * along
    dz -= Math.cos(turned[i]) * along
  }
  if (shapes[j].halfLength !== undefined) {
    const along = nearestAlong(shapes[j], turned[j], -dx, -dz)
    dx += Math.sin(turned[j]) * along
    dz += Math.cos(turned[j]) * along
  }

  const passing = factions[i] === factions[j] && (units[i] !== units[j] || stragglers[i] + stragglers[j] > 0)
  const bodies = radii[i] + radii[j]
  const minDistance = passing && radii[i] === radii[j] ? PASS_SEPARATION * bodies : bodies
  const distance = Math.hypot(dx, dz)
  if (distance >= minDistance) return

  if (passing) {
    const leader = rightOfWay(grid, i, j)
    const away = leader === i ? 1 : -1
    if (leader !== -1 && stepAside(grid, obstacles, leader, leader === i ? j : i, dx * away, dz * away, minDistance))
      return
  }

  const push = minDistance - distance
  const nx = distance > 1e-6 ? dx / distance : 1
  const nz = distance > 1e-6 ? dz / distance : 0

  // Nobody on foot shoves a machine: the smaller body gives all the way.
  const share = radii[i] === radii[j] ? 0.5 : radii[i] > radii[j] ? 0 : 1
  xs[i] -= nx * push * share
  zs[i] -= nz * push * share
  xs[j] += nx * push * (1 - share)
  zs[j] += nz * push * (1 - share)
}

/** Whether a soldier still has a way to walk to its place. */
function isStraggling(world: World, eid: number, x: number, z: number): boolean {
  if (!world.has(eid, MoveTarget)) return false
  const targets = world.storage(MoveTarget)
  return Math.hypot(targets.x.get(eid) - x, targets.z.get(eid) - z) > UNIT_REFORM_DISTANCE
}

function separateSoldiers(world: World): void {
  const grid = world.resource(SeparationGrid)
  const obstacles = world.resource(Obstacles)

  const { cells, eids, units, factions, headings, stragglers, radii, bodies, turned, xs, zs } = grid
  const { bucketHead, nextInBucket, columns, rows } = cells
  const { marching } = world.resource(UnitScratch)

  const soldiers = world.storage(Soldier)
  const { faction } = world.storage(Unit)
  const { translation, rotation } = world.storage(Transform)

  let count = 0
  for (const eid of world.query(SOLDIERS)) {
    const unit = soldiers.unit.get(eid)
    eids[count] = eid
    units[count] = unit
    factions[count] = faction.get(unit)
    const body = bodyOf(world, unit)
    bodies[count] = body
    radii[count] = body.radius
    turned[count] = body.halfLength === undefined ? 0 : headingOf(rotation, eid)
    xs[count] = translation.x.get(eid)
    zs[count] = translation.z.get(eid)

    const march = marching.get(unit)
    const straggling = march === undefined && isStraggling(world, eid, xs[count], zs[count])
    stragglers[count] = straggling ? 1 : 0
    headings[count] = march ?? (straggling ? headingOf(rotation, eid) : NaN)
    count++
  }

  for (let pass = 0; pass < SOLVER_PASSES; pass++) {
    fillCellGrid(cells, xs, zs, count)

    for (let i = 0; i < count; i++) {
      const reach = Math.ceil((bodyReach(bodies[i]) * 2) / CELL_SIZE)
      for (let r = rows[i] - reach; r <= rows[i] + reach; r++) {
        for (let c = columns[i] - reach; c <= columns[i] + reach; c++) {
          for (let j = bucketHead[cellBucket(cells, c, r)]; j !== -1; j = nextInBucket[j]) {
            // Several cells can share a bucket. Checking the cell, and that this is the bigger body, visits each pair once.
            if (columns[j] !== c || rows[j] !== r) continue
            if (radii[j] < radii[i] || (radii[j] === radii[i] && j > i)) separatePair(grid, obstacles, i, j)
          }
        }
      }
    }

    // Obstacles come last in every pass, so no soldier ends the tick inside one.
    for (let i = 0; i < count; i++) {
      position.x = xs[i]
      position.z = zs[i]

      pushOutOfObstacles(obstacles, position, SOLDIER_RADIUS)
      xs[i] = position.x
      zs[i] = position.z
    }
  }

  for (let i = 0; i < count; i++) {
    const eid = eids[i]
    if (xs[i] !== translation.x.get(eid)) translation.x.set(eid, xs[i])
    if (zs[i] !== translation.z.get(eid)) translation.z.set(eid, zs[i])
  }
}

export const SeparationSystem: System = {
  name: 'separation',
  group: 'fixed',
  after: [MoveSystem],
  update: separateSoldiers,
}
