import { Devices, InputPlugin } from '@dylanebert/shallot'
import type { Plugin, Resource, System, World } from '@dylanebert/shallot'
import { isFollowing, toggleFollowing } from '../camera/follow'
import { FormationId, FORMATIONS, KEYS, UNIT_SPLIT_MIN_SOLDIERS, UNIT_TYPES } from '../config'
import { ICONS } from '../ui/pixelArt'
import { CommandPlugin, CommandSystem } from './commands'
import { canForm, isFormed, toggleFormation } from './formations'
import { anyKey } from './keys'
import { canJoin, canSplit, joinSelected, splitSelected } from './reorganize'
import { selectedCount } from './selection'

export interface UnitAction {
  /** Actions of a kind share a row in the action panel. */
  kind: 'Unit' | 'Formation'
  label: string
  icon: string
  keys: readonly string[]
  available(world: World): boolean
  /** What the selection lacks, shown while the action isn't available. */
  requirement: string
  run(world: World): void
  /** For an action that stays on until picked again: whether it is on, which lights up its button. */
  active?(world: World): boolean
}

function formationAction(formation: FormationId, icon: string, keys: readonly string[]): UnitAction {
  const drilled = Object.values(UNIT_TYPES).filter(({ formations }) => formations?.includes(formation))

  return {
    kind: 'Formation',
    label: FORMATIONS[formation].name,
    icon,
    keys,
    available: (world) => canForm(world, formation),
    requirement: `Needs a ${drilled.map(({ name }) => name).join(' or ')} unit`,
    run: (world) => toggleFormation(world, formation),
    active: (world) => isFormed(world, formation),
  }
}

/** What selected units can be told to do. An entry here gets both its hotkey and its button in the action panel. */
export const UNIT_ACTIONS = {
  split: {
    kind: 'Unit',
    label: 'Split',
    icon: ICONS.split,
    keys: KEYS.split,
    available: canSplit,
    requirement: `Needs a unit with at least ${UNIT_SPLIT_MIN_SOLDIERS} soldiers`,
    run: splitSelected,
  },
  join: {
    kind: 'Unit',
    label: 'Join',
    icon: ICONS.join,
    keys: KEYS.join,
    available: canJoin,
    requirement: 'Needs two units of the same type and faction',
    run: joinSelected,
  },
  shieldWall: formationAction(FormationId.ShieldWall, ICONS.shieldWall, KEYS.shieldWall),
  turtle: formationAction(FormationId.Turtle, ICONS.turtle, KEYS.turtle),
  follow: {
    kind: 'Unit',
    label: 'Follow',
    icon: ICONS.camera,
    keys: KEYS.follow,
    available: (world) => selectedCount(world) > 0,
    requirement: 'Needs a selected unit',
    run: toggleFollowing,
    active: isFollowing,
  },
} satisfies Record<string, UnitAction>

export type UnitActionId = keyof typeof UNIT_ACTIONS

/** An action picked outside the frame loop (HUD action panel), run on the next setup tick. */
export const UnitActionRequest: Resource<{ action: UnitActionId | null }> = { create: () => ({ action: null }) }

const UnitActionSystem: System = {
  name: 'unit-actions',
  group: 'setup',
  after: [CommandSystem],
  update(world) {
    const { keys } = world.resource(Devices)
    const request = world.resource(UnitActionRequest)
    const ctrl = anyKey(keys.held, KEYS.ctrl)

    for (const [id, action] of Object.entries(UNIT_ACTIONS)) {
      const pressed = !ctrl && anyKey(keys.pressed, action.keys)
      if ((pressed || request.action === id) && action.available(world)) action.run(world)
    }

    request.action = null
  },
}

export const UnitActionPlugin: Plugin = {
  name: 'RtsUnitActions',
  dependencies: [InputPlugin, CommandPlugin],
  systems: [UnitActionSystem],
}
