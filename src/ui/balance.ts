import { FACTIONS } from '../config'
import type { FactionId } from '../config'
import { cssColor, setText } from './dom'
import type { Tally } from './tally'

/**
 * Total War's balance-of-power bar: each faction's share of the summed health on the field,
 * so tough soldiers weigh more than their headcount. Labels show soldiers and units left.
 */
export function mountBalance(container: HTMLElement): (tally: Tally) => void {
  const panel = document.createElement('div')
  panel.id = 'balance'
  container.append(panel)
  const sides = Object.values(FACTIONS).map((faction, index) => {
    const label = document.createElement('div')
    label.className = 'balance-label'
    label.style.setProperty('--faction', cssColor(faction.laserColor))
    const name = document.createElement('span')
    name.className = 'balance-name'
    name.textContent = faction.name
    const count = document.createElement('span')
    count.className = 'balance-count'
    label.append(name, count)
    const fill = document.createElement('div')
    fill.className = 'balance-fill'
    fill.style.background = cssColor(faction.laserColor)
    return { label, count, fill, index }
  })
  const bar = document.createElement('div')
  bar.className = 'balance-bar'
  bar.append(...sides.map((side) => side.fill))
  panel.append(sides[0].label, bar, ...sides.slice(1).map((side) => side.label))

  return (tally) => {
    const total = tally.factions.reduce((sum, side) => sum + side.health, 0)
    for (const side of sides) {
      const strength = tally.factions[side.index as FactionId]
      side.fill.style.flexGrow = String(total > 0 ? strength.health / total : 1)
      setText(side.count, `${strength.soldiers} · ${strength.units} units`)
    }
  }
}
