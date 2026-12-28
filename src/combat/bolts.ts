import type { EntityRef, Resource, System, World } from '@dylanebert/shallot'
import { drawLine } from '@dylanebert/shallot/extras'
import { worldToViewport } from '@dylanebert/shallot/rendering'
import { FACTIONS } from '../config'
import type { BlastStats, BoltType, FactionId } from '../config'
import { RtsView } from '../scene/world'
import { Combatant } from '../units/components'
import { MoveSystem } from '../units/movement'
import { hurtAround, showBlast } from './blast'
import { EngagementSystem } from './engagement'
import { pastShields } from './shields'

export type Vec3 = [number, number, number]

/** What a soldier fires. */
export interface Shot {
  type: BoltType
  from: Vec3
  to: Vec3
  /** The soldier it hits on arrival, or 0 for a miss. */
  target: EntityRef | 0
  damage: number
  blast?: BlastStats
  /** The side that fired it. */
  faction: FactionId
}

/** A shot flying a straight line. */
interface Bolt extends Shot {
  direction: Vec3
  distance: number
  travelled: number
}

const Bolts: Resource<Bolt[]> = { create: () => [] }

/** Thick bolts have a white-hot core this much of their width. */
const CORE_WIDTH = 0.4
const CORE_COLOR = 0xffffff

const LINE = { width: 0 }
const CORE = { width: 0, depthBias: 0 }

const head: Vec3 = [0, 0, 0]
const tail: Vec3 = [0, 0, 0]
const edge: Vec3 = [0, 0, 0]

export function launchBolt(world: World, shot: Shot): void {
  const { from, to } = shot
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const dz = to[2] - from[2]
  const distance = Math.hypot(dx, dy, dz)
  if (distance === 0) return

  const direction: Vec3 = [dx / distance, dy / distance, dz / distance]
  world.resource(Bolts).push({ ...shot, from: [...from], to: [...to], direction, distance, travelled: 0 })
}

function burst(world: World, { to: [x, y, z], faction }: Bolt, { radius, damage }: BlastStats): void {
  hurtAround(world, x, z, radius, damage, faction)
  showBlast(world, { x, y, z, radius, faction, flash: false })
}

// Damage lands when the bolt arrives, so a soldier dies as the bolt reaches it; a target already dead takes nothing.
function advanceBolts(world: World): void {
  const bolts = world.resource(Bolts)
  const { deltaTime } = world.time
  const { health } = world.storage(Combatant)

  for (let i = bolts.length - 1; i >= 0; i--) {
    const bolt = bolts[i]
    bolt.travelled += bolt.type.speed * deltaTime
    if (bolt.travelled < bolt.distance) continue

    const target = bolt.target === 0 ? 0 : world.resolve(bolt.target)
    if (target !== 0 && world.has(target, Combatant)) {
      const damage = pastShields(world, target, bolt.from[0], bolt.from[2], 'bolts', bolt.damage)
      health.set(target, health.get(target) - damage)
    }
    if (bolt.blast) burst(world, bolt, bolt.blast)

    bolts[i] = bolts[bolts.length - 1]
    bolts.pop()
  }
}

function pointAlong(bolt: Bolt, along: number, out: Vec3): void {
  for (let axis = 0; axis < 3; axis++) out[axis] = bolt.from[axis] + bolt.direction[axis] * along
}

/** Screen pixels across a bolt with its head at `at`. */
function pixelWidth(world: World, { width, thickness = 0 }: BoltType, at: Vec3): number {
  if (thickness === 0) return width

  const { camera } = world.resource(RtsView)
  edge[0] = at[0]
  edge[1] = at[1] + thickness
  edge[2] = at[2]
  const [from, to] = [worldToViewport(world, camera, at), worldToViewport(world, camera, edge)]
  return from && to ? Math.max(Math.hypot(to[0] - from[0], to[1] - from[1]), width) : width
}

function drawBolts(world: World): void {
  for (const bolt of world.resource(Bolts)) {
    const front = Math.min(bolt.travelled, bolt.distance)
    pointAlong(bolt, front, head)
    pointAlong(bolt, Math.max(front - bolt.type.length, 0), tail)
    LINE.width = pixelWidth(world, bolt.type, head)
    drawLine(world, tail, head, FACTIONS[bolt.faction].color, LINE)

    if (bolt.type.thickness === undefined) continue
    CORE.width = LINE.width * CORE_WIDTH
    drawLine(world, tail, head, CORE_COLOR, CORE)
  }
}

export const BoltSystem: System = {
  name: 'bolts',
  group: 'fixed',
  after: [EngagementSystem],
  before: [MoveSystem],
  update: advanceBolts,
}

export const BoltDrawSystem: System = {
  name: 'boltDraw',
  group: 'simulation',
  update: drawBolts,
}
