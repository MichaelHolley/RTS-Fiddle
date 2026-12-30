import type { System, World } from '@dylanebert/shallot'
import { worldToViewport } from '@dylanebert/shallot/rendering'
import { FACTIONS, HEALTH_BAR_LIFT } from '../config'
import type { FactionId } from '../config'
import { isInSight } from '../input/commander'
import { RtsView } from '../scene/world'
import { Selected, Unit } from '../units/components'
import { bodyOf } from '../units/movement'
import { cssColor, part } from './dom'
import { healthShare } from './tally'
import type { Tally, UnitStrength } from './tally'

interface Bar {
  root: HTMLElement
  fill: HTMLElement
}

function createBar(container: HTMLElement, faction: FactionId): Bar {
  const root = part(container, 'health-bar paint', 'div')
  root.style.setProperty('--faction', cssColor(FACTIONS[faction].color))

  return { root, fill: part(root, 'health-bar-fill') }
}

/** Where the bar's bottom edge is centered on screen, or null behind the camera or for a unit without soldiers. */
function barPosition(world: World, unit: number, { soldiers, x, y, z }: UnitStrength): [number, number] | null {
  if (soldiers === 0) return null

  const height = bodyOf(world, unit).centerHeight * 2 + HEALTH_BAR_LIFT
  return worldToViewport(world, world.resource(RtsView).camera, [x / soldiers, y / soldiers + height, z / soldiers])
}

/**
 * Total War style health bars floating over every unit in sight. They are HTML rather than `drawLine`, so the tilt-shift blur
 * and the grading leave them crisp. A system moves them instead of the HUD's own loop, which runs before the game's
 * frame and would make them trail behind the camera.
 */
export function mountHealthBars(container: HTMLElement, world: World, tally: Tally): () => void {
  const layer = part(container, '', 'div')
  layer.id = 'health-bars'
  const bars = new Map<number, Bar>()

  const system: System = {
    name: 'healthBars',
    group: 'simulation',
    update() {
      const { faction } = world.storage(Unit)

      for (const [unit, strength] of tally.units) {
        if (!world.has(unit, Unit)) continue

        let bar = bars.get(unit)
        if (!bar) {
          bar = createBar(layer, faction.get(unit) as FactionId)
          bars.set(unit, bar)
        }

        const at = isInSight(world, unit) ? barPosition(world, unit, strength) : null
        bar.root.hidden = at === null
        if (!at) continue

        bar.root.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)`
        bar.root.classList.toggle('selected', world.has(unit, Selected))
        bar.fill.style.transform = `scaleX(${healthShare(world, unit, strength).toFixed(3)})`
      }

      for (const [unit, { root }] of bars) {
        if (world.has(unit, Unit)) continue
        root.remove()
        bars.delete(unit)
      }
    },
  }

  world.addSystem(system)
  return () => world.removeSystem(system)
}
