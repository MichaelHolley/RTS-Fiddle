import type { World } from '@dylanebert/shallot'
import { keyLabel } from '../input/keys'
import { selectedCount } from '../input/selection'
import { UNIT_ACTIONS, UnitActionRequest } from '../input/unitActions'
import type { UnitAction, UnitActionId } from '../input/unitActions'
import { hudButton, part, setLabel, setText } from './dom'
import { icon } from './pixelArt'

/** A button per unit action, shown while units are selected. Hovering an unavailable one says what it needs. */
export function mountActionPanel(container: HTMLElement, world: World): () => void {
  const panel = part(container, '', 'div')
  panel.id = 'actions'
  const caption = part(panel, 'action-caption', 'div')
  const grid = part(panel, 'action-buttons plastic', 'div')

  const buttons = (Object.entries(UNIT_ACTIONS) as [UnitActionId, UnitAction][]).map(([id, action]) => {
    const key = keyLabel(action.keys[0])
    const button = hudButton(grid, 'action')

    button.append(icon(action.icon))
    part(button, 'action-key').textContent = key
    part(button, 'action-name').textContent = action.label

    button.addEventListener('click', () => {
      world.resource(UnitActionRequest).action = id
    })
    return { action, button, name: `${action.label} (${key})` }
  })

  return () => {
    const visible = selectedCount(world) > 0
    panel.classList.toggle('visible', visible)
    if (!visible) return

    let hint = ''
    for (const { action, button, name } of buttons) {
      const available = action.available(world)

      // Not `disabled`: browsers drop hover and pointer events on disabled buttons inconsistently.
      button.ariaDisabled = String(!available)
      if (action.active) {
        const active = action.active(world)
        button.ariaPressed = String(active)
        button.classList.toggle('active', active)
      }

      setLabel(button, available ? name : `${name}. ${action.requirement}`)
      if (!available && button.matches(':hover')) hint = action.requirement
    }

    setText(caption, hint)
  }
}
