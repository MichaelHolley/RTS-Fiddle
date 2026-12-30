import type { Resource, System, World } from '@dylanebert/shallot'
import { ARTILLERY, FactionId } from '../config'
import { surfaceHeight, Terrain } from '../terrain/heightmap'
import type { Point } from '../units/formation'
import { BURST_HEIGHT } from './blast'
import { launchBolt } from './bolts'
import { EngagementSystem } from './engagement'

const FLIGHT_SECONDS = Math.hypot(...ARTILLERY.from) / ARTILLERY.bolt.speed

/** One side's artillery, somewhere far off the map. */
interface Battery {
  /** Seconds until it can fire again. */
  cooldown: number
  /** Where its shell is about to land. */
  target: Point | null
}

interface ArtilleryState {
  /** The player is picking a target for the side they command, so mouse clicks belong to `aimArtillery.ts`. */
  aiming: boolean
  /** Indexed by `FactionId`. */
  batteries: Battery[]
}

export const Artillery: Resource<ArtilleryState> = {
  create: () => ({
    aiming: false,
    batteries: Object.values(FactionId).map(() => ({ cooldown: 0, target: null })),
  }),
}

/** Fires `faction`'s artillery at a point on the ground; returns false, firing nothing, while it is on cooldown. */
export function callStrike(world: World, faction: FactionId, { x, z }: Point): boolean {
  const battery = world.resource(Artillery).batteries[faction]
  if (battery.cooldown > 0) return false

  const { bolt: type, blast, from, cooldown } = ARTILLERY
  const y = surfaceHeight(world.resource(Terrain), x, z) + BURST_HEIGHT
  launchBolt(world, {
    type,
    from: [x + from[0], y + from[1], z + from[2]],
    to: [x, y, z],
    target: 0,
    damage: 0,
    blast,
    faction,
  })

  battery.cooldown = cooldown
  battery.target = { x, z }
  return true
}

export const ArtillerySystem: System = {
  name: 'artillery',
  group: 'fixed',
  after: [EngagementSystem],
  update(world) {
    for (const battery of world.resource(Artillery).batteries) {
      battery.cooldown = Math.max(battery.cooldown - world.time.deltaTime, 0)
      if (ARTILLERY.cooldown - battery.cooldown >= FLIGHT_SECONDS) battery.target = null
    }
  },
}
