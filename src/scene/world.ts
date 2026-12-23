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
import { Bloom, BloomCompositeMode, BloomPlugin, Sky, skyBackgroundHandle, SkyPlugin } from '@dylanebert/shallot/extras'
import { CameraBackground } from '@dylanebert/shallot/standard/rendering'
import { CAMERA, COLOR_GRADING, GLOW, LIGHTING } from '../config'
import { MapPlanet } from '../terrain/planet'
import { createMoons } from './moons'

/** Below the engine's default of 4, which makes clouds larger; smaller ones turn to noise near the horizon. */
const CLOUD_HEIGHT = 1.3

export const RtsView: Resource<{ camera: number }> = { create: () => ({ camera: 0 }) }

function createLights(world: World): void {
  const { ambientColor, sunColor, skylight, sunlight } = world.resource(MapPlanet)
  Object.assign(world.resource(GlobalAmbientLight), {
    color: ambientColor,
    brightness: LIGHTING.ambientBrightness * skylight,
  })

  const sun = world.create()
  world.add(sun, Transform, { rotation: lookAtRotation(0, 0, 0, ...LIGHTING.sunDirection) })
  world.add(sun, DirectionalLight, {
    color: sunColor,
    illuminance: LIGHTING.sunIlluminance * sunlight,
    shadowMapsEnabled: 1,
    maximumDistance: LIGHTING.shadowDistance,
    firstCascadeFarBound: LIGHTING.firstShadowCascade,
  })
  world.add(sun, SunDisk)
}

function createSky(world: World): void {
  const { sky, haze, clouds, stars = 0 } = world.resource(MapPlanet)
  world.add(world.create(), Sky, {
    zenith: sky,
    horizon: haze,
    hazeColor: haze,
    cloudCoverage: clouds,
    cloudHeight: CLOUD_HEIGHT,
    cloudColor: haze,
    starIntensity: stars,
  })
}

function createCamera(world: World): void {
  const camera = world.create()
  world.add(camera, Camera, { fov: 45, far: CAMERA.viewDistance })
  world.add(camera, StandardRenderer)
  world.add(camera, CameraBackground, { background: skyBackgroundHandle(world) })
  world.add(camera, ScreenSpaceAmbientOcclusion, { radius: LIGHTING.occlusionRadius })
  world.add(camera, ColorGrading, COLOR_GRADING)
  if (GLOW.bloom > 0) {
    world.add(camera, Bloom, {
      intensity: GLOW.bloom,
      threshold: GLOW.bloomThreshold,
      compositeMode: BloomCompositeMode.Additive,
    })
  }
  world.add(camera, Transform)

  world.resource(RtsView).camera = camera
}

export const WorldPlugin: Plugin = {
  name: 'RtsWorld',
  dependencies: [ScreenSpaceAmbientOcclusionPlugin, SkyPlugin, BloomPlugin],
  initialize(world) {
    createLights(world)
    createSky(world)
    createMoons(world)
    createCamera(world)
  },
}
