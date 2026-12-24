import { expect, test } from 'bun:test'
import { Transform, World } from '@dylanebert/shallot'
import { createChecks } from '../sim/checks'
import { BattleSetup, startingSoldiers } from './battleSetup'
import { CombatPlugin } from './combat/combat'
import { FactionId, FIELD, OBSTACLE_GAP, PROP_TYPES, PropId, UnitTypeId } from './config'
import { createObstacleField, obstacleAt, placeObstacle } from './terrain/collision'
import { localToWorld } from './terrain/layout'
import { Obstacles } from './terrain/obstacles'
import { AnimationSystem } from './units/animation'
import { AttackOrder, Combatant, Soldier, Unit } from './units/components'
import { spawnArmy } from './units/spawn'
import { UnitsPlugin } from './units/units'

const UNITS = [Unit]
const SOLDIERS = [Soldier]

const ARMY = [UnitTypeId.Vanguard, UnitTypeId.Vanguard, UnitTypeId.Trooper, UnitTypeId.Trooper]
/** One unit of each role, since the replay test plays three battles. */
const SMALL_ARMY = [UnitTypeId.Vanguard, UnitTypeId.Trooper]

/** Long enough for the armies to cross the map and lose soldiers to both fire and melee. */
const REPLAY_TICKS = 4000
/** Far more than a battle needs; reaching it means the armies never fought it out. */
const MAX_SECONDS = 300
/** Enough to march through a field, and for the check on soldiers that never reach their slot. */
const MARCH_SECONDS = 70
const TICKS_PER_SECOND = 60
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
    world.add(unit, AttackOrder, { target: red[i] })
    world.add(red[i], AttackOrder, { target: unit })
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

test(
  'a unit marches along rows of solar panels without leaving anyone behind',
  () => {
    const { radius, halfLength = 0 } = PROP_TYPES[PropId.SolarPanel].solid!
    const step = (halfLength + radius) * 2 + FIELD.panelGap

    // Askew by the angles at which the panel beside a soldier blocks its way round the next one.
    for (const askew of [0.24, 0.26, 0.28, 0.3, 0.32]) {
      const world = startBattle(1, [UnitTypeId.Trooper])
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
      const check = createChecks(world, (rule, detail) => problems.push(`${askew} askew, ${rule}: ${detail}`))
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
