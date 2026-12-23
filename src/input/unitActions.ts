import { Devices, InputPlugin } from '@dylanebert/shallot'
import type { Plugin, Resource, System, World } from '@dylanebert/shallot'
import { KEYS, UNIT_SPLIT_MIN_SOLDIERS } from '../config'
import { ICONS } from '../ui/pixelArt'
import { CommandPlugin, CommandSystem } from './commands'
import { anyKey } from './keys'
import { canJoin, canSplit, joinSelected, splitSelected } from './reorganize'

export interface UnitAction {
  label: string
  icon: string
  keys: readonly string[]
  available(world: World): boolean
  /** What the selection lacks, shown while the action isn't available. */
  requirement: string
  run(world: World): void
}

/** What selected units can be told to do. An entry here gets both its hotkey and its button in the action panel. */
export const UNIT_ACTIONS = {
  split: {
    label: 'Split',
    icon: ICONS.split,
    keys: KEYS.split,
    available: canSplit,
    requirement: `Needs a unit with at least ${UNIT_SPLIT_MIN_SOLDIERS} soldiers`,
    run: splitSelected,
  },
  join: {
    label: 'Join',
    icon: ICONS.join,
    keys: KEYS.join,
    available: canJoin,
    requirement: 'Needs two units of the same type and faction',
    run: joinSelected,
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
