import type { Plugin, World } from '@dylanebert/shallot'
import { Orbit } from '@dylanebert/shallot/extras'
import { CorePipelinePlugin, EffectPasses, fullscreenVertex, TonemappingSystem } from '@dylanebert/shallot/rendering'
import type { EffectPass } from '@dylanebert/shallot/rendering'
import {
  beginRenderPass,
  draw,
  endRenderPass,
  precompile,
  setRenderBindGroup,
  setRenderPipeline,
} from '@dylanebert/shallot/runtime'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import { CAMERA, TILT_SHIFT } from '../config'
import { RtsView, WorldPlugin } from './world'

const INTERMEDIATE_FORMAT: GPUTextureFormat = 'rgba8unorm'

const layout = tgpu
  .bindGroupLayout({
    image: { texture: d.texture2d(d.f32), sampleType: 'unfilterable-float', visibility: ['fragment'] },
    /** x: half the sharp band as a fraction of the screen height, y: edge blur radius in device pixels. */
    settings: { uniform: d.vec2f, visibility: ['fragment'] },
  })
  .$idx(0)

// A disk of golden-angle (Vogel) samples whose radius grows with distance from the sharp band.
const blur = tgpu.fn(
  [d.vec4f, d.texture2d(d.f32), d.vec2f],
  d.vec4f,
)(`(position: vec4f, image: texture_2d<f32>, settings: vec2f) -> vec4f {
    let size = vec2f(textureDimensions(image));
    let center = textureLoad(image, vec2i(position.xy), 0);
    let edge = max(abs(position.y / size.y - 0.5) - settings.x, 0.0) / max(0.5 - settings.x, 0.0001);
    let radius = settings.y * edge * edge;
    if (radius < 0.5) {
        return center;
    }
    let samples = 24;
    var sum = center.rgb;
    for (var i = 1; i < samples; i++) {
        let r = sqrt(f32(i) / f32(samples)) * radius;
        let angle = f32(i) * 2.39996323;
        let offset = vec2f(cos(angle), sin(angle)) * r;
        let pixel = clamp(vec2i(position.xy + offset), vec2i(0), vec2i(size) - 1);
        sum += textureLoad(image, pixel, 0).rgb;
    }
    return vec4f(sum / f32(samples), center.a);
}`)

const fragment = tgpu.fragmentFn({ in: { position: d.builtin.position }, out: d.vec4f })((input) => {
  'use gpu'
  return blur(input.position, layout.$.image, layout.$.settings)
})

const TiltShiftState = {
  create: () => ({
    pipelines: new Map<GPUTextureFormat, GPURenderPipeline>(),
    buffer: null as GPUBuffer | null,
    camera: -1,
  }),
}

/** Blur strength from 1 at `CAMERA.minDistance` to 0 at `TILT_SHIFT.fadeDistance`. */
function zoomStrength(world: World, camera: number): number {
  const distance = world.storage(Orbit).distance.get(camera)
  const t = (TILT_SHIFT.fadeDistance - distance) / (TILT_SHIFT.fadeDistance - CAMERA.minDistance)
  return Math.min(Math.max(t, 0), 1)
}

function tiltShiftPass(world: World): EffectPass {
  const state = world.resource(TiltShiftState)
  const settings = new Float32Array(2)
  const groups = new WeakMap<GPUTextureView, GPUBindGroup>()
  return (w, camera, view, input, output) => {
    settings[0] = TILT_SHIFT.focusBand / 2
    // A camera drawing to a texture instead of a canvas has no CSS size.
    const devicePixels = view.clientWidth > 0 ? view.width / view.clientWidth : 1
    settings[1] = TILT_SHIFT.maxBlurPx * devicePixels * zoomStrength(w, camera)
    w.gpu.device.queue.writeBuffer(state.buffer!, 0, settings)
    let group = groups.get(input)
    if (!group) {
      group = w.gpu.device.createBindGroup({
        layout: w.gpu.root.unwrap(layout),
        entries: [
          { binding: 0, resource: input },
          { binding: 1, resource: { buffer: state.buffer! } },
        ],
      })
      groups.set(input, group)
    }
    const pass = beginRenderPass(w.frameEncoder()!, {
      label: 'tilt-shift',
      colorAttachments: [{ view: output, loadOp: 'clear', storeOp: 'store' }],
    })
    const format = output === view.present ? navigator.gpu.getPreferredCanvasFormat() : INTERMEDIATE_FORMAT
    setRenderPipeline(pass, state.pipelines.get(format)!)
    setRenderBindGroup(pass, 0, group)
    draw(pass, 3)
    endRenderPass(pass)
  }
}

/** Miniature-diorama blur of the top and bottom of the RTS camera's image, after tonemapping. */
export const TiltShiftPlugin: Plugin = {
  name: 'RtsTiltShift',
  gpu: {},
  dependencies: [CorePipelinePlugin, WorldPlugin],
  async warm(world) {
    const state = world.resource(TiltShiftState)
    const root = world.gpu.root
    state.buffer = root.unwrap(root.createBuffer(d.vec2f).$usage('uniform'))
    for (const format of new Set([INTERMEDIATE_FORMAT, navigator.gpu.getPreferredCanvasFormat()])) {
      const pipeline = root.unwrap(
        root.createRenderPipeline({ vertex: fullscreenVertex, fragment, targets: { format } }),
      )
      state.pipelines.set(format, pipeline)
      precompile(world, `tilt-shift-${format}`, () => [pipeline])
    }
  },
  systems: [
    {
      name: 'tiltShift',
      group: 'draw',
      before: [TonemappingSystem],
      update(world) {
        const state = world.resource(TiltShiftState)
        const camera = world.resource(RtsView).camera
        if (state.camera === camera) return
        state.camera = camera
        const effects = world.resource(EffectPasses)
        if (!effects.has(camera)) effects.set(camera, { before: [], after: [] })
        effects.get(camera)!.after.push(tiltShiftPass(world))
      },
    },
  ],
}
