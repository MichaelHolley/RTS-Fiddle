import { engineLayout } from '@dylanebert/shallot/standard/rendering'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import * as std from 'typegpu/std'
import { ATMOSPHERE } from '../config'

/** Smooth random blobs one unit apart, from 0 to 1. */
export const blobs = tgpu.fn(
  [d.vec2f],
  d.f32,
)(`(p: vec2f) -> f32 {
    let cell = floor(p);
    let f = p - cell;
    let u = f * f * (3.0 - 2.0 * f);
    let corners = vec4f(
        dot(cell, vec2f(127.1, 311.7)),
        dot(cell + vec2f(1.0, 0.0), vec2f(127.1, 311.7)),
        dot(cell + vec2f(0.0, 1.0), vec2f(127.1, 311.7)),
        dot(cell + vec2f(1.0, 1.0), vec2f(127.1, 311.7)),
    );
    let h = fract(sin(corners) * 43758.547);
    return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
}`)

/** Share of the light that reaches a world position past the clouds drifting over it. */
export const cloudLight = tgpu.fn(
  [d.vec3f],
  d.f32,
)((world) => {
  'use gpu'
  const drift = engineLayout.$.frame.time * ATMOSPHERE.cloudSpeed
  const p = std.div(d.vec2f(world.x + drift, world.z + drift * 0.4), ATMOSPHERE.cloudSize)
  const cover = blobs(p) * 0.7 + blobs(std.mul(p, 3.1)) * 0.3
  return 1 - std.smoothstep(0.55, 0.64, cover) * ATMOSPHERE.cloudShade
})

/** Fades a lit color into the haze the farther its surface is from the camera. */
export const hazed = tgpu.fn(
  [d.vec3f, d.vec3f, d.vec3f],
  d.vec3f,
)((color, haze, world) => {
  'use gpu'
  const distance = std.distance(world, engineLayout.$.view.eye.xyz)
  const amount = std.smoothstep(ATMOSPHERE.haze[0], ATMOSPHERE.haze[1], distance) * ATMOSPHERE.hazeStrength
  return std.mix(color, haze, amount)
})
