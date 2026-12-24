import { FactionId, KEYS, SiteId, UnitTypeId } from '../src/config'
import type { BattleSetup } from '../src/battleSetup'
import { findObstacles } from '../src/terrain/collision'
import { coursePoint } from '../src/terrain/course'
import { Layout } from '../src/terrain/layout'
import { Obstacles } from '../src/terrain/obstacles'
import type { Point } from '../src/units/formation'
import type { Battle } from './battle'

export interface Scenario {
  description: string
  /** The game's own armies by default. */
  armies?: BattleSetup['armies']
  play(battle: Battle): Promise<void>
}

const { Trooper, Vanguard } = UnitTypeId
const { Blue, Red } = FactionId

/** Metres around a point that count towards how wooded it is. */
const FOREST_RADIUS = 30
/** Metres the forest march starts and ends from the thickest spot. */
const FOREST_APPROACH = 60
/** Metres from the map center searched for a forest, so the march stays on the map. */
const FOREST_SEARCH = 250

function thickestForest(battle: Battle): Point {
  const field = battle.world.resource(Obstacles)
  let best: Point = { x: 0, z: 0 }
  let most = -1
  for (const { x, z } of field.list) {
    if (Math.abs(x) > FOREST_SEARCH || Math.abs(z) > FOREST_SEARCH) continue

    const count = findObstacles(field, x, z, FOREST_RADIUS)
    if (count <= most) continue
    most = count
    best = { x, z }
  }

  return best
}

/** Marches from one point to another and leaves time for the check on soldiers that never reach their slot. */
async function crossing(
  battle: Battle,
  units: readonly number[],
  from: Point,
  to: Point,
  label: string,
): Promise<void> {
  await marchTo(battle, units, from, 240)

  battle.select(units)
  battle.move(to)
  await battle.run(Math.hypot(to.x - from.x, to.z - from.z) / 8)
  await battle.shot(label)

  await battle.runUntil(`the march past the ${label} arrives`, 150, () => units.every((unit) => battle.halted(unit)))
  await battle.run(20)
}

async function marchTo(battle: Battle, units: readonly number[], to: Point, limit: number): Promise<void> {
  battle.select(units)
  battle.move(to)

  battle.expect('the move order is taken', !units.some((unit) => battle.halted(unit)))
  await battle.runUntil('the march arrives', limit, () => units.every((unit) => battle.halted(unit)))
}

export const SCENARIOS: Record<string, Scenario> = {
  battle: {
    description: 'Both starting armies attack until one is wiped out',
    async play(battle) {
      await battle.fight(400)
      await battle.shot('end')
    },
  },

  duel: {
    description: 'Melee against ranged: 4 Vanguard units attack 4 Trooper units',
    armies: { [Blue]: [Vanguard, Vanguard, Vanguard, Vanguard], [Red]: [Trooper, Trooper, Trooper, Trooper] },
    async play(battle) {
      await battle.fight(300)
      await battle.shot('end')
    },
  },

  forest: {
    description: 'Two units march through the thickest forest on the map and form up behind it',
    armies: { [Blue]: [Vanguard, Trooper], [Red]: [] },
    async play(battle) {
      const units = battle.units()
      const forest = thickestForest(battle)
      await marchTo(battle, units, { x: forest.x - FOREST_APPROACH, z: forest.z }, 240)

      battle.select(units)
      battle.move({ x: forest.x + FOREST_APPROACH, z: forest.z })
      await battle.run(FOREST_APPROACH / 4)
      await battle.shot('inside')

      await battle.runUntil('the march arrives', 120, () => units.every((unit) => battle.halted(unit)))

      // Long enough for the check on soldiers that never reach their slot.
      await battle.run(20)
      await battle.shot('formed-up')
    },
  },

  landmarks: {
    description:
      'Two units march through the outpost, halt among its buildings and cross the river, on maps that have them',
    armies: { [Blue]: [Vanguard, Trooper], [Red]: [] },
    async play(battle) {
      const units = battle.units()
      const { sites, river } = battle.world.resource(Layout)

      const outpost = sites.find(({ type }) => type === SiteId.Outpost)
      if (outpost) {
        const { x, z, radius } = outpost
        await crossing(battle, units, { x: x - radius - 15, z }, { x: x + radius + 15, z }, 'outpost')
        await marchTo(battle, units, { x, z }, 120)
        await battle.run(20)
        await battle.shot('garrison')
      }

      if (river) await crossing(battle, units, coursePoint(river, 0, -40), coursePoint(river, 0, 40), 'river')
    },
  },

  orders: {
    description:
      'Click selection, split and join by key and by button, a frontage drag, an attack order and the follow camera',
    armies: { [Blue]: [Trooper, Trooper], [Red]: [Vanguard] },
    async play(battle) {
      const [unit] = battle.units(Blue)
      const [enemy] = battle.units(Red)
      const [split] = KEYS.split
      const [join] = KEYS.join
      const [follow] = KEYS.follow
      const [pan] = KEYS.panForward
      const blue = battle.strength()[Blue]

      battle.clickUnit(unit)
      battle.key(split)
      battle.expect('split makes a new unit', battle.units(Blue).length === 3, `${battle.units(Blue).length} units`)
      await battle.run(5)
      await battle.shot('split')

      battle.select(battle.units(Blue))
      const { x, z } = battle.center(unit)
      battle.dragFrontage({ x: x + 30, z: z - 30 }, { x: x - 30, z: z + 30 })

      await battle.runUntil('the new front is formed', 120, () => battle.units(Blue).every((own) => battle.halted(own)))
      await battle.run(20)
      await battle.shot('frontage')

      battle.key(join)
      battle.expect('join leaves one unit', battle.units(Blue).length === 1, `${battle.units(Blue).length} units`)

      battle.clickAction('split')
      battle.expect('the split button splits', battle.units(Blue).length === 2, `${battle.units(Blue).length} units`)
      battle.clickAction('join')
      battle.expect('the join button joins', battle.units(Blue).length === 1, `${battle.units(Blue).length} units`)
      battle.expect('no soldier is lost reorganizing', battle.strength()[Blue] === blue)

      await battle.run(20)
      await battle.shot('join')

      battle.attack(enemy)

      battle.key(follow)
      await battle.run(5)
      const before = battle.settledView()
      await battle.run(5)
      const after = battle.settledView()
      const { x: unitX, z: unitZ } = battle.center(battle.units(Blue)[0])
      const offset = Math.hypot(after.x - unitX, after.z - unitZ)
      battle.expect('the followed unit moves the camera', Math.hypot(after.x - before.x, after.z - before.z) > 5)
      battle.expect('the camera stays on the followed unit', offset < 10, `${offset.toFixed(1)} m away`)

      battle.key(pan)
      const free = battle.settledView()
      await battle.run(5)
      const later = battle.settledView()
      battle.expect('panning ends following', Math.hypot(later.x - free.x, later.z - free.z) < 0.01)

      battle.clickAction('follow')
      const again = battle.settledView()
      battle.expect('the follow button follows', Math.hypot(again.x - later.x, again.z - later.z) > 0.01)

      await battle.runUntil('the attack order is carried out', 200, () => battle.strength()[Red] === 0)
    },
  },
}
