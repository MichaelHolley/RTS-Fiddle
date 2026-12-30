import type { Resource, World } from '@dylanebert/shallot'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'
import { SIGHT_CELLS } from '../combat/sight'
import { FOG_OF_WAR, MAP_SIZE, TERRAIN } from '../config'

/** Metres per side of the checkered pixels along the fog's edge: the ground's own. */
const PIXEL = MAP_SIZE / TERRAIN.textureSize

/** What the player's side sees, one 8-bit texel per sight cell; `fogOfWar.ts` fills it. */
export const FogTexture: Resource<{ texture: GPUTexture; sampler: GPUSampler }> = {
  create(world) {
    const { device } = world.gpu
    const texture = device.createTexture({
      label: 'fog-of-war',
      size: [SIGHT_CELLS, SIGHT_CELLS],
      format: 'r8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    })
    world.own(texture)

    return { texture, sampler: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) }
  },
}

/** What a material binds to be covered by the fog of war, and where it comes from. */
export const FOG_BINDINGS = { fog: { type: 'texture' }, fogSampler: { type: 'sampler' } } as const
export const fogBindings = (world: World) => {
  const { texture, sampler } = world.resource(FogTexture)
  return { fog: texture, fogSampler: sampler }
}

/** Where a world position lies on the fog texture. */
export const fogUv = tgpu.fn(
  [d.vec3f],
  d.vec2f,
)((world) => {
  'use gpu'
  return std.add(std.div(world.xz, MAP_SIZE), 0.5)
})

/**
 * Drains color and light from what the player's side doesn't see. `seen` is the fog texture at `world`. The edge is
 * a few flat steps with checkered borders, like the ground's own colors. The land beyond the map stays clear.
 */
export const fogged = tgpu.fn(
  [d.vec3f, d.vec3f, d.vec3f, d.f32],
  d.vec3f,
)((color, haze, world, seen) => {
  'use gpu'
  const pixel = std.floor(std.div(world.xz, PIXEL))
  const checker = std.abs(pixel.x + pixel.y) % 2
  const steps = d.f32(FOG_OF_WAR.steps)
  const stepped = std.saturate(std.floor(seen * steps + 0.25 + checker * 0.5) / steps)

  const outside = std.max(std.abs(world.x), std.abs(world.z)) - MAP_SIZE / 2
  const cover = (1 - stepped) * (1 - std.smoothstep(0, FOG_OF_WAR.fadeOut, outside))

  const gray = std.dot(color, d.vec3f(0.2126, 0.7152, 0.0722))
  const dull = std.mul(std.mix(color, d.vec3f(gray), FOG_OF_WAR.fade), FOG_OF_WAR.light)
  return std.mix(color, std.mix(dull, haze, FOG_OF_WAR.veil), cover)
})
