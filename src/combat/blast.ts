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

/** Seconds until the last smoke of a blast is gone. */
export const BLAST_SECONDS = 1.8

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
    for (const blast of blasts) blast.age += world.time.deltaTime
    while (blasts.length > 0 && blasts[0].age >= BLAST_SECONDS) blasts.shift()
  },
}
