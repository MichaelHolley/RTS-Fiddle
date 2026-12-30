import type { World } from '@dylanebert/shallot'
import { BattleSetup } from '../battleSetup'
import { blockBrowserShortcuts } from '../input/browserShortcuts'
import { SelectionDrag } from '../input/selection'
import { MapPlanet } from '../terrain/planet'
import { SoldierLod } from '../units/lodDebug'
import { mountActionPanel } from './actionPanel'
import { mountArtillery } from './artillery'
import { mountBalance } from './balance'
import { part, setText } from './dom'
import { mountHealthBars } from './healthBars'
import { mountSide } from './side'
import { mountSpeedControls } from './speedControls'
import { countArmies } from './tally'
import { mountUnitCards } from './unitCards'

const DEBUG_REFRESH_MS = 500

function positionBox(box: HTMLElement, world: World): void {
  const drag = world.resource(SelectionDrag)
  if (!drag.active || !drag.dragging) {
    box.style.display = 'none'
    return
  }

  const { style } = box
  style.left = `${Math.min(drag.startX, drag.currentX)}px`
  style.top = `${Math.min(drag.startY, drag.currentY)}px`
  style.width = `${Math.abs(drag.currentX - drag.startX)}px`
  style.height = `${Math.abs(drag.currentY - drag.startY)}px`
  style.display = 'block'
}

export function mountUi(container: HTMLElement, world: World): () => void {
  const unblockShortcuts = blockBrowserShortcuts()
  const tally = countArmies(world)

  // First, so the rest of the HUD covers the bars.
  const unmountBars = mountHealthBars(container, world, tally)

  const debug = document.createElement('div')
  debug.id = 'debug'
  const box = document.createElement('div')
  box.id = 'selection-box'
  container.append(debug, box)

  const updateBalance = mountBalance(container)
  const updateSpeed = mountSpeedControls(container, world)
  const updateSide = mountSide(container, world)

  const bottom = part(container, '', 'div')
  bottom.id = 'bottom'
  const updateActions = mountActionPanel(bottom, world)
  const updateCards = mountUnitCards(bottom, world)
  const updateArtillery = mountArtillery(bottom, world)

  let lastDebug = 0
  const updateDebug = (now: number): void => {
    if (now - lastDebug < DEBUG_REFRESH_MS) return
    lastDebug = now

    const lod = world.resource(SoldierLod)
    const seed = `${world.resource(MapPlanet).name}, map seed ${world.resource(BattleSetup).seed}`
    setText(debug, lod.highlight ? `${seed}, ${lod.lod} LOD soldiers in magenta, ${lod.far} far in cyan` : seed)
  }

  let raf = 0
  const loop = (now: number): void => {
    countArmies(world, tally)

    updateBalance(tally)
    updateCards(tally)
    updateActions()
    updateArtillery()
    updateSpeed()
    updateSide()
    updateDebug(now)
    positionBox(box, world)

    raf = requestAnimationFrame(loop)
  }

  raf = requestAnimationFrame(loop)

  return () => {
    unblockShortcuts()
    unmountBars()
    cancelAnimationFrame(raf)
    container.replaceChildren()
  }
}
