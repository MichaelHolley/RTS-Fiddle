import type { World } from '@dylanebert/shallot'
import { FACTIONS, UNIT_TYPES } from '../config'
import type { FactionId, UnitTypeId } from '../config'
import { Melee } from '../combat/engagement'
import { Sight } from '../combat/sight'
import { Commander, isCommanded, isInSight } from '../input/commander'
import { ControlGroups, selectedUnits, SelectionRequest, unitsLike } from '../input/selection'
import { AttackOrder, Selected, Unit } from '../units/components'
import { formationOf } from '../units/heldFormation'
import { cssColor, hudButton, part, setLabel, setText } from './dom'
import { formationGlyph } from './formationGlyph'
import { addPath, icon, ICONS, pixelSvg, STATE_MARK_SIZE, STATE_MARKS } from './pixelArt'
import { healthShare } from './tally'
import type { Strength, Tally } from './tally'

const UNITS = [Unit]
const NO_STRENGTH: Strength = { soldiers: 0, health: 0 }

interface Card {
  root: HTMLButtonElement
  /** What its caption says. */
  summary: string
  count: HTMLElement
  groups: HTMLElement
  mark: SVGPathElement
  formation: ReturnType<typeof formationGlyph>
  health: HTMLElement

  state: string
  /** Last written `health` width; the style getter normalizes it, so it can't be compared directly. */
  width: string
}

function createCard(world: World, row: HTMLElement, unit: number, type: UnitTypeId): Card {
  const ranged = UNIT_TYPES[type].ranged !== undefined
  const root = hudButton(row, 'unit-card')

  const markSvg = pixelSvg(STATE_MARK_SIZE.width, STATE_MARK_SIZE.height)
  markSvg.classList.add('card-mark')
  const mark = addPath(markSvg)
  const formation = formationGlyph(ranged, UNIT_TYPES[type].body.walker)
  root.append(markSvg, formation.root)

  const count = part(root, 'card-count')
  const groups = part(root, 'card-groups')
  const health = part(part(root, 'card-health'), 'card-health-fill')

  root.addEventListener('click', (event) => {
    if (!world.has(unit, Unit) || !isCommanded(world, unit)) return

    const selected = selectedUnits(world)
    const units = !event.shiftKey
      ? [unit]
      : selected.includes(unit)
        ? selected.filter((other) => other !== unit)
        : [...selected, unit]

    world.resource(SelectionRequest).units = units
  })

  root.addEventListener('dblclick', () => {
    if (world.has(unit, Unit) && isCommanded(world, unit))
      world.resource(SelectionRequest).units = unitsLike(world, unit)
  })

  return { root, summary: '', count, groups, mark, formation, health, state: '', width: '' }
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

const STATE_TEXT: Record<string, string> = { Moving: 'moving', Attacking: 'attacking', Melee: 'in melee' }

/** A line of the tray: its role's icon on the army's outer flank, then the cards. Returns the cards' parent. */
function createRow(tray: HTMLElement, role: 'melee' | 'ranged'): HTMLElement {
  const row = part(tray, 'card-row', 'div')
  part(row, 'row-role').append(icon(ICONS[role]))
  return part(row, 'row-cards', 'div')
}

/**
 * Total War style unit cards: one tray per faction, its melee units in a row ahead of its ranged units, as they deploy.
 * An enemy unit gets its card once it is first spotted; out of sight, the card stays as it was last seen.
 * Clicking selects, Shift+click toggles, double-click selects every unit of that type and faction.
 */
export function mountUnitCards(container: HTMLElement, world: World): (tally: Tally) => void {
  const panel = part(container, '', 'div')
  panel.id = 'unit-cards'
  const trays = Object.values(FACTIONS).map((faction) => {
    const side = part(panel, 'tray-side', 'div')
    side.style.setProperty('--faction', cssColor(faction.color))
    const caption = part(side, 'tray-caption', 'div')
    const tray = part(side, 'tray paint', 'div')
    return { side, caption, melee: createRow(tray, 'melee'), ranged: createRow(tray, 'ranged') }
  })

  const cards = new Map<number, Card>()

  return (tally) => {
    const units = world.storage(Unit)
    const groups = groupKeys(world.resource(ControlGroups))
    const captions = trays.map(() => '')
    const commanded = world.resource(Commander).faction
    const { found } = world.resource(Sight)
    trays.forEach(({ side }, faction) => side.classList.toggle('commanded', faction === commanded))

    for (const unit of world.query(UNITS)) {
      const type = units.type.get(unit) as UnitTypeId
      const faction = units.faction.get(unit) as FactionId
      const stats = UNIT_TYPES[type]

      let card = cards.get(unit)
      if (!card) {
        card = createCard(world, trays[faction][stats.ranged ? 'ranged' : 'melee'], unit, type)
        cards.set(unit, card)
      }

      const inSight = isInSight(world, unit)
      card.root.hidden = !inSight && !found.has(unit)
      card.root.classList.toggle('unseen', !inSight)
      if (!inSight) {
        const lastSeen = `${card.summary || stats.name}, out of sight`
        setLabel(card.root, lastSeen)
        if (card.root.matches(':hover')) captions[faction] = lastSeen
        continue
      }

      const strength = tally.units.get(unit) ?? NO_STRENGTH
      const { soldiers } = strength
      const fraction = healthShare(world, unit, strength)
      const state = unitState(world, unit)

      if (card.state !== state) {
        card.state = state
        card.mark.setAttribute('d', STATE_MARKS[state] ?? '')
      }

      card.root.classList.toggle('selected', world.has(unit, Selected))
      card.formation.update(units.files.get(unit), soldiers, stats.size)
      setText(card.count, String(soldiers))
      setText(card.groups, groups.get(unit) ?? '')

      const width = `${(fraction * 100).toFixed(1)}%`
      if (card.width !== width) {
        card.width = width
        card.health.style.width = width
      }

      const formation = formationOf(world, unit)
      const held = formation ? `, ${formation.name.toLowerCase()}` : ''
      const status = state ? `, ${STATE_TEXT[state]}` : ''
      card.summary = `${stats.name}, ${soldiers === 1 ? '1 soldier' : `${soldiers} soldiers`}, ${Math.round(fraction * 100)}% health${held}${status}`
      setLabel(card.root, card.summary)
      if (card.root.matches(':hover')) captions[faction] = card.summary
    }

    for (const [unit, card] of cards) {
      if (world.has(unit, Unit)) continue
      card.root.remove()
      cards.delete(unit)
    }

    trays.forEach(({ caption }, faction) => setText(caption, captions[faction]))
  }
}
