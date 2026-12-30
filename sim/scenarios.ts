import { Transform } from '@dylanebert/shallot'
import { Artillery } from '../src/combat/artillery'
import { ARTILLERY, FactionId, FormationId, FORMATIONS, KEYS, SiteId, UnitTypeId } from '../src/config'
import type { BattleSetup } from '../src/battleSetup'
import { findObstacles } from '../src/terrain/collision'
import { isInSight } from '../src/input/commander'
import { selectedUnits } from '../src/input/selection'
import { coursePoint } from '../src/terrain/course'
import { crossingPoint, isOnCrossing } from '../src/terrain/crossings'
import type { Crossing } from '../src/terrain/crossings'
import { deckHeight } from '../src/terrain/deck'
import { Terrain } from '../src/terrain/heightmap'
import { Layout } from '../src/terrain/layout'
import { Obstacles } from '../src/terrain/obstacles'
import { AttackOrder } from '../src/units/components'
import type { Point } from '../src/units/formation'
import { formationOf } from '../src/units/heldFormation'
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

/** Metres from the middle of a ford or bridge where a unit forms up to cross it, and forms up again behind it. */
const CROSSING_APPROACH = 45
/** Metres a frontage drag spans, for about the starting width of a unit. */
const CROSSING_FRONTAGE = 13.5
/** Metres from the camera that show a whole ford or bridge with the unit on it. */
const CROSSING_VIEW = 70

/** Forms a unit up square to a ford or bridge and marches it across. */
async function marchAcross(battle: Battle, unit: number, over: Crossing, label: string): Promise<void> {
  const { bridge, dirX, dirZ } = over
  battle.select([unit])

  for (const along of [-CROSSING_APPROACH, CROSSING_APPROACH]) {
    const half = CROSSING_FRONTAGE / 2
    battle.dragFrontage(crossingPoint(over, along, -half), crossingPoint(over, along, half))

    if (along > 0) {
      const toMiddle = (): number => {
        const { x, z } = battle.center(unit)
        return (over.x - x) * dirX + (over.z - z) * dirZ
      }
      await battle.runUntil(`the unit reaches the ${label}`, 60, () => toMiddle() <= 0)
      if (bridge) expectOnDeck(battle, unit, over)
      await battle.shot(label, { at: over, distance: CROSSING_VIEW })
    }

    await battle.runUntil(`the march over the ${label} arrives`, 240, () => battle.halted(unit))
    await battle.run(20)
  }
}

/** The whole unit fits on the bridge, so nobody may be left wading beside or under it. */
function expectOnDeck(battle: Battle, unit: number, bridge: Crossing): void {
  const { decks } = battle.world.resource(Terrain)
  const { translation } = battle.world.storage(Transform)

  const wading = battle.soldiers(unit).filter((eid) => {
    const [x, z] = [translation.x.get(eid), translation.z.get(eid)]
    return !isOnCrossing(bridge, x, z) || translation.y.get(eid) < deckHeight(decks, x, z) - 0.1
  })
  battle.expect('the whole unit walks on the bridge', wading.length === 0, `${wading.length} soldiers do not`)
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
      'Two units march through the outpost, halt among its buildings and cross the river, a ford and a bridge, on maps that have them',
    armies: { [Blue]: [Vanguard, Trooper], [Red]: [] },
    async play(battle) {
      const units = battle.units()
      const { sites, river, crossings } = battle.world.resource(Layout)

      const outpost = sites.find(({ type }) => type === SiteId.Outpost)
      if (outpost) {
        const { x, z, radius } = outpost
        await crossing(battle, units, { x: x - radius - 15, z }, { x: x + radius + 15, z }, 'outpost')
        await marchTo(battle, units, { x, z }, 120)
        await battle.run(20)
        await battle.shot('garrison')
      }

      if (river) await crossing(battle, units, coursePoint(river, 0, -40), coursePoint(river, 0, 40), 'river')

      const ford = crossings.find(({ bridge }) => !bridge)
      if (ford) await marchAcross(battle, units[1], ford, 'ford')
      const bridge = crossings.find(({ bridge: bridged }) => bridged)
      if (bridge) await marchAcross(battle, units[1], bridge, 'bridge')
    },
  },

  formations: {
    description: 'Shield wall and turtle by key and by button, on the march, through a split and join, and in a fight',
    armies: { [Blue]: [Vanguard], [Red]: [Trooper] },
    async play(battle) {
      const [unit] = battle.units(Blue)
      const [shieldWall] = KEYS.shieldWall
      const blue = battle.strength()[Blue]
      const formations = (): (string | undefined)[] =>
        battle.units(Blue).map((own) => formationOf(battle.world, own)?.name)
      const expectAll = (what: string, name?: string): void =>
        battle.expect(
          what,
          formations().every((held) => held === name),
          formations().join(', '),
        )

      battle.select([unit])
      battle.key(shieldWall)
      expectAll('the key forms a shield wall', FORMATIONS[FormationId.ShieldWall].name)
      await battle.run(20)
      await battle.shot('shield-wall', { at: battle.center(unit), distance: 22 })

      battle.clickAction('turtle')
      expectAll('the button forms a turtle', FORMATIONS[FormationId.Turtle].name)
      await battle.run(20)
      await battle.shot('turtle', { at: battle.center(unit), distance: 22 })

      battle.clickAction('split')
      expectAll('both halves stay in formation', FORMATIONS[FormationId.Turtle].name)
      battle.select(battle.units(Blue))
      battle.clickAction('join')
      expectAll('the joined unit stays in formation', FORMATIONS[FormationId.Turtle].name)
      battle.expect('no soldier is lost reorganizing', battle.strength()[Blue] === blue)

      const { x, z } = battle.center(unit)
      await marchTo(battle, battle.units(Blue), { x: x + 40, z }, 60)
      await battle.run(20)
      await battle.shot('marched', { at: battle.center(battle.units(Blue)[0]), distance: 22 })

      battle.clickAction('turtle')
      expectAll('the button ends the turtle')
      battle.clickAction('shieldWall')
      await battle.fight(300)
    },
  },

  artillery: {
    description: 'Each side in turn is selected, aims its artillery and calls a strike on the other',
    armies: { [Blue]: [Trooper], [Red]: [Trooper, Vanguard] },
    async play(battle) {
      const { world } = battle
      const [artillery] = KEYS.artillery
      const [cancel] = KEYS.cancel
      const [switchSide] = KEYS.switchSide
      const [blue] = battle.units(Blue)
      const [red] = battle.units(Red)
      const state = world.resource(Artillery)
      const selected = (): string => selectedUnits(world).join(',')

      battle.clickUnit(red)
      battle.expect('the other side cannot be selected', selected() === '')
      battle.clickUnit(blue)
      battle.expect('the commanded side can be selected', selected() === String(blue))

      // Looks there first: the crosshair needs a frame to catch up with a camera that jumps.
      battle.look(battle.center(red), 60)
      battle.key(artillery)
      battle.expect('the key starts aiming', state.aiming)
      await battle.shot('aim', { at: battle.center(red), distance: 60 })
      battle.move(battle.center(red))
      battle.expect('a right-click only stops aiming', !state.aiming && battle.halted(blue))
      battle.key(artillery)
      battle.key(cancel)
      battle.expect('the cancel key stops aiming', !state.aiming)

      const before = battle.strength()
      battle.strike(battle.center(red))
      battle.expect('the strike is called', state.batteries[Blue].target !== null && !state.aiming)
      battle.expect('the click that calls it keeps the selection', selected() === String(blue))
      battle.key(artillery)
      battle.expect('it cannot be aimed again at once', !state.aiming)

      await battle.run(2.9)
      await battle.shot('falling', { at: battle.center(red), distance: 60 })
      await battle.runUntil('the shell lands', 5, () => state.batteries[Blue].target === null)
      await battle.shot('landed', { at: battle.center(red), distance: 60 })
      const after = battle.strength()
      battle.expect('it kills enemies only', after[Red] < before[Red] && after[Blue] === before[Blue])

      battle.key(switchSide)
      battle.expect('switching sides clears the selection', selected() === '')
      battle.clickUnit(blue)
      battle.expect('the side left behind cannot be selected', selected() === '')
      battle.strike(battle.center(blue))
      battle.expect('each side has a cooldown of its own', state.batteries[Red].target !== null)
      await battle.run(6)
      battle.expect('it hits the other side', battle.strength()[Blue] < before[Blue])

      await battle.run(ARTILLERY.cooldown)
      battle.key(artillery)
      battle.expect('it is ready again after its cooldown', state.aiming)
    },
  },

  orders: {
    description:
      'Click selection, split and join by key and by button, a frontage drag, an attack out of the fog of war and the follow camera',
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

      const attacking = (): boolean => battle.units(Blue).some((own) => battle.world.has(own, AttackOrder))
      battle.expect('the far enemy is hidden', !isInSight(battle.world, enemy))
      battle.attack(enemy)
      battle.expect('a click on a hidden enemy is a move', !attacking() && !battle.halted(battle.units(Blue)[0]))

      await battle.runUntil('the enemy comes in sight', 120, () => isInSight(battle.world, enemy))
      await battle.shot('spotted')
      battle.attack(enemy)
      battle.expect('a click on an enemy in sight is an attack', attacking())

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
