import { Materials, StandardMaterial } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import {
  applyPbrLighting,
  extendedMaterial,
  MaterialPlugin,
  pbrInputFromStandardMaterial,
} from '@dylanebert/shallot/standard/rendering'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'
import { CEL_SHADING } from '../config'
import { MapBiome } from '../terrain/biome'
import { cloudLight, hazed } from './atmosphere'
import { linearColor } from './color'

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

/** Standard lighting in flat bands, under drifting cloud shadows and fading into the biome's haze far away. */
export const CelMaterial = extendedMaterial(Materials, {
  name: 'Cel',
  parameters: CelParameters,
  defaults: { steps: CEL_SHADING.steps, haze: d.vec3f(1) },
  fragment: (ctx, extension) => {
    'use gpu'
    const input = pbrInputFromStandardMaterial(ctx)
    const color = applyPbrLighting(input)

    const banded = celBanded(color.xyz, input.baseColor.xyz, d.f32(extension.steps))
    const shaded = std.mul(banded, cloudLight(ctx.world))
    return d.vec4f(hazed(shaded, extension.haze, ctx.world), color.a)
  },
})

export const CelMaterialPlugin = MaterialPlugin(CelMaterial)

export function celMaterial(world: World, settings: Parameters<typeof StandardMaterial>[0]): MaterialHandle {
  const haze = d.vec3f(...linearColor(world.resource(MapBiome).haze))
  return world.resource(CelMaterial).add({ ...StandardMaterial(settings), steps: CEL_SHADING.steps, haze })
}
