import { Materials, StandardMaterial } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import {
  AlphaMode,
  applyPbrLighting,
  engineLayout,
  extendedMaterial,
  MaterialPlugin,
  pbrInputFromStandardMaterial,
} from '@dylanebert/shallot/standard/rendering'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'
import { CEL_SHADING, RIVER, RIVER_FLOW } from '../config'
import { MapBiome } from '../terrain/biome'
import { blobs, cloudLight, hazed } from './atmosphere'
import { celBanded } from './celMaterial'
import { linearColor } from './color'

/** Metres per side of a water pixel, matching the ground's pixel art. */
const PIXEL = 0.4
/** Metres from the middle of the river where the foam along its banks starts. */
const RIVER_FOAM_EDGE = RIVER.halfWidth - 0.4
const WATER_OPACITY = 0.72
const ICE_OPACITY = 0.9

const WaterParameters = d.struct({
  steps: d.u32,
  haze: d.vec3f,
  foam: d.vec3f,
  /** Metres per second the ripples drift; 0 for ice. */
  flow: d.f32,
})

/**
 * Pixel-art water: flat color with light streaks drifting downstream and a foam line along the banks. The mesh's UVs
 * hold metres from the middle of the river and along it, so ripples follow its bends.
 */
export const WaterMaterial = extendedMaterial(Materials, {
  name: 'Water',
  parameters: WaterParameters,
  defaults: { steps: CEL_SHADING.steps, haze: d.vec3f(1), foam: d.vec3f(1), flow: 0 },
  fragment: (ctx, extension) => {
    'use gpu'
    const input = pbrInputFromStandardMaterial(ctx)

    const across = std.floor(ctx.uv.x / PIXEL) * PIXEL
    const along = std.floor(ctx.uv.y / PIXEL) * PIXEL - engineLayout.$.frame.time * extension.flow
    const streaks = blobs(d.vec2f(across / 0.9, along / 5)) * 0.6 + blobs(d.vec2f(across / 2.2 + 40, along / 11)) * 0.4
    const bank = std.abs(across) + (blobs(d.vec2f(across, along / 2)) - 0.5) * 1.6

    const foamy = std.max(std.step(0.76, streaks) * 0.4, std.step(RIVER_FOAM_EDGE, bank) * 0.55)
    input.baseColor = d.vec4f(std.mix(input.baseColor.xyz, extension.foam, foamy), std.max(input.baseColor.a, foamy))

    const color = applyPbrLighting(input)
    const banded = celBanded(color.xyz, input.baseColor.xyz, d.f32(extension.steps))
    const shaded = std.mul(banded, cloudLight(ctx.world))
    return d.vec4f(hazed(shaded, extension.haze, ctx.world), color.a)
  },
})

export const WaterMaterialPlugin = MaterialPlugin(WaterMaterial)

export function waterMaterial(world: World): MaterialHandle {
  const { water, foam, haze, frozen } = world.resource(MapBiome)
  const settings = StandardMaterial({
    baseColor: [...linearColor(water), frozen ? ICE_OPACITY : WATER_OPACITY],
    perceptualRoughness: 0.6,
  })

  return world.resource(WaterMaterial).add(
    {
      ...settings,
      steps: CEL_SHADING.steps,
      haze: d.vec3f(...linearColor(haze)),
      foam: d.vec3f(...linearColor(foam)),
      flow: frozen ? 0 : RIVER_FLOW,
    },
    { alphaMode: AlphaMode.Blend },
  )
}
