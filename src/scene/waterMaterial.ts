import { Materials, StandardMaterial } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import {
  AlphaMode,
  applyPbrLighting,
  engineLayout,
  extendedMaterial,
  extensionLayout,
  MaterialPlugin,
  pbrInputFromStandardMaterial,
} from '@dylanebert/shallot/standard/rendering'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'
import { CEL_SHADING, GLOW, RIVER, RIVER_TYPES } from '../config'
import { MapPlanet } from '../terrain/planet'
import { blobs, cloudLight, hazed } from './atmosphere'
import { celBanded } from './celMaterial'
import { linearColor } from './color'
import { FOG_BINDINGS, fogBindings, fogged, fogUv } from './fogShade'

/** Metres per side of a water pixel, matching the ground's pixel art. */
const PIXEL = 0.4
/** Metres from the middle of the river where the foam along its banks starts. */
const RIVER_FOAM_EDGE = RIVER.halfWidth - 0.4
/** How far from the middle value of the noise a crust still counts as cracked; smaller is thinner. */
const CRACK_WIDTH = 0.035
/** Color steps from the open river to the shallowest part of a ford. */
const FORD_STEPS = 5

const WaterParameters = d.struct({
  steps: d.u32,
  haze: d.vec3f,
  foam: d.vec3f,
  /** Metres per second the surface drifts. */
  flow: d.f32,
  /** 1 for a crust split by cracks, 0 for open water. */
  cracked: d.f32,
  /** Light the foam color gives off. */
  glow: d.f32,
  /** Color of the bed, which shows at fords, and how strongly. */
  bed: d.vec3f,
  bedShows: d.f32,
})
const layout = extensionLayout(Materials, WaterParameters, FOG_BINDINGS)

/**
 * Pixel-art rivers: flat color with a foam line along the banks and, on water, light streaks drifting downstream or, on
 * ice and lava, a net of cracks. The mesh's UVs
 * hold metres from the middle of the river and along it, so ripples follow its bends. At a ford, which its second UVs
 * mark, the bed shines through in ragged steps, water breaks into more ripples and a crust has fewer cracks.
 */
export const WaterMaterial = extendedMaterial(Materials, {
  name: 'Water',
  layout,
  bindings: fogBindings,
  defaults: {
    steps: CEL_SHADING.steps,
    haze: d.vec3f(1),
    foam: d.vec3f(1),
    flow: 0,
    cracked: 0,
    glow: 0,
    bed: d.vec3f(1),
    bedShows: 0,
  },
  fragment: (ctx, extension) => {
    'use gpu'
    const input = pbrInputFromStandardMaterial(ctx)

    const across = std.floor(ctx.uv.x / PIXEL) * PIXEL
    const along = std.floor(ctx.uv.y / PIXEL) * PIXEL - engineLayout.$.frame.time * extension.flow
    // Ragged edges in place of a straight line across the river.
    const still = std.floor(ctx.uv.y / PIXEL) * PIXEL
    const ragged = blobs(d.vec2f(across / 2.6 + 20, still / 2.6)) * 0.7 + blobs(d.vec2f(across, still + 60)) * 0.3
    const ford = std.floor(std.saturate(ctx.uv1.x * 1.5 - ragged * 0.5) * FORD_STEPS + 0.5) / FORD_STEPS

    const streaks = blobs(d.vec2f(across / 0.9, along / 5)) * 0.6 + blobs(d.vec2f(across / 2.2 + 40, along / 11)) * 0.4
    const bank = std.abs(across) + (blobs(d.vec2f(across, along / 2)) - 0.5) * 1.6

    // The noise crosses its middle value along closed curves, which two sizes of it join into a net.
    const wide = std.abs(blobs(d.vec2f(across / 3.4 + 7, along / 3.4)) - 0.5)
    const narrow = std.abs(blobs(d.vec2f(across / 1.7, along / 2.1 + 90)) - 0.5) + 0.012
    const cracks = std.step(std.min(wide, narrow), CRACK_WIDTH * (1 - ford * 0.8))

    const surface = std.mix(std.step(0.76 - ford * 0.18, streaks) * 0.4, cracks * 0.9, extension.cracked)
    const foamy = std.max(surface, std.step(RIVER_FOAM_EDGE, bank) * 0.55)
    const depth = std.mix(input.baseColor.xyz, extension.bed, ford * extension.bedShows)
    input.baseColor = d.vec4f(std.mix(depth, extension.foam, foamy), std.max(input.baseColor.a, foamy))

    const color = applyPbrLighting(input)
    const banded = celBanded(color.xyz, input.baseColor.xyz, d.f32(extension.steps))
    const shaded = std.mul(banded, cloudLight(ctx.world))
    const lit = std.add(shaded, std.mul(extension.foam, foamy * extension.glow))

    const seen = std.textureSampleLevel(layout.$.fog, layout.$.fogSampler, fogUv(ctx.world), 0).x
    return d.vec4f(hazed(fogged(lit, extension.haze, ctx.world, seen), extension.haze, ctx.world), color.a)
  },
})

export const WaterMaterialPlugin = MaterialPlugin(WaterMaterial)

export function waterMaterial(world: World): MaterialHandle {
  const { river, haze, ground } = world.resource(MapPlanet)
  const { flow, opacity, clarity, cracked, glow } = RIVER_TYPES[river.type]
  const settings = StandardMaterial({
    baseColor: [...linearColor(river.color), opacity],
    perceptualRoughness: 0.6,
  })

  return world.resource(WaterMaterial).add(
    {
      ...settings,
      steps: CEL_SHADING.steps,
      haze: d.vec3f(...linearColor(haze)),
      foam: d.vec3f(...linearColor(river.foam)),
      flow,
      cracked: cracked ? 1 : 0,
      glow: glow * GLOW.brightness,
      bed: d.vec3f(...linearColor(ground.shore)),
      bedShows: clarity,
    },
    { alphaMode: AlphaMode.Blend },
  )
}
