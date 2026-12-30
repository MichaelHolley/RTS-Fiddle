import { MeshInstance, MeshMaterial, Meshes, NotShadowCaster, Transform } from '@dylanebert/shallot'
import type { Resource, System, World } from '@dylanebert/shallot'
import { drawLine } from '@dylanebert/shallot/extras'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import { FACTIONS } from '../config'
import { flatMesh, lumpyBall } from '../props/lowPoly'
import { random } from '../random'
import { celMaterial } from '../scene/celMaterial'
import { linearColor } from '../scene/color'
import { MapPlanet } from '../terrain/planet'
import { Blasts, blastSlowness } from './blast'
import type { Blast } from './blast'
import type { Vec3 } from './bolts'

/** Blasts drawn at once; the oldest beyond that are nearly gone and go unseen. */
const MAX_BLASTS = 6
const GRAVITY = 9.8

/** Streaks of light thrown out in the first moment, and the seconds they last. */
const SPARKS = 14
const SPARK_SECONDS = 0.3
const SPARK_LINE = { width: 3 }
const SMOKE_COLOR = 0x9a9087

/** Lumps of each kind per blast. */
const COUNTS = { core: 1, fire: 16, dust: 20, smoke: 12, debris: 8 } as const
type LumpKind = keyof typeof COUNTS

/** One lump of a blast: where it flies and how big it is, as shares of the blast's radius. */
interface Lump {
  kind: LumpKind
  dirX: number
  dirZ: number
  /** Share of the way up it is thrown, from 0 to 1. */
  rise: number
  size: number
}

interface Effect {
  /** `MAX_BLASTS` sets of entities, one per entry of `lumps` each. */
  entities: number[][]
  lumps: Lump[]
  /** Indexed by `FactionId`. */
  fire: MaterialHandle[]
  /** Blasts drawn last frame. */
  shown: number
}

const BlastEffect: Resource<{ effect: Effect | null }> = { create: () => ({ effect: null }) }

/** Every blast throws the same lumps, turned a different way, so they need no dice of the battle's. */
function createLumps(rand: () => number): Lump[] {
  return (Object.keys(COUNTS) as LumpKind[]).flatMap((kind) =>
    Array.from({ length: COUNTS[kind] }, (_, i) => {
      const angle = ((i + rand() * 0.7) / COUNTS[kind]) * Math.PI * 2
      return { kind, dirX: Math.cos(angle), dirZ: Math.sin(angle), rise: rand(), size: 0.75 + rand() * 0.5 }
    }),
  )
}

/** Creates the lumps every blast is drawn with, hidden until one goes off. */
export function createBlastEffect(world: World): void {
  const rand = random(1)
  const ball = flatMesh([lumpyBall(rand, [0, 0, 0], 1, 1, 'char')])
  const mesh = world.resource(Meshes).add({ name: 'Blast lump', ...ball })

  // Opaque paint is lit like the ground; see-through paint shines by itself (see `celMaterial.ts`).
  const paint = (color: number, opacity = 1): MaterialHandle =>
    celMaterial(world, { baseColor: [...linearColor(color), opacity], perceptualRoughness: 1 })
  const { ground } = world.resource(MapPlanet)
  const fire = Object.values(FACTIONS).map(({ color }) => paint(color, 0))
  const materials: Record<LumpKind, MaterialHandle> = {
    core: paint(0xffffff, 0),
    fire: fire[0],
    dust: paint(ground.highland),
    smoke: paint(SMOKE_COLOR),
    debris: paint(ground.scorch),
  }

  const lumps = createLumps(rand)
  const entities = Array.from({ length: MAX_BLASTS }, () =>
    lumps.map(({ kind }) => {
      const entity = world.create()
      world.add(entity, Transform, { scale: [0, 0, 0] })
      world.add(entity, MeshInstance, { mesh })
      world.add(entity, MeshMaterial, materials[kind])
      if (kind !== 'debris') world.add(entity, NotShadowCaster)
      return entity
    }),
  )

  world.resource(BlastEffect).effect = { entities, lumps, fire, shown: 0 }
}

/** Where a lump is, in metres from the blast, and how big. */
const pose = { out: 0, up: 0, size: 0 }

/** Progress from 0 to 1 that starts fast and slows down, like something thrown through thick air. */
const settle = (t: number): number => 1 - (1 - Math.min(t, 1)) ** 3
/** Size over a life from 0 to 1: grows at once, then shrinks away instead of fading, as solid paint can't fade. */
const swell = (t: number): number => (t >= 1 ? 0 : Math.min(t * 8, 1) * (1 - t ** 3))

function poseLump({ kind, rise, size }: Lump, { radius, age: realAge, flash }: Blast): void {
  const age = realAge / blastSlowness(radius)
  pose.out = pose.up = pose.size = 0
  if (flash && kind !== 'core' && kind !== 'fire') return

  if (kind === 'core') {
    pose.size = swell(age / 0.28) * radius * 0.5
  } else if (kind === 'fire') {
    const thrown = settle(age / 0.4)
    pose.out = thrown * radius * (0.8 - rise * 0.55)
    pose.up = thrown * radius * (flash ? rise - 0.5 : 0.05 + rise * 0.7)
    pose.size = swell(age / (0.25 + rise * 0.25)) * radius * 0.2 * size
  } else if (kind === 'dust') {
    pose.out = settle(age / 0.8) * radius * (0.6 + rise * 0.4)
    pose.up = age * 0.3
    pose.size = swell(age / (0.7 + rise * 0.7)) * radius * 0.11 * size
  } else if (kind === 'smoke') {
    pose.out = settle(age / 1.2) * radius * (0.5 - rise * 0.35)
    pose.up = settle(age / 1.8) * radius * (0.25 + rise * 0.85)
    pose.size = swell((age - 0.1) / (0.9 + rise * 0.8)) * radius * 0.17 * size
  } else {
    pose.out = age * radius * (1.4 - rise * 0.7)
    pose.up = age * radius * (1 + rise) - (GRAVITY * realAge * realAge) / 2
    pose.size = pose.up < 0 ? 0 : radius * 0.035 * size
  }
  pose.size = Math.max(pose.size, 0)
}

const sparkFrom: Vec3 = [0, 0, 0]
const sparkTo: Vec3 = [0, 0, 0]

function drawSparks(world: World, { x, y, z, radius, faction, age }: Blast): void {
  const t = age / (SPARK_SECONDS * blastSlowness(radius))
  if (t >= 1) return

  for (let i = 0; i < SPARKS; i++) {
    // The golden angle spreads any number of directions evenly.
    const angle = i * 2.4 + x + z
    const steep = ((i * 5) % SPARKS) / SPARKS
    const [outX, up, outZ] = [
      Math.cos(angle) * (1 - steep * 0.6),
      0.1 + steep * 0.8,
      Math.sin(angle) * (1 - steep * 0.6),
    ]

    const [near, far] = [settle(t * 0.7) * radius * 1.2, settle(t * 1.5) * radius * 1.2]
    sparkFrom[0] = x + outX * near
    sparkFrom[1] = y + up * near
    sparkFrom[2] = z + outZ * near
    sparkTo[0] = x + outX * far
    sparkTo[1] = y + up * far
    sparkTo[2] = z + outZ * far
    drawLine(world, sparkFrom, sparkTo, FACTIONS[faction].color, SPARK_LINE)
  }
}

function drawBlasts(world: World): void {
  const { effect } = world.resource(BlastEffect)
  if (!effect) return

  const blasts = world.resource(Blasts).slice(-MAX_BLASTS)
  const { translation, scale } = world.storage(Transform)
  const { material } = world.storage(MeshMaterial)

  for (let slot = 0; slot < Math.max(blasts.length, effect.shown); slot++) {
    const blast = blasts[slot]
    effect.entities[slot].forEach((entity, i) => {
      if (!blast) {
        scale.set(entity, 0, 0, 0)
        return
      }

      const lump = effect.lumps[i]
      poseLump(lump, blast)
      // Turned by where it went off, so two blasts side by side don't look alike.
      const [sin, cos] = [Math.sin(blast.x + blast.z), Math.cos(blast.x + blast.z)]
      translation.set(
        entity,
        blast.x + (lump.dirX * cos - lump.dirZ * sin) * pose.out,
        blast.y + pose.up,
        blast.z + (lump.dirX * sin + lump.dirZ * cos) * pose.out,
      )
      scale.set(entity, pose.size, pose.size, pose.size)
      if (lump.kind === 'fire') material.set(entity, effect.fire[blast.faction].material)
    })
  }
  effect.shown = blasts.length

  for (const blast of blasts) drawSparks(world, blast)
}

export const BlastEffectSystem: System = {
  name: 'blastEffect',
  group: 'simulation',
  update: drawBlasts,
}
