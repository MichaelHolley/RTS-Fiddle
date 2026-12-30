import { Transform } from '@dylanebert/shallot'
import type { Resource, System, World } from '@dylanebert/shallot'
import { SOLDIER_RADIUS } from '../config'
import type { FactionId } from '../config'
import { Combatant, Soldier, Unit } from '../units/components'
import { nearestAlong } from '../units/bodyLine'
import { bodyOf, headingOf, MoveSystem } from '../units/movement'
import { EngagementSystem } from './engagement'

const SOLDIERS = [Soldier, Combatant]

/** An explosion, or the flash of a heavy gun going off. */
export interface Blast {
  x: number
  y: number
  z: number
  radius: number
  faction: FactionId
  /** Fire without smoke or dirt, for a muzzle in mid-air. */
  flash: boolean
  /** Seconds since it went off. */
  age: number
}

/** Metres above the ground a shell bursts, so it doesn't vanish into a slope. */
export const BURST_HEIGHT = 0.3

/** Seconds until the last smoke of a blast is gone, for blasts up to `FULL_SPEED_RADIUS`. */
const BLAST_SECONDS = 1.8
/** Metres. Things twice as big take √2 times as long to fall, so slowing wider blasts down by that makes them look huge. */
const FULL_SPEED_RADIUS = 5

/** How many times slower than a small blast this one plays out. */
export const blastSlowness = (radius: number): number => Math.sqrt(Math.max(radius / FULL_SPEED_RADIUS, 1))

/** Blasts still to be seen, oldest first; `blastEffect.ts` draws them. */
export const Blasts: Resource<Blast[]> = { create: () => [] }

export function showBlast(world: World, blast: Omit<Blast, 'age'>): void {
  world.resource(Blasts).push({ ...blast, age: 0 })
}

/** Hurts every enemy of `faction` around `(x, z)`: by `damage` in the middle, down to nothing `radius` metres away. */
export function hurtAround(
  world: World,
  x: number,
  z: number,
  radius: number,
  damage: number,
  faction: FactionId,
): void {
  const { translation, rotation } = world.storage(Transform)
  const { unit } = world.storage(Soldier)
  const { health } = world.storage(Combatant)
  const factions = world.storage(Unit).faction

  for (const eid of world.query(SOLDIERS)) {
    const owner = unit.get(eid)
    if (factions.get(owner) === faction) continue

    const body = bodyOf(world, owner)
    const dx = x - translation.x.get(eid)
    const dz = z - translation.z.get(eid)
    if (Math.hypot(dx, dz) >= radius + (body.halfLength ?? 0) + body.radius) continue

    // From the nearest side of a machine, so a shell that bursts against its legs counts in full.
    const heading = headingOf(rotation, eid)
    const along = nearestAlong(body, heading, dx, dz)
    const fromLine = Math.hypot(dx - Math.sin(heading) * along, dz - Math.cos(heading) * along)
    const distance = Math.max(fromLine - (body.radius - SOLDIER_RADIUS), 0)
    if (distance < radius) health.set(eid, health.get(eid) - damage * (1 - distance / radius))
  }
}

export const BlastSystem: System = {
  name: 'blasts',
  group: 'fixed',
  after: [EngagementSystem],
  before: [MoveSystem],
  update(world) {
    const blasts = world.resource(Blasts)

    for (let i = blasts.length - 1; i >= 0; i--) {
      const blast = blasts[i]
      blast.age += world.time.deltaTime
      if (blast.age >= BLAST_SECONDS * blastSlowness(blast.radius)) blasts.splice(i, 1)
    }
  },
}
