import { Devices, InputPlugin } from '@dylanebert/shallot'
import type { Plugin, System, World } from '@dylanebert/shallot'
import { Artillery } from '../combat/artillery'
import { FactionId, KEYS } from '../config'
import { Commander } from './commander'
import { cancelDrag, CommandPlugin, Commands } from './commands'
import { anyKey } from './keys'
import { SelectionPlugin, SelectionRequest, SelectionSystem } from './selection'

export function otherSide(world: World): FactionId {
  return world.resource(Commander).faction === FactionId.Blue ? FactionId.Red : FactionId.Blue
}

/** A debug aid: hands the player the other army. Orders already given stand, whatever was being given is dropped. */
export function switchSide(world: World): void {
  world.resource(Commander).faction = otherSide(world)

  world.resource(SelectionRequest).units = []
  world.resource(Artillery).aiming = false
  cancelDrag(world.resource(Commands))
}

const SwitchSideSystem: System = {
  name: 'switchSide',
  group: 'setup',
  before: [SelectionSystem],
  update(world) {
    const { keys } = world.resource(Devices)
    if (!anyKey(keys.held, KEYS.ctrl) && anyKey(keys.pressed, KEYS.switchSide)) switchSide(world)
  },
}

export const SwitchSidePlugin: Plugin = {
  name: 'RtsSwitchSide',
  dependencies: [InputPlugin, SelectionPlugin, CommandPlugin],
  systems: [SwitchSideSystem],
}
