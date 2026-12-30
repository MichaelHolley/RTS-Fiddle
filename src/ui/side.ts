import type { World } from '@dylanebert/shallot'
import { FACTIONS, KEYS } from '../config'
import { Commander } from '../input/commander'
import { keyLabel } from '../input/keys'
import { otherSide, switchSide } from '../input/switchSide'
import { cssColor, hudButton, setLabel, setText } from './dom'

/** A debug button naming the side the player commands; clicking it switches to the other one. */
export function mountSide(container: HTMLElement, world: World): () => void {
  const key = keyLabel(KEYS.switchSide[0])
  const button = hudButton(container, 'paint')
  button.id = 'side'
  button.addEventListener('click', () => switchSide(world))

  let shown = -1
  return () => {
    const { faction } = world.resource(Commander)
    if (faction === shown) return
    shown = faction

    const { name, color } = FACTIONS[faction]
    button.style.setProperty('--faction', cssColor(color))
    setText(button, `Commanding ${name} (${key})`)
    setLabel(button, `Commanding ${name}. Switch to ${FACTIONS[otherSide(world)].name} (${key})`)
  }
}
