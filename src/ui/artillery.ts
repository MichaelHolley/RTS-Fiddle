import type { World } from '@dylanebert/shallot'
import { Artillery } from '../combat/artillery'
import { KEYS } from '../config'
import { toggleAiming } from '../input/aimArtillery'
import { Commander } from '../input/commander'
import { keyLabel } from '../input/keys'
import { hudButton, part, setLabel, setText } from './dom'
import { icon, ICONS } from './pixelArt'

/** The commanded side's artillery strike: a button to aim it, which counts down the seconds until it is ready again. */
export function mountArtillery(container: HTMLElement, world: World): () => void {
  const panel = part(container, '', 'div')
  panel.id = 'artillery'
  const caption = part(panel, 'action-caption', 'div')
  const button = hudButton(part(panel, 'action-buttons plastic', 'div'), 'action')
  const key = keyLabel(KEYS.artillery[0])

  button.append(icon(ICONS.artillery))
  const count = part(button, 'action-count')
  part(button, 'action-key').textContent = key
  part(button, 'action-name').textContent = 'Artillery'
  button.addEventListener('click', () => toggleAiming(world))

  return () => {
    const { aiming, batteries } = world.resource(Artillery)
    const seconds = Math.ceil(batteries[world.resource(Commander).faction].cooldown)
    const cooling = seconds > 0

    button.ariaPressed = String(aiming)
    button.ariaDisabled = String(cooling)
    button.classList.toggle('active', aiming)
    button.classList.toggle('cooling', cooling)
    document.body.classList.toggle('aiming', aiming)

    setText(count, cooling ? String(seconds) : '')
    setText(caption, aiming ? 'Click to fire\nRight-click to cancel' : '')
    setLabel(button, cooling ? `Artillery strike, ready in ${seconds} s` : `Artillery strike (${key})`)
  }
}
