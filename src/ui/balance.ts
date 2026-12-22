import { FACTIONS } from '../config'
import type { FactionId } from '../config'
import { cssColor, part, setText } from './dom'
import type { Tally } from './tally'

/**
 * Total War's balance-of-power bar: each faction's share of the summed health on the field,
 * so tough soldiers weigh more than their headcount. The ends show soldiers and units left.
 */
export function mountBalance(container: HTMLElement): (tally: Tally) => void {
  const panel = part(container, '', 'div')
  panel.id = 'balance'
  const bar = document.createElement('div')
  bar.className = 'balance-bar'

  const sides = Object.values(FACTIONS).map((faction, index) => {
    const color = cssColor(faction.laserColor)
    const label = part(panel, 'balance-side paint', 'div')
    label.style.setProperty('--faction', color)
    part(label, 'balance-name').textContent = faction.name
    const soldiers = part(label, 'balance-soldiers')
    const units = part(label, 'balance-units')

    const fill = part(bar, 'balance-fill paint', 'div')
    fill.style.setProperty('--faction', color)
    return { soldiers, units, fill, index }
  })

  panel.firstElementChild!.after(bar)

  return (tally) => {
    const total = tally.factions.reduce((sum, side) => sum + side.health, 0)

    for (const side of sides) {
      const strength = tally.factions[side.index as FactionId]
      side.fill.style.flexGrow = String(total > 0 ? strength.health / total : 1)
      setText(side.soldiers, String(strength.soldiers))
      setText(side.units, strength.units === 1 ? '1 unit' : `${strength.units} units`)
    }
  }
}
