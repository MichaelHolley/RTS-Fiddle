import { Devices, InputPlugin } from '@dylanebert/shallot'
import type { Plugin, System, World } from '@dylanebert/shallot'
import { Artillery, callStrike } from '../combat/artillery'
import { CombatPlugin } from '../combat/combat'
import { KEYS } from '../config'
import { Commander } from './commander'
import { CommandPlugin, CommandSystem } from './commands'
import { pickGround } from './ground'
import { anyKey } from './keys'
import { SelectionPlugin, SelectionSystem } from './selection'

/** Starts picking a target if the commanded side's artillery is ready, or stops. */
export function toggleAiming(world: World): void {
  const state = world.resource(Artillery)
  const { faction } = world.resource(Commander)
  state.aiming = !state.aiming && state.batteries[faction].cooldown === 0
}

function updateAim(world: World): void {
  const { pointer, keys } = world.resource(Devices)
  const state = world.resource(Artillery)

  for (const event of pointer.buttonEvents) {
    if (!state.aiming || !event.pressed) continue

    if (event.button === 'right') state.aiming = false
    else if (event.button === 'left') {
      const at = pickGround(world, event.x, event.y)
      if (at && callStrike(world, world.resource(Commander).faction, at)) state.aiming = false
    }
  }

  if (anyKey(keys.pressed, KEYS.cancel)) state.aiming = false
  else if (!anyKey(keys.held, KEYS.ctrl) && anyKey(keys.pressed, KEYS.artillery)) toggleAiming(world)
}

/** After selection and orders, so both still see `aiming` and leave the click that ends it alone. */
const AimArtillerySystem: System = {
  name: 'aimArtillery',
  group: 'setup',
  after: [SelectionSystem, CommandSystem],
  update: updateAim,
}

export const AimArtilleryPlugin: Plugin = {
  name: 'RtsAimArtillery',
  dependencies: [InputPlugin, CombatPlugin, SelectionPlugin, CommandPlugin],
  systems: [AimArtillerySystem],
}
