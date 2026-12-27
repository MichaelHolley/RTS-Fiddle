import { describe, expect, test } from 'bun:test'
import { FORMATION_SPACING, UNIT_SPLIT_MIN_SOLDIERS } from '../config'
import { assignSlots, gridLayout, planFrontage, planJoin, planMove, planSplit, slotToWorld } from './formation'
import type { FormationPlan, Point, UnitPose } from './formation'

const ON_FOOT = { files: FORMATION_SPACING, ranks: FORMATION_SPACING }

function pose(unit: number, overrides: Partial<UnitPose> = {}): UnitPose {
  return { unit, x: 0, z: 0, facing: 0, count: 40, files: 10, spacing: ON_FOOT, ranged: false, ...overrides }
}

/** Where the plan's soldiers stand in the world, rank by rank from the front. */
function ranksInWorld({ layout, center, facing }: FormationPlan): Point[][] {
  return layout.rows.map((row) => row.map((slot) => slotToWorld(center, facing, slot, { x: 0, z: 0 })))
}

function soldierCount(plan: FormationPlan): number {
  return plan.layout.rows.flat().length
}

/** Metres between the closest two soldiers of different plans. */
function closestApproach(plans: readonly FormationPlan[]): number {
  const blocks = plans.map((plan) => ranksInWorld(plan).flat())

  let closest = Infinity
  blocks.forEach((block, i) => {
    for (const other of blocks.slice(i + 1)) {
      for (const a of block) for (const b of other) closest = Math.min(closest, Math.hypot(a.x - b.x, a.z - b.z))
    }
  })

  return closest
}

describe('move order', () => {
  test('slides the selection to the click and keeps its arrangement', () => {
    const units = [pose(1, { x: -10, z: 5, facing: 1 }), pose(2, { x: 30, z: -15, facing: 2, count: 25, files: 5 })]
    const plans = planMove({ x: 100, z: 200 }, units)

    expect(plans.map((plan) => plan.center)).toEqual([
      { x: 80, z: 210 },
      { x: 120, z: 190 },
    ])
    expect(plans.map((plan) => plan.facing)).toEqual([1, 2])
    expect(plans.map((plan) => plan.layout.rows[0].length)).toEqual([10, 5])
    expect(plans.map(soldierCount)).toEqual([40, 25])
  })
})

describe('frontage order', () => {
  const army = [
    pose(1, { x: -20, ranged: true, count: 50 }),
    pose(2, { x: 20, ranged: true, count: 50 }),
    pose(3, { x: -20, z: -10 }),
    pose(4, { x: 20, z: -10, count: 13 }),
    pose(5, { x: 40, z: -10 }),
  ]

  test('puts the front rank on the drag line, facing left of the drag', () => {
    const [plan] = planFrontage({ x: 0, z: 50 }, { x: 30, z: 50 }, [pose(1)])
    const [front, second] = ranksInWorld(plan)

    for (const soldier of front) expect(soldier.z).toBeCloseTo(50)
    expect(front[0].x).toBeCloseTo(0, 0)
    expect(front.at(-1)!.x).toBeCloseTo(30, 0)

    // The drag direction (+x) is the unit's right, so it faces -z and the second rank stands on the +z side.
    expect(Math.cos(plan.facing)).toBeCloseTo(-1)
    expect(second[0].z).toBeCloseTo(50 + FORMATION_SPACING)
  })

  test('places every ranged soldier behind every melee soldier', () => {
    const plans = planFrontage({ x: 0, z: 0 }, { x: 80, z: 0 }, army)
    const depths = (ranged: boolean): number[] =>
      plans
        .filter((plan) => army.find(({ unit }) => unit === plan.unit)!.ranged === ranged)
        .flatMap((plan) => ranksInWorld(plan).flat())
        .map((soldier) => soldier.z)

    expect(Math.min(...depths(true))).toBeGreaterThan(Math.max(...depths(false)))
  })

  test.each([1, 15, 40, 80, 200])('fits every soldier without units overlapping on a %d m drag', (length) => {
    const angle = 0.7
    const end = { x: Math.cos(angle) * length, z: Math.sin(angle) * length }
    const plans = planFrontage({ x: 0, z: 0 }, end, army)

    const planned = plans.map((plan) => [plan.unit, soldierCount(plan)]).sort(([a], [b]) => a - b)
    expect(planned).toEqual(army.map(({ unit, count }) => [unit, count]))
    expect(closestApproach(plans)).toBeGreaterThanOrEqual(FORMATION_SPACING)
  })
})

describe('split', () => {
  test('keeps every soldier and stands both halves on the original front rank, at any size', () => {
    for (let count = UNIT_SPLIT_MIN_SOLDIERS; count <= 60; count++) {
      for (const files of [1, 4, 7, count]) {
        const unit = pose(1, { count, files })
        const front = ranksInWorld({ layout: gridLayout(count, files), center: unit, facing: unit.facing })[0][0].z
        const halves = planSplit(unit)

        expect(halves.map(soldierCount)).toEqual([Math.ceil(count / 2), Math.floor(count / 2)])
        for (const half of halves) expect(ranksInWorld(half)[0][0].z).toBeCloseTo(front)
        expect(closestApproach(halves)).toBeGreaterThanOrEqual(FORMATION_SPACING)
      }
    }
  })
})

describe('join', () => {
  test('keeps every soldier in one block at the soldier-weighted center', () => {
    const plan = planJoin([pose(1, { x: 0, count: 30, facing: 1 }), pose(2, { x: 40, count: 10, files: 5, facing: 2 })])

    expect(soldierCount(plan)).toBe(40)
    expect(plan.layout.rows[0].length).toBe(15)
    expect(plan.center).toEqual({ x: 10, z: 0 })
    expect(plan.facing).toBe(1)
  })
})

describe('slot assignment', () => {
  const facing = 0.7
  const layout = gridLayout(37, 10)
  const slots = layout.rows.flat()

  test('gives every soldier a slot of its own', () => {
    const crowd = slots.map((_, eid) => ({ eid, x: (eid * 7) % 11, z: (eid * 5) % 13 }))
    const assigned = assignSlots(crowd, layout, facing)

    expect(assigned.size).toBe(slots.length)
    expect(new Set(assigned.values())).toEqual(new Set(slots))
  })

  test('leaves soldiers already in formation where they are', () => {
    const formed = slots.map((slot, eid) => ({ eid, ...slotToWorld({ x: 5, z: -3 }, facing, slot, { x: 0, z: 0 }) }))
    const assigned = assignSlots(formed, layout, facing)

    slots.forEach((slot, eid) => expect(assigned.get(eid)).toBe(slot))
  })
})
