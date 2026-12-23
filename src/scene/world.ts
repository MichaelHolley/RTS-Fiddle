import {
  Camera,
  ColorGrading,
  DirectionalLight,
  GlobalAmbientLight,
  lookAtRotation,
  ScreenSpaceAmbientOcclusion,
  ScreenSpaceAmbientOcclusionPlugin,
  StandardRenderer,
  SunDisk,
  Transform,
} from '@dylanebert/shallot'
import type { Plugin, Resource, World } from '@dylanebert/shallot'
import { Sky, skyBackgroundHandle, SkyPlugin } from '@dylanebert/shallot/extras'
import { CameraBackground } from '@dylanebert/shallot/standard/rendering'
import { CAMERA, COLOR_GRADING, LIGHTING } from '../config'
import { MapBiome } from '../terrain/biome'

export const RtsView: Resource<{ camera: number }> = { create: () => ({ camera: 0 }) }

function createLights(world: World): void {
  const { ambientColor, sunColor } = world.resource(MapBiome)
  Object.assign(world.resource(GlobalAmbientLight), {
    color: ambientColor,
    brightness: LIGHTING.ambientBrightness,
  })

  const sun = world.create()
  world.add(sun, Transform, { rotation: lookAtRotation(0, 0, 0, ...LIGHTING.sunDirection) })
  world.add(sun, DirectionalLight, {
    color: sunColor,
    illuminance: LIGHTING.sunIlluminance,
    shadowMapsEnabled: 1,
    maximumDistance: LIGHTING.shadowDistance,
    firstCascadeFarBound: LIGHTING.firstShadowCascade,
  })
  world.add(sun, SunDisk)
}

function createSky(world: World): void {
  const { sky, haze, clouds } = world.resource(MapBiome)
  world.add(world.create(), Sky, {
    zenith: sky,
    horizon: haze,
    hazeColor: haze,
    cloudCoverage: clouds,
  })
}

function createCamera(world: World): void {
  const camera = world.create()
  world.add(camera, Camera, { fov: 45, far: CAMERA.viewDistance })
  world.add(camera, StandardRenderer)
  world.add(camera, CameraBackground, { background: skyBackgroundHandle(world) })
  world.add(camera, ScreenSpaceAmbientOcclusion, { radius: LIGHTING.occlusionRadius })
  world.add(camera, ColorGrading, COLOR_GRADING)
  world.add(camera, Transform)

  world.resource(RtsView).camera = camera
}

export const WorldPlugin: Plugin = {
  name: 'RtsWorld',
  dependencies: [ScreenSpaceAmbientOcclusionPlugin, SkyPlugin],
  initialize(world) {
    createLights(world)
    createSky(world)
    createCamera(world)
  },
}
