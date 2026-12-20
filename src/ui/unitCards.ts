import type { World } from '@dylanebert/shallot'
import { FACTIONS, UNIT_TYPES } from '../config'
import type { FactionId, UnitTypeId } from '../config'
import { Melee } from '../combat/engagement'
import { ControlGroups, selectedUnits, SelectionRequest, unitsLike } from '../input/selection'
import { AttackOrder, Selected, Unit } from '../units/components'
import { cssColor, setText } from './dom'
import type { Tally } from './tally'

const UNITS = [Unit]

const MELEE_ICON =
  '<svg viewBox="0 0 24 24"><path d="M19 3h2v2L9.5 16.5l-2-2zM6 13l5 5M4.5 16.5l3 3M3 21l2.5-2.5"/></svg>'
const RANGED_ICON =
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6.5"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/></svg>'

interface Card {
  root: HTMLElement
  count: HTMLElement
  state: HTMLElement
  groups: HTMLElement
  health: HTMLElement
  /** Last written `health` width; the style getter normalizes it, so it can't be compared directly. */
  width: string
}

function part(parent: HTMLElement, className: string, tag = 'span'): HTMLElement {
  const child = document.createElement(tag)
  child.className = className
  parent.append(child)
  return child
}

function createCard(world: World, unit: number, type: UnitTypeId): Card {
  const stats = UNIT_TYPES[type]
  const root = document.createElement('div')
  root.className = 'unit-card'
  const groups = part(root, 'card-groups')
  part(root, 'card-icon').innerHTML = stats.ranged ? RANGED_ICON : MELEE_ICON
  const count = part(root, 'card-count')
  const state = part(root, 'card-state')
  const health = part(part(root, 'card-health'), 'card-health-fill')
  root.addEventListener('click', (event) => {
    const selected = selectedUnits(world)
    const units = !event.shiftKey
      ? [unit]
      : selected.includes(unit)
        ? selected.filter((other) => other !== unit)
        : [...selected, unit]
    world.resource(SelectionRequest).units = units
  })
  root.addEventListener('dblclick', () => {
    if (world.has(unit, Unit)) world.resource(SelectionRequest).units = unitsLike(world, unit)
  })
  return { root, count, state, groups, health, width: '' }
}

function unitState(world: World, unit: number): string {
  const melee = world.resource(Melee)
  if (melee.engaged.has(unit) || melee.closing.has(unit)) return 'Melee'
  if (world.has(unit, AttackOrder)) return 'Attacking'
  const units = world.storage(Unit)
  const moving =
    units.destination.x.get(unit) !== units.center.x.get(unit) ||
    units.destination.z.get(unit) !== units.center.z.get(unit)
  return moving ? 'Moving' : ''
}

function groupKeys(groups: Map<string, number[]>): Map<number, string> {
  const keys = new Map<number, string>()
  for (const key of [...groups.keys()].sort()) {
    for (const unit of groups.get(key)!) keys.set(unit, keys.has(unit) ? `${keys.get(unit)} ${key}` : key)
  }
  return keys
}

/**
 * Total War style unit cards: one per unit, a row per faction. Clicking selects, Shift+click toggles,
 * double-click selects every unit of that type and faction.
 */
export function mountUnitCards(container: HTMLElement, world: World): (tally: Tally) => void {
  const panel = document.createElement('div')
  panel.id = 'unit-cards'
  container.append(panel)
  const rows = Object.values(FACTIONS).map((faction) => {
    const row = part(panel, 'card-row', 'div')
    row.style.setProperty('--faction', cssColor(faction.laserColor))
    return row
  })
  const cards = new Map<number, Card>()

  return (tally) => {
    const units = world.storage(Unit)
    const groups = groupKeys(world.resource(ControlGroups))
    for (const unit of world.query(UNITS)) {
      const type = units.type.get(unit) as UnitTypeId
      let card = cards.get(unit)
      if (!card) {
        card = createCard(world, unit, type)
        cards.set(unit, card)
        rows[units.faction.get(unit) as FactionId].append(card.root)
      }
      const stats = UNIT_TYPES[type]
      const { soldiers, health } = tally.units.get(unit) ?? { soldiers: 0, health: 0 }
      const fraction = health / (Math.max(stats.size, soldiers) * stats.health)
      const state = unitState(world, unit)
      card.root.classList.toggle('selected', world.has(unit, Selected))
      if (card.root.dataset.state !== state) card.root.dataset.state = state
      const title = `${stats.name}: ${soldiers} soldiers, ${Math.round(fraction * 100)}% health${state ? `, ${state.toLowerCase()}` : ''}`
      if (card.root.title !== title) card.root.title = title
      setText(card.count, String(soldiers))
      setText(card.state, state)
      setText(card.groups, groups.get(unit) ?? '')
      const width = `${(fraction * 100).toFixed(1)}%`
      if (card.width !== width) {
        card.width = width
        card.health.style.width = width
      }
    }
    for (const [unit, card] of cards) {
      if (world.has(unit, Unit)) continue
      card.root.remove()
      cards.delete(unit)
    }
  }
}
