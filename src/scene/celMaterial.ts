import { Materials, StandardMaterial } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import {
  applyPbrLighting,
  extendedMaterial,
  extensionLayout,
  MaterialPlugin,
  pbrInputFromStandardMaterial,
} from '@dylanebert/shallot/standard/rendering'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'
import { CEL_SHADING, GLOW } from '../config'
import { MapPlanet } from '../terrain/planet'
import { cloudLight, hazed } from './atmosphere'
import { linearColor } from './color'
import { FOG_BINDINGS, fogBindings, fogged, fogUv } from './fogShade'

/**
 * Snaps the light on a surface to flat brightness bands, keeping the surface's own color. The band is picked from the
 * light reaching the surface (lit color over albedo), so dark and bright paint band at the same places.
 */
export const celBanded = tgpu.fn(
  [d.vec3f, d.vec3f, d.f32],
  d.vec3f,
)((lit, albedo, steps) => {
  'use gpu'
  const light = std.div(lit, std.max(albedo, d.vec3f(0.001)))
  const level = std.max(std.dot(light, d.vec3f(0.2126, 0.7152, 0.0722)), 0.0001)
  const banded = std.max(std.floor(level * steps + 0.5), 1) / steps
  return std.mul(lit, banded / level)
})

const CelParameters = d.struct({ steps: d.u32, haze: d.vec3f })
const layout = extensionLayout(Materials, CelParameters, FOG_BINDINGS)

/**
 * Standard lighting in flat bands, under drifting cloud shadows and the fog of war, and fading into the planet's haze far
 * away. Surfaces are always solid, so a texture's alpha is free to say how much a pixel glows by itself (see `glowAlpha`).
 */
export const CelMaterial = extendedMaterial(Materials, {
  name: 'Cel',
  layout,
  bindings: fogBindings,
  defaults: { steps: CEL_SHADING.steps, haze: d.vec3f(1) },
  fragment: (ctx, extension) => {
    'use gpu'
    const input = pbrInputFromStandardMaterial(ctx)
    const color = applyPbrLighting(input)

    const banded = celBanded(color.xyz, input.baseColor.xyz, d.f32(extension.steps))
    const shaded = std.mul(banded, cloudLight(ctx.world))
    const glow = std.mul(input.baseColor.xyz, (1 - input.baseColor.w) * GLOW.brightness)

    const seen = std.textureSampleLevel(layout.$.fog, layout.$.fogSampler, fogUv(ctx.world), 0).x
    const visible = fogged(std.add(shaded, glow), extension.haze, ctx.world, seen)
    return d.vec4f(hazed(visible, extension.haze, ctx.world), 1)
  },
})

export const CelMaterialPlugin = MaterialPlugin(CelMaterial)

export function celMaterial(world: World, settings: Parameters<typeof StandardMaterial>[0]): MaterialHandle {
  const haze = d.vec3f(...linearColor(world.resource(MapPlanet).haze))
  return world.resource(CelMaterial).add({ ...StandardMaterial(settings), steps: CEL_SHADING.steps, haze })
}
