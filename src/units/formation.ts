import { FORMATION_SPACING, UNIT_GAP, UNIT_LINE_GAP, UNIT_MIN_FILES, UNIT_WRAP_FILES } from '../config'
import type { Spacing } from '../config'

const ON_FOOT: Spacing = { files: FORMATION_SPACING, ranks: FORMATION_SPACING }

export interface Point {
  x: number
  z: number
}

/** Slot position in formation space: `x` to the right, `z` forward. */
export interface SlotOffset {
  x: number
  z: number
}

export interface GridLayout {
  /** Ranks ordered front to back, each ordered left to right. */
  rows: SlotOffset[][]
}

export interface FormationPlan {
  layout: GridLayout
  center: Point
  facing: number
}

export interface UnitPlan extends FormationPlan {
  unit: number
}

/** A unit as order planning sees it: its current center and facing, soldier count, front-rank width, spacing and role. */
export interface UnitPose extends Point {
  unit: number
  facing: number
  count: number
  files: number
  spacing: Spacing
  ranged: boolean
}

export interface Placed extends Point {
  eid: number
}

export interface Footprint {
  halfWidth: number
  front: number
  back: number
}

export function gridLayout(count: number, files: number, spacing = ON_FOOT): GridLayout {
  const rowCount = Math.ceil(count / files)

  const rows = Array.from({ length: rowCount }, (_, r) => {
    const inRow = Math.min(files, count - r * files)
    const z = ((rowCount - 1) / 2 - r) * spacing.ranks
    return Array.from({ length: inRow }, (_, c) => ({ x: (c - (inRow - 1) / 2) * spacing.files, z }))
  })
  return { rows }
}

/** Formation-space rectangle around a block of `files` by `ranks` slots, padded by half a slot. */
export function footprint(files: number, ranks: number, spacing = ON_FOOT): Footprint {
  const halfWidth = (files * spacing.files) / 2
  const front = (ranks * spacing.ranks) / 2
  return { halfWidth, front, back: -front }
}

/**
 * Right-click: the selection slides to `destination` without turning, so each unit keeps its facing, its frontage and
 * its place relative to the others. The selection's center lands on `destination`.
 */
export function planMove(destination: Point, units: readonly UnitPose[]): UnitPlan[] {
  const cx = units.reduce((sum, unit) => sum + unit.x, 0) / units.length
  const cz = units.reduce((sum, unit) => sum + unit.z, 0) / units.length

  return units.map((unit) => ({
    unit: unit.unit,
    layout: gridLayout(unit.count, unit.files, unit.spacing),
    center: { x: destination.x + unit.x - cx, z: destination.z + unit.z - cz },
    facing: unit.facing,
  }))
}

/**
 * Total War right-drag: the line from `start` to `end` is the front rank. Melee units form the front lines and ranged
 * units the lines behind them, `UNIT_LINE_GAP` apart. A line holds as many units as fit the drag at `UNIT_WRAP_FILES`
 * each; the rest wrap into further lines, balanced so line sizes differ by at most one unit. Units furthest forward
 * along the new facing take the front lines, and each line shares the drag length by soldier count in the units'
 * current left-to-right order. The drag direction becomes the units' right, so a left-to-right drag on screen faces
 * away from the camera and a right-to-left drag faces toward it.
 */
export function planFrontage(start: Point, end: Point, units: readonly UnitPose[]): UnitPlan[] {
  const dx = end.x - start.x
  const dz = end.z - start.z
  const length = Math.hypot(dx, dz)
  const ux = length > 0 ? dx / length : 1
  const uz = length > 0 ? dz / length : 0

  const facing = Math.atan2(uz, -ux)
  const forwardX = Math.sin(facing)
  const forwardZ = Math.cos(facing)

  const along = (unit: UnitPose): number => (unit.x - start.x) * ux + (unit.z - start.z) * uz
  const ahead = (unit: UnitPose): number => (unit.x - start.x) * forwardX + (unit.z - start.z) * forwardZ

  const roles = [units.filter((unit) => !unit.ranged), units.filter((unit) => unit.ranged)].filter(
    (role) => role.length > 0,
  )
  const lines = roles.flatMap((role) =>
    wrapLines(
      [...role].sort((a, b) => ahead(b) - ahead(a)),
      length,
    ),
  )

  const plans: UnitPlan[] = []
  let depth = 0
  for (const line of lines) {
    const ordered = line.sort((a, b) => along(a) - along(b))
    const soldiers = ordered.reduce((sum, unit) => sum + unit.count, 0)
    const available = Math.max(length - UNIT_GAP * (ordered.length - 1), 0)

    const shaped = ordered.map((unit) => {
      const share = (available * unit.count) / soldiers
      const minFiles = Math.min(UNIT_MIN_FILES, unit.count)
      const { spacing } = unit
      const files = Math.min(Math.max(Math.round(share / spacing.files) + 1, minFiles), unit.count)
      const width = Math.max(share, widthBeyondSoldier(files, spacing))
      return { unit, layout: gridLayout(unit.count, files, spacing), width }
    })

    const used = shaped.reduce((sum, { width }) => sum + width, 0) + UNIT_GAP * (shaped.length - 1)

    let cursor = (length - used) / 2
    let lineDepth = 0
    for (const { unit, layout, width } of shaped) {
      const middle = cursor + width / 2
      cursor += width + UNIT_GAP

      const back = depth + ((layout.rows.length - 1) * unit.spacing.ranks) / 2
      lineDepth = Math.max(lineDepth, layout.rows.length * unit.spacing.ranks)

      plans.push({
        unit: unit.unit,
        layout,
        center: { x: start.x + ux * middle - forwardX * back, z: start.z + uz * middle - forwardZ * back },
        facing,
      })
    }

    depth += lineDepth + UNIT_LINE_GAP
  }

  return plans
}

/** Metres a front rank is wider than one soldier on foot, whom `UNIT_GAP` leaves room for. */
export function widthBeyondSoldier(files: number, spacing: Spacing): number {
  return files * spacing.files - FORMATION_SPACING
}

/** The same from the front rank to the rear one. */
export function depthBeyondSoldier(ranks: number, spacing: Spacing): number {
  return ranks * spacing.ranks - FORMATION_SPACING
}

/** Chunks `units`, front to back, into as few lines as fit `length` with each unit at least `UNIT_WRAP_FILES` wide. */
function wrapLines(units: readonly UnitPose[], length: number): UnitPose[][] {
  const widest = Math.max(
    ...units.map((unit) => widthBeyondSoldier(Math.min(UNIT_WRAP_FILES, unit.count), unit.spacing)),
  )
  const perLine = Math.max(Math.floor((length + UNIT_GAP) / (widest + UNIT_GAP)), 1)
  const lineCount = Math.ceil(units.length / perLine)

  const lines: UnitPose[][] = []
  let next = 0
  for (let i = 0; i < lineCount; i++) {
    const size = Math.floor(units.length / lineCount) + (i < units.length % lineCount ? 1 : 0)
    lines.push(units.slice(next, next + size))
    next += size
  }

  return lines
}

/** World position of a formation slot: forward is `(sin, cos)` of `facing`, right is `forward x up`. */
export function slotToWorld(center: Point, facing: number, offset: SlotOffset, out: Point): Point {
  const sin = Math.sin(facing)
  const cos = Math.cos(facing)

  out.x = center.x - offset.x * cos + offset.z * sin
  out.z = center.z + offset.x * sin + offset.z * cos
  return out
}

/** Fills ranks front to back with the most forward soldiers, ordered left to right, to minimize crossing paths. */
export function assignSlots(soldiers: readonly Placed[], layout: GridLayout, facing: number): Map<number, SlotOffset> {
  const sin = Math.sin(facing)
  const cos = Math.cos(facing)

  const lateral = (soldier: Placed): number => -soldier.x * cos + soldier.z * sin
  const forward = (soldier: Placed): number => soldier.x * sin + soldier.z * cos

  const byForward = [...soldiers].sort((a, b) => forward(b) - forward(a))
  const assignments = new Map<number, SlotOffset>()
  let start = 0
  for (const row of layout.rows) {
    const rowSoldiers = byForward.slice(start, start + row.length).sort((a, b) => lateral(a) - lateral(b))
    rowSoldiers.forEach((soldier, i) => assignments.set(soldier.eid, row[i]))
    start += row.length
  }

  return assignments
}

/** Splits a unit into a left and a right half standing side by side on its current front rank, keeping its facing. */
export function planSplit(unit: UnitPose): [FormationPlan, FormationPlan] {
  const leftCount = Math.ceil(unit.count / 2)
  const rightCount = unit.count - leftCount
  const leftFiles = Math.min(Math.ceil(unit.files / 2), leftCount)
  const rightFiles = Math.min(Math.max(unit.files - leftFiles, 1), rightCount)

  const { spacing } = unit
  const leftWidth = widthBeyondSoldier(leftFiles, spacing)
  const rightWidth = widthBeyondSoldier(rightFiles, spacing)
  const halfSpan = (leftWidth + rightWidth + UNIT_GAP) / 2

  const front = ((Math.ceil(unit.count / unit.files) - 1) * spacing.ranks) / 2
  const half = (count: number, files: number, x: number): FormationPlan => {
    const layout = gridLayout(count, files, spacing)
    const back = ((layout.rows.length - 1) * spacing.ranks) / 2
    const center = slotToWorld(unit, unit.facing, { x, z: front - back }, { x: 0, z: 0 })
    return { layout, center, facing: unit.facing }
  }

  return [half(leftCount, leftFiles, leftWidth / 2 - halfSpan), half(rightCount, rightFiles, halfSpan - rightWidth / 2)]
}

/** Joins units into one block at their soldier-weighted center, as wide as their fronts combined, facing like the first. */
export function planJoin(units: readonly UnitPose[]): FormationPlan {
  const count = units.reduce((sum, unit) => sum + unit.count, 0)
  const files = Math.min(
    units.reduce((sum, unit) => sum + unit.files, 0),
    count,
  )

  const center = { x: 0, z: 0 }
  for (const unit of units) {
    center.x += (unit.x * unit.count) / count
    center.z += (unit.z * unit.count) / count
  }

  return { layout: gridLayout(count, files, units[0].spacing), center, facing: units[0].facing }
}
