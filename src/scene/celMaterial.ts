import { Materials, StandardMaterial } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import {
  applyPbrLighting,
  extendedMaterial,
  MaterialPlugin,
  pbrInputFromStandardMaterial,
} from '@dylanebert/shallot/standard/rendering'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'
import { CEL_SHADING } from '../config'

const CelParameters = d.struct({ steps: d.u32 })

/**
 * Standard lighting with its brightness snapped to `steps` flat bands, keeping the surface's own color.
 * The band is picked from the light reaching the surface (lit color over albedo), so dark and bright
 * paint band at the same places.
 */
export const CelMaterial = extendedMaterial(Materials, {
  name: 'Cel',
  parameters: CelParameters,
  defaults: { steps: CEL_SHADING.steps },
  fragment: (ctx, extension) => {
    'use gpu'
    const input = pbrInputFromStandardMaterial(ctx)
    const color = applyPbrLighting(input)

    const light = std.div(color.xyz, std.max(input.baseColor.xyz, d.vec3f(0.001)))
    const level = std.max(std.dot(light, d.vec3f(0.2126, 0.7152, 0.0722)), 0.0001)

    const steps = d.f32(extension.steps)
    const banded = std.max(std.floor(level * steps + 0.5), 1) / steps

    return d.vec4f(std.mul(color.xyz, banded / level), color.a)
  },
})

export const CelMaterialPlugin = MaterialPlugin(CelMaterial)

export function celMaterial(world: World, settings: Parameters<typeof StandardMaterial>[0]): MaterialHandle {
  return world.resource(CelMaterial).add({ ...StandardMaterial(settings), steps: CEL_SHADING.steps })
}
