import type { EntityRef, Resource, System, World } from '@dylanebert/shallot'
import { drawLine } from '@dylanebert/shallot/extras'
import { worldToViewport } from '@dylanebert/shallot/rendering'
import type { BoltType } from '../config'
import { RtsView } from '../scene/world'
import { Combatant } from '../units/components'
import { MoveSystem } from '../units/movement'
import { EngagementSystem } from './engagement'

export type Vec3 = [number, number, number]

/** A laser bolt flying a straight line; `target` is the soldier it hits on arrival, or 0 for a miss. */
interface Bolt {
  type: BoltType
  from: Vec3
  direction: Vec3
  distance: number
  travelled: number
  target: EntityRef | 0
  damage: number
  color: number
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

export function launchBolt(
  world: World,
  type: BoltType,
  from: Vec3,
  to: Vec3,
  target: EntityRef | 0,
  damage: number,
  color: number,
): void {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const dz = to[2] - from[2]
  const distance = Math.hypot(dx, dy, dz)
  if (distance === 0) return

  const direction: Vec3 = [dx / distance, dy / distance, dz / distance]
  world.resource(Bolts).push({ type, from: [...from], direction, distance, travelled: 0, target, damage, color })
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
    if (target !== 0 && world.has(target, Combatant)) health.set(target, health.get(target) - bolt.damage)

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
    drawLine(world, tail, head, bolt.color, LINE)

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
