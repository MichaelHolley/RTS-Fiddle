import type { Plugin } from '@dylanebert/shallot'
import { LinesPlugin } from '@dylanebert/shallot/extras'
import { UnitsPlugin } from '../units/units'
import { ArtillerySystem } from './artillery'
import { AttackSystem } from './attack'
import { AutoEngageSystem } from './autoEngage'
import { BlastSystem } from './blast'
import { BlastEffectSystem, createBlastEffect } from './blastEffect'
import { BoltDrawSystem, BoltSystem } from './bolts'
import { DeathSystem } from './death'
import { EngagementSystem } from './engagement'
import { RangedSystem } from './ranged'
import { refreshSight, SightSystem } from './sight'

/** Sight, attack orders, melee, laser fire and casualties, run each fixed tick between unit planning and soldier movement. */
export const CombatPlugin: Plugin = {
  name: 'RtsCombat',
  dependencies: [UnitsPlugin, LinesPlugin],
  recovery: 'stateless',
  systems: [
    SightSystem,
    AutoEngageSystem,
    AttackSystem,
    EngagementSystem,
    BlastSystem,
    ArtillerySystem,
    BoltSystem,
    RangedSystem,
    DeathSystem,
    BoltDrawSystem,
    BlastEffectSystem,
  ],
  initialize(world) {
    createBlastEffect(world)
    // The first frame may be drawn before the first tick.
    refreshSight(world)
  },
}
