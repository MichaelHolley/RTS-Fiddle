import type { Plugin } from '@dylanebert/shallot'
import { DiagnosticsOverlayPlugin } from '@dylanebert/shallot/extras'
import { RtsCameraPlugin } from './camera/rtsCamera'
import { CombatPlugin } from './combat/combat'
import { AimArtilleryPlugin } from './input/aimArtillery'
import { CommandPlugin } from './input/commands'
import { GameSpeedPlugin } from './input/gameSpeed'
import { SelectionPlugin } from './input/selection'
import { SwitchSidePlugin } from './input/switchSide'
import { PropsPlugin } from './props/props'
import { UnitActionPlugin } from './input/unitActions'
import { SunShadowsPlugin } from './scene/sunShadows'
import { TiltShiftPlugin } from './scene/tiltShift'
import { WorldPlugin } from './scene/world'
import { TerrainPlugin } from './terrain/terrain'
import { FogOfWarPlugin } from './ui/fogOfWar'
import { MarkersPlugin } from './ui/markers'
import { UnitsPlugin } from './units/units'

export const RtsPlugin: Plugin = {
  name: 'Rts',
  dependencies: [
    WorldPlugin,
    TiltShiftPlugin,
    SunShadowsPlugin,
    TerrainPlugin,
    PropsPlugin,
    RtsCameraPlugin,
    UnitsPlugin,
    CombatPlugin,
    SelectionPlugin,
    CommandPlugin,
    UnitActionPlugin,
    AimArtilleryPlugin,
    SwitchSidePlugin,
    GameSpeedPlugin,
    FogOfWarPlugin,
    MarkersPlugin,
    DiagnosticsOverlayPlugin,
  ],
}
