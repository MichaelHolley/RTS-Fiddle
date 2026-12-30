import type { Plugin, Resource, System, World } from '@dylanebert/shallot'
import { RenderLayers } from '@dylanebert/shallot/rendering'
import { Sight, SIGHT_CELLS } from '../combat/sight'
import { FOG_OF_WAR } from '../config'
import { Commander, isInSight } from '../input/commander'
import { FogTexture } from '../scene/fogShade'
import { Soldier } from '../units/components'
import { UnitsPlugin } from '../units/units'

const SOLDIERS = [Soldier]

/** In no layer at all, so neither the camera nor the sun's shadows draw it. */
const HIDDEN = { mask: 0 }

interface FogState {
  /** How clear each sight cell is drawn, from 0 to 1, on its way to what is seen; null jumps there at once. */
  shown: Float32Array | null
  pixels: Uint8Array<ArrayBuffer>
}

export const FogOfWar: Resource<FogState> = {
  create: () => ({ shown: null, pixels: new Uint8Array(SIGHT_CELLS * SIGHT_CELLS) }),
}

/** Share of the cells around one that are seen, which rounds off the corners of the grid. */
function clearness(seen: Uint8Array, column: number, row: number): number {
  let sum = 0
  let count = 0
  for (let r = Math.max(row - 1, 0); r <= Math.min(row + 1, SIGHT_CELLS - 1); r++) {
    for (let c = Math.max(column - 1, 0); c <= Math.min(column + 1, SIGHT_CELLS - 1); c++) {
      sum += seen[r * SIGHT_CELLS + c]
      count++
    }
  }
  return sum / count
}

/** Eases the fog towards what the player's side sees, also while paused, as switching sides changes it. */
function drawFog(world: World): void {
  const state = world.resource(FogOfWar)
  const seen = world.resource(Sight).seen[world.resource(Commander).faction]
  const { pixels } = state

  const pace = state.shown ? 1 - Math.exp(-FOG_OF_WAR.rate * world.time.realDeltaTime) : 1
  const shown = (state.shown ??= new Float32Array(seen.length))

  let changed = pace === 1
  for (let row = 0; row < SIGHT_CELLS; row++) {
    for (let column = 0; column < SIGHT_CELLS; column++) {
      const i = row * SIGHT_CELLS + column
      shown[i] += (clearness(seen, column, row) - shown[i]) * pace

      const pixel = Math.round(shown[i] * 255)
      if (pixel === pixels[i]) continue
      pixels[i] = pixel
      changed = true
    }
  }
  if (!changed) return

  const { texture } = world.resource(FogTexture)
  const size = [SIGHT_CELLS, SIGHT_CELLS]
  world.gpu.device.queue.writeTexture({ texture }, pixels, { bytesPerRow: SIGHT_CELLS }, size)
}

/** Total War shows an enemy unit as a whole or not at all, so its soldiers appear and vanish together. */
function hideSoldiers(world: World): void {
  const owner = world.storage(Soldier).unit

  // Copied first: adding components would change the query while it is walked.
  for (const eid of Array.from(world.query(SOLDIERS))) {
    const hidden = !isInSight(world, owner.get(eid))
    if (hidden === world.has(eid, RenderLayers)) continue

    if (hidden) world.add(eid, RenderLayers, HIDDEN)
    else world.remove(eid, RenderLayers)
  }
}

const FogOfWarSystem: System = {
  name: 'fogOfWar',
  group: 'simulation',
  update(world) {
    drawFog(world)
    hideSoldiers(world)
  },
}

/** Shows the player only what their side sees; what that is, and what it means in battle, is up to `sight.ts`. */
export const FogOfWarPlugin: Plugin = {
  name: 'RtsFogOfWar',
  gpu: {},
  dependencies: [UnitsPlugin],
  systems: [FogOfWarSystem],
}
