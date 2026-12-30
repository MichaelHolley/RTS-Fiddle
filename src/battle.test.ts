import { expect, test } from 'bun:test'
import { Transform, World } from '@dylanebert/shallot'
import { createChecks } from '../sim/checks'
import { BattleSetup, startingSoldiers } from './battleSetup'
import { hurtAround } from './combat/blast'
import { CombatPlugin } from './combat/combat'
import { pastShields } from './combat/shields'
import { canSee, refreshSight, Sight } from './combat/sight'
import {
  FactionId,
  FIELD,
  FormationId,
  FORMATIONS,
  OBSTACLE_GAP,
  PROP_TYPES,
  PropId,
  SIGHT,
  TERRAIN,
  UNIT_TYPES,
  UnitTypeId,
} from './config'
import { orderAttack } from './input/commands'
import { setFormation } from './input/formations'
import { createObstacleField, obstacleAt, placeObstacle } from './terrain/collision'
import { alongCourse, coursePoint } from './terrain/course'
import { crossingDistance, crossingPoint, isOnCrossing } from './terrain/crossings'
import type { Crossing } from './terrain/crossings'
import { deckHeight } from './terrain/deck'
import { Terrain } from './terrain/heightmap'
import { Layout, localToWorld } from './terrain/layout'
import { Obstacles } from './terrain/obstacles'
import { pointsOnMap } from './terrain/routes'
import { AnimationSystem } from './units/animation'
import { AttackOrder, Combatant, Soldier, Unit } from './units/components'
import { slotToWorld } from './units/formation'
import { spawnArmy } from './units/spawn'
import { UnitsPlugin } from './units/units'

const UNITS = [Unit]
const SOLDIERS = [Soldier]

const ARMY = [UnitTypeId.Vanguard, UnitTypeId.Vanguard, UnitTypeId.Trooper, UnitTypeId.Outrider, UnitTypeId.Colossus]
/** One unit of each role, since the replay test plays three battles. */
const SMALL_ARMY = [UnitTypeId.Vanguard, UnitTypeId.Trooper]

/** Long enough for the armies to cross the map and lose soldiers to both fire and melee. */
const REPLAY_TICKS = 4000
/** Far more than a battle needs; reaching it means the armies never fought it out. */
const MAX_SECONDS = 300
/** Enough to march through a field, and for the check on soldiers that never reach their slot. */
const MARCH_SECONDS = 70
const TICKS_PER_SECOND = 60
/** Enough for a unit to change its spacing. */
const FORM_UP_SECONDS = 20
/** Maps with water, ice and lava rivers; most of them have a bridge as well. */
const RIVER_SEEDS = [2, 3, 5, 6, 7]
/** Metres a unit marches over the river, enough to form up on either side. */
const CROSSING_DISTANCE = 80
/** Bun's default 5 seconds is tight for whole battles on a slow machine. */
const TIMEOUT_MS = 30_000

/** Runs the game's own fixed systems without a GPU; animation is left out because it needs loaded models. */
function startBattle(seed: number, army: readonly UnitTypeId[]): World {
  const world = new World()
  Object.assign(world.resource(BattleSetup), { seed, armies: { [FactionId.Blue]: army, [FactionId.Red]: army } })

  for (const system of [...(UnitsPlugin.systems ?? []), ...(CombatPlugin.systems ?? [])]) {
    if (system.group === 'fixed' && system !== AnimationSystem) world.addSystem(system)
  }

  for (const faction of Object.values(FactionId)) spawnArmy(world, faction)
  return world
}

/** Orders each unit to attack its counterpart in the other army. */
function chargeEachOther(world: World): void {
  const { faction } = world.storage(Unit)
  const units = Array.from(world.query(UNITS))
  const blue = units.filter((unit) => faction.get(unit) === FactionId.Blue)
  const red = units.filter((unit) => faction.get(unit) === FactionId.Red)

  blue.forEach((unit, i) => {
    orderAttack(world, [unit], red[i])
    orderAttack(world, [red[i]], unit)
  })
}

function runTicks(world: World, ticks: number): void {
  for (let tick = 0; tick < ticks; tick++) world.tick()
}

/** Every living soldier's unit, position and health. */
function battleState(world: World): number[][] {
  const { translation } = world.storage(Transform)
  const { health } = world.storage(Combatant)
  const { unit } = world.storage(Soldier)

  return Array.from(world.query(SOLDIERS), (eid) => [
    eid,
    unit.get(eid),
    translation.x.get(eid),
    translation.y.get(eid),
    translation.z.get(eid),
    health.get(eid),
  ])
}

test(
  'a battle stays valid until half its units are destroyed',
  () => {
    const world = startBattle(1, ARMY)
    const unitCount = (): number => Array.from(world.query(UNITS)).length
    const unitsAtStart = unitCount()

    let alive = battleState(world).length
    expect(alive).toBe(startingSoldiers(world))
    chargeEachOther(world)

    const problems: string[] = []
    const check = createChecks(world, (rule, detail) => problems.push(`${rule}: ${detail}`))
    for (let second = 1; second <= MAX_SECONDS && unitCount() > unitsAtStart / 2; second++) {
      runTicks(world, TICKS_PER_SECOND)
      check(second)
      expect(problems).toEqual([])

      const now = battleState(world).length
      expect(now).toBeLessThanOrEqual(alive)
      alive = now
    }

    expect(unitCount()).toBeLessThanOrEqual(unitsAtStart / 2)
  },
  TIMEOUT_MS,
)

test(
  'a seed replays the same battle, and another seed plays out differently',
  () => {
    const play = (seed: number): number[][] => {
      const world = startBattle(seed, SMALL_ARMY)
      chargeEachOther(world)
      runTicks(world, REPLAY_TICKS)
      return battleState(world)
    }

    const first = play(1)
    expect(first.length).toBeLessThan(startingSoldiers(startBattle(1, SMALL_ARMY)))
    expect(play(1)).toEqual(first)
    expect(play(2)).not.toEqual(first)
  },
  TIMEOUT_MS,
)

/** Puts a halted unit and all its soldiers somewhere else. */
function moveUnit(world: World, unit: number, x: number, z: number): void {
  const { center, destination } = world.storage(Unit)
  const { unit: owner } = world.storage(Soldier)
  const { translation } = world.storage(Transform)
  const [dx, dz] = [x - center.x.get(unit), z - center.z.get(unit)]

  for (const { x: xs, z: zs } of [center, destination]) {
    xs.set(unit, x)
    zs.set(unit, z)
  }
  for (const eid of world.query(SOLDIERS)) {
    if (owner.get(eid) !== unit) continue
    translation.x.set(eid, translation.x.get(eid) + dx)
    translation.y.set(eid, 0)
    translation.z.set(eid, translation.z.get(eid) + dz)
  }
}

test('hills and distance hide a unit, which is neither shot at nor chased past where it was last seen', () => {
  const { sight, ranged, health } = UNIT_TYPES[UnitTypeId.Trooper]
  const { range } = ranged!

  const startFlat = (distance: number, ridge: number) => {
    const world = startBattle(1, [UnitTypeId.Trooper])
    Object.assign(world.resource(Obstacles), createObstacleField())
    const { faction } = world.storage(Unit)
    const units = Array.from(world.query(UNITS))
    const [blue, red] = Object.values(FactionId).map((id) => units.find((unit) => faction.get(unit) === id)!)

    const map = world.resource(Terrain)
    const middle = (map.columns - 1) / 2
    map.decks.length = 0
    map.heights.fill(0)
    const halfWidth = Math.ceil(SIGHT.cellSize / TERRAIN.cellSize)
    map.heights.fill(ridge, (middle - halfWidth) * map.columns, (middle + halfWidth + 1) * map.columns)

    moveUnit(world, blue, 0, -distance / 2)
    moveUnit(world, red, 0, distance / 2)
    refreshSight(world)
    return { world, blue, red }
  }
  const spots = (distance: number, ridge: number): boolean => {
    const { world, blue, red } = startFlat(distance, ridge)
    const seen = canSee(world, FactionId.Blue, red)
    expect(canSee(world, FactionId.Red, blue)).toBe(seen)
    return seen
  }

  expect(spots(range - 5, 0)).toBe(true)
  expect(spots(range - 5, 20)).toBe(false)
  expect(spots(sight * 1.5, 0)).toBe(false)
  expect(spots(SIGHT.near / 2, 20)).toBe(true)

  const hidden = startFlat(range - 5, 20)
  runTicks(hidden.world, 5 * TICKS_PER_SECOND)
  expect(battleState(hidden.world).every(([, , , , , left]) => left === health)).toBe(true)

  // Spotted and attacked, then gone before the attacker gets there.
  const { world, blue, red } = startFlat(sight - 10, 0)
  const { center } = world.storage(Unit)
  orderAttack(world, [blue], red)
  runTicks(world, 1)
  moveUnit(world, red, 0, 390)
  world.resource(Sight).spotted.clear()
  runTicks(world, (sight / UNIT_TYPES[UnitTypeId.Trooper].speed) * TICKS_PER_SECOND)
  expect(world.has(blue, AttackOrder)).toBe(false)
  expect(center.z.get(blue)).toBeLessThan((sight - 10) / 2)
})

test('a blast hurts enemies less the further away they stand, and spares its own side', () => {
  const { radius, damage } = UNIT_TYPES[UnitTypeId.Colossus].ranged!.blast!
  const world = startBattle(1, [UnitTypeId.Trooper])
  const { center, faction, type } = world.storage(Unit)
  const red = Array.from(world.query(UNITS)).find((unit) => faction.get(unit) === FactionId.Red)!
  const { health } = UNIT_TYPES[type.get(red) as UnitTypeId]
  const [x, z] = [center.x.get(red), center.z.get(red)]

  hurtAround(world, x, z, radius, damage, FactionId.Red)
  expect(battleState(world).every(([, , , , , left]) => left === health)).toBe(true)

  hurtAround(world, x, z, radius, damage, FactionId.Blue)
  const byDistance = battleState(world)
    .map(([, unit, sx, , sz, left]) => ({ unit, left, distance: Math.hypot(sx - x, sz - z) }))
    .toSorted((a, b) => a.distance - b.distance)
  expect(byDistance[0].left).toBeLessThan(health)
  expect(byDistance.every(({ left }, i) => i === 0 || left >= byDistance[i - 1].left)).toBe(true)
  expect(byDistance.every(({ left, distance }) => left < health === distance < radius)).toBe(true)
})

test.each(Object.values(FormationId))(
  'formation %d keeps everyone in place and only covers where it says',
  (formation) => {
    const world = startBattle(1, [UnitTypeId.Vanguard])
    const [unit] = world.query(UNITS)
    const units = world.storage(Unit)
    const { slotX, slotZ, unit: owner } = world.storage(Soldier)
    const { translation } = world.storage(Transform)
    const members = Array.from(world.query(SOLDIERS)).filter((eid) => owner.get(eid) === unit)
    const slots = (): number[][] => members.map((eid) => [slotX.get(eid), slotZ.get(eid)])
    const open = slots()

    setFormation(world, unit, formation)
    const problems: string[] = []
    const check = createChecks(world, (rule, detail) => problems.push(`${rule}: ${detail}`))
    for (let second = 1; second <= FORM_UP_SECONDS; second++) {
      runTicks(world, TICKS_PER_SECOND)
      check(second)
    }
    expect(problems).toEqual([])

    const { spacing, shields } = FORMATIONS[formation]
    expect(Math.max(...slots().map(([x]) => x))).toBeCloseTo(((units.files.get(unit) - 1) / 2) * spacing.files)

    for (const attack of ['melee', 'bolts'] as const) {
      for (const angle of [0, Math.PI / 2, Math.PI]) {
        const from = localToWorld({ x: 0, z: 0 }, units.facing.get(unit) + angle - Math.PI / 2, 10, 0)
        const [x, z] = [translation.x.get(members[0]) + from.x, translation.z.get(members[0]) + from.z]
        const left = angle <= shields.arc ? 1 - shields[attack] : 1
        expect(pastShields(world, members[0], x, z, attack, 1)).toBeCloseTo(left)
      }
    }

    setFormation(world, unit, null)
    slots().forEach(([x, z], i) => {
      expect(x).toBeCloseTo(open[i][0])
      expect(z).toBeCloseTo(open[i][1])
    })
  },
)

test(
  'a unit marches along rows of solar panels without leaving anyone behind',
  () => {
    const { radius, halfLength = 0 } = PROP_TYPES[PropId.SolarPanel].solid!
    const step = (halfLength + radius) * 2 + FIELD.panelGap

    // Askew by the angles at which the panel beside a soldier blocks its way round the next one.
    const angles = [0.24, 0.26, 0.28, 0.3, 0.32]
    // Machines in a pair and a lone, slow one as well as a block of soldiers.
    const marches = [UnitTypeId.Trooper, UnitTypeId.Outrider, UnitTypeId.Colossus].flatMap((type) =>
      angles.map((askew) => ({ type, askew })),
    )
    for (const { type, askew } of marches) {
      const world = startBattle(1, [type])
      const [unit] = world.query(UNITS)
      const { center, destination, facing } = world.storage(Unit)
      const start = { x: center.x.get(unit), z: center.z.get(unit) }
      const ahead = facing.get(unit) - Math.PI / 2

      const panels = createObstacleField()
      for (let row = -5; row <= 5; row++) {
        for (let column = 0; column < 6; column++) {
          const { x, z } = localToWorld(start, ahead + askew, 30 + column * step, row * FIELD.panelRowSpacing)
          placeObstacle(panels, obstacleAt(PropId.SolarPanel, x, z, ahead + askew, 1), OBSTACLE_GAP)
        }
      }
      Object.assign(world.resource(Obstacles), panels)

      const goal = localToWorld(start, ahead, 130, 0)
      destination.x.set(unit, goal.x)
      destination.z.set(unit, goal.z)

      const problems: string[] = []
      const check = createChecks(world, (rule, detail) =>
        problems.push(`${UNIT_TYPES[type].name}, ${askew} askew, ${rule}: ${detail}`),
      )
      for (let second = 1; second <= MARCH_SECONDS; second++) {
        runTicks(world, TICKS_PER_SECOND)
        check(second)
      }

      expect(problems).toEqual([])
      expect(center.x.get(unit)).toBe(destination.x.get(unit))
    }
  },
  TIMEOUT_MS,
)

/** Where the river is farthest from any ford or bridge, as a strip square to it. */
function openRiver(world: World): Crossing {
  const { river, crossings } = world.resource(Layout)
  const farthest = pointsOnMap(river!)
    .filter(({ x, z }) => Math.max(Math.abs(x), Math.abs(z)) < 300)
    .toSorted((a, b) => crossingDistance(crossings, b.x, b.z) - crossingDistance(crossings, a.x, a.z))[0]

  const along = alongCourse(river!, farthest.x, farthest.z)
  const [before, after] = [coursePoint(river!, along - 1, 0), coursePoint(river!, along + 1, 0)]
  const length = Math.hypot(after.x - before.x, after.z - before.z)
  const [dirX, dirZ] = [(before.z - after.z) / length, (after.x - before.x) / length]
  return { ...farthest, bridge: false, dirX, dirZ, halfLength: 0, halfWidth: 0 }
}

/** Marches a formed-up unit straight across and returns the seconds it takes. */
function timeCrossing(world: World, unit: number, crossing: Crossing): number {
  const { center, destination, facing } = world.storage(Unit)
  const { slotX, slotZ } = world.storage(Soldier)
  const { translation } = world.storage(Transform)
  const { decks } = world.resource(Terrain)
  const [from, to] = [-1, 1].map((side) => crossingPoint(crossing, (side * CROSSING_DISTANCE) / 2, 0))

  facing.set(unit, Math.atan2(crossing.dirX, crossing.dirZ))
  center.x.set(unit, from.x)
  center.z.set(unit, from.z)
  destination.x.set(unit, to.x)
  destination.z.set(unit, to.z)
  for (const eid of world.query(SOLDIERS)) {
    const slot = slotToWorld(from, facing.get(unit), { x: slotX.get(eid), z: slotZ.get(eid) }, { x: 0, z: 0 })
    translation.x.set(eid, slot.x)
    translation.z.set(eid, slot.z)
  }

  const problems: string[] = []
  const check = createChecks(world, (rule, detail) => problems.push(`${rule}: ${detail}`))
  let ticks = 0
  while (center.x.get(unit) !== destination.x.get(unit) && ticks < MARCH_SECONDS * TICKS_PER_SECOND) {
    world.tick()
    if (++ticks % TICKS_PER_SECOND !== 0) continue
    check(ticks / TICKS_PER_SECOND)

    if (!crossing.bridge) continue
    for (const eid of world.query(SOLDIERS)) {
      const [x, y, z] = [translation.x.get(eid), translation.y.get(eid), translation.z.get(eid)]
      expect(isOnCrossing(crossing, x, z) ? y : Infinity).toBeGreaterThan(deckHeight(decks, x, z) - 0.5)
    }
  }

  expect(problems).toEqual([])
  expect(center.x.get(unit)).toBe(destination.x.get(unit))
  return ticks / TICKS_PER_SECOND
}

test(
  'a river slows a unit down, a ford less so, and a bridge not at all',
  () => {
    const dry = CROSSING_DISTANCE / UNIT_TYPES[UnitTypeId.Trooper].speed
    let bridges = 0

    for (const seed of RIVER_SEEDS) {
      const world = startBattle(seed, [])
      Object.assign(world.resource(BattleSetup).armies, { [FactionId.Blue]: [UnitTypeId.Trooper] })
      spawnArmy(world, FactionId.Blue)
      Object.assign(world.resource(Obstacles), createObstacleField())

      const [unit] = world.query(UNITS)
      const { crossings } = world.resource(Layout)
      const open = timeCrossing(world, unit, openRiver(world))
      const ford = timeCrossing(
        world,
        unit,
        crossings.find(({ bridge }) => !bridge)!,
      )
      expect(open).toBeGreaterThan(ford)
      expect(ford).toBeGreaterThan(dry + 1 / TICKS_PER_SECOND)

      const bridge = crossings.find((crossing) => crossing.bridge)
      if (!bridge) continue
      expect(timeCrossing(world, unit, bridge)).toBeCloseTo(dry, 1)
      bridges++
    }

    expect(bridges).toBeGreaterThan(0)
  },
  TIMEOUT_MS,
)
