import { DirectionalLight } from '@dylanebert/shallot'
import type { Plugin, System, World } from '@dylanebert/shallot'
import { CameraOrbit, RtsCameraPlugin } from '../camera/rtsCamera'
import { LIGHTING } from '../config'
import { WorldPlugin } from './world'

const SUNS = [DirectionalLight]

/**
 * Stretches the sharp shadow cascade to just past what the camera looks at. That keeps soldiers' shadows crisp at any
 * zoom with only two cascades; the coarse one would lose them.
 */
function reachWithZoom(world: World): void {
  const { distance, shown } = world.resource(CameraOrbit)
  const { min, perZoom } = LIGHTING.sharpShadows
  const reach = Math.min(Math.max((shown?.distance ?? distance) * perZoom, min), LIGHTING.shadowDistance)

  const { firstCascadeFarBound } = world.storage(DirectionalLight)
  for (const sun of world.query(SUNS)) firstCascadeFarBound.set(sun, reach)
}

const SunShadowsSystem: System = {
  name: 'sunShadows',
  group: 'simulation',
  update: reachWithZoom,
}

/** Fits the sun's shadows to the camera's zoom. */
export const SunShadowsPlugin: Plugin = {
  name: 'RtsSunShadows',
  dependencies: [WorldPlugin, RtsCameraPlugin],
  systems: [SunShadowsSystem],
}
