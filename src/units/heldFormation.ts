import type { World } from '@dylanebert/shallot'
import { FORMATIONS, UNIT_TYPES } from '../config'
import type { FormationId, FormationType, Spacing, UnitTypeId } from '../config'
import { HeldFormation, Soldier, Unit } from './components'

/** The formation a unit holds, or undefined in its usual open order. */
export function formationOf(world: World, unit: number): FormationType | undefined {
  if (!world.has(unit, HeldFormation)) return undefined
  return FORMATIONS[world.storage(HeldFormation).type.get(unit) as FormationId]
}

/** Metres between a unit's files and ranks right now. */
export function spacingOf(world: World, unit: number): Spacing {
  const { body } = UNIT_TYPES[world.storage(Unit).type.get(unit) as UnitTypeId]
  return formationOf(world, unit)?.spacing ?? body.spacing
}

/**
 * Which way a soldier of a formation with a roof covers, as radians from the unit's facing, or null for those inside
 * the block, who hold up the roof.
 */
function edgeTurn(world: World, soldier: number, unit: number, { spacing }: FormationType): number | null {
  const { files, ranks } = world.storage(Unit)
  const { slotX, slotZ } = world.storage(Soldier)

  // In files to the right and ranks to the front of the middle of the block.
  const file = slotX.get(soldier) / spacing.files
  const rank = slotZ.get(soldier) / spacing.ranks
  const lastFile = (files.get(unit) - 1) / 2
  const lastRank = (ranks.get(unit) - 1) / 2

  if (rank > lastRank - 0.5) return 0
  // Right is `forward x up`, which lowers the heading.
  if (Math.abs(file) > lastFile - 0.5) return (-Math.sign(file) * Math.PI) / 2
  return rank < -lastRank + 0.5 ? Math.PI : null
}

/** Where a soldier in its slot looks while the unit stands. */
export function slotHeading(world: World, soldier: number, unit: number): number {
  const facing = world.storage(Unit).facing.get(unit)
  const formation = formationOf(world, unit)
  return formation?.roof ? facing + (edgeTurn(world, soldier, unit, formation) ?? 0) : facing
}

/** Whether a soldier holds its shield overhead. */
export function holdsRoof(world: World, soldier: number, unit: number): boolean {
  const formation = formationOf(world, unit)
  return formation?.roof === true && edgeTurn(world, soldier, unit, formation) === null
}
