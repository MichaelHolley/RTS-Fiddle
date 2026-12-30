import type { World } from '@dylanebert/shallot'
import { keyLabel } from '../input/keys'
import { selectedCount } from '../input/selection'
import { UNIT_ACTIONS, UnitActionRequest } from '../input/unitActions'
import type { UnitAction, UnitActionId } from '../input/unitActions'
import { hudButton, part, setLabel, setText } from './dom'
import { icon } from './pixelArt'

function actionButton(world: World, row: HTMLElement, id: UnitActionId, action: UnitAction) {
  const key = keyLabel(action.keys[0])
  const button = hudButton(row, 'action')

  button.append(icon(action.icon))
  part(button, 'action-key').textContent = key
  part(button, 'action-name').textContent = action.label

  button.addEventListener('click', () => {
    world.resource(UnitActionRequest).action = id
  })
  return { action, button, name: `${action.label} (${key})` }
}

/**
 * A button per unit action, in a row per kind, shown while units are selected. Hovering an unavailable one says what it
 * needs.
 */
export function mountActionPanel(container: HTMLElement, world: World): () => void {
  const panel = part(container, '', 'div')
  panel.id = 'actions'
  const caption = part(panel, 'action-caption', 'div')

  const actions = Object.entries(UNIT_ACTIONS) as [UnitActionId, UnitAction][]
  const kinds = [...new Set(actions.map(([, { kind }]) => kind))]

  const buttons = kinds.flatMap((kind) => {
    const row = part(panel, 'action-buttons plastic', 'div')
    row.role = 'group'
    row.ariaLabel = kind

    return actions
      .filter(([, action]) => action.kind === kind)
      .map(([id, action]) => actionButton(world, row, id, action))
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
