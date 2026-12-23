import {
  ImageFilterMode,
  Materials,
  Meshes,
  MeshInstance,
  MeshMaterial,
  NotShadowCaster,
  registerImage,
  StandardMaterial,
  Transform,
} from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import { AlphaMode } from '@dylanebert/shallot/standard/rendering'
import type { Image } from '@dylanebert/shallot/rendering'
import { BattleSetup } from '../battleSetup'
import { CAMERA, MOON_DISTANCE } from '../config'
import type { Moon, Planet } from '../config'
import { noise } from '../terrain/noise'
import { MapPlanet } from '../terrain/planet'
import type { Geometry } from './gltf'
import { rgbaImage } from './image'

/** Pixels per side of a moon's picture; few enough to read as pixel art like the ground. */
const TEXTURE_SIZE = 128
/** Half the picture's width in moon radii: room for the rings. */
const RING_REACH = 2.2

/** Where the light on a moon comes from: up, from the left and a little from the front. Its far side is lost in the sky. */
const LIGHT = [-0.62, 0.6, 0.5] as const
const LIGHT_STEPS = 4

/** Share of the sky's haze over every moon, which makes it look far away. */
const VEIL = 0.3

/** Inner and outer edge of the rings in moon radii, how flat they look, and how far they are tipped. */
const RINGS = [1.35, 2.1] as const
const RING_FLATNESS = 0.26
const RING_TILT = -0.35

const channels = (hex: number): number[] => [hex >> 16, (hex >> 8) & 0xff, hex & 0xff]

/** A moon's surface at `(x, y)` in radii from its middle: bands of cloud, or patches of dark ground. */
function surface({ banded }: Moon, x: number, y: number, seed: number): number {
  if (!banded) return noise(x * 2.6, y * 2.6, seed) + noise(x * 6, y * 6, seed + 1) * 0.5 > 0.12 ? 1 : 0

  const latitude = y + noise(x * 1.2, y * 5, seed) * 0.09
  return Math.round((Math.sin(latitude * 15) * 0.5 + 0.5 + noise(1, latitude * 7, seed + 2) * 0.6) * 2) / 2
}

function moonImage(moon: Moon, { haze }: Planet, seed: number): Image {
  const half = moon.ringed ? RING_REACH : 1
  const [color, shade, veil] = [moon.color, moon.shade, haze].map(channels)
  const pixels = new Uint8ClampedArray(TEXTURE_SIZE * TEXTURE_SIZE * 4)

  for (let py = 0; py < TEXTURE_SIZE; py++) {
    for (let px = 0; px < TEXTURE_SIZE; px++) {
      const x = (((px + 0.5) / TEXTURE_SIZE) * 2 - 1) * half
      const y = (1 - ((py + 0.5) / TEXTURE_SIZE) * 2) * half
      const distance = Math.hypot(x, y)

      let mixed = 0
      let opacity = 0
      if (distance < 1) {
        const facing = Math.sqrt(1 - distance * distance)
        const light = x * LIGHT[0] + y * LIGHT[1] + facing * LIGHT[2]
        opacity = Math.min(Math.max(Math.ceil((light + 0.12) * LIGHT_STEPS) / LIGHT_STEPS, 0), 1)
        mixed = Math.min(Math.max(surface(moon, x, y, seed), 0), 1)
      }

      if (moon.ringed) {
        const along = x * Math.cos(RING_TILT) + y * Math.sin(RING_TILT)
        const across = (y * Math.cos(RING_TILT) - x * Math.sin(RING_TILT)) / RING_FLATNESS
        const reach = Math.hypot(along, across)

        // The far half of the rings passes behind the moon.
        const hidden = distance < 1 && across > 0
        const gap = reach > 1.72 && reach < 1.8
        if (reach > RINGS[0] && reach < RINGS[1] && !hidden && !gap) {
          mixed = reach < 1.55 ? 0.8 : 0.25
          opacity = Math.max(opacity, 0.75)
        }
      }

      const at = (py * TEXTURE_SIZE + px) * 4
      for (let channel = 0; channel < 3; channel++) {
        const painted = color[channel] + (shade[channel] - color[channel]) * mixed
        pixels[at + channel] = painted + (veil[channel] - painted) * VEIL
      }
      pixels[at + 3] = opacity * 255
    }
  }

  return rgbaImage(TEXTURE_SIZE, TEXTURE_SIZE, pixels)
}

/** A square picture hanging in the sky, turned to the middle of the map. */
function moonGeometry(moon: Moon): Geometry {
  // Headings are measured from Blue's view across the battlefield towards Red.
  const heading = CAMERA.yaw + Math.PI + moon.heading
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
  const [up, out] = [Math.sin(moon.elevation), Math.cos(moon.elevation)]
  const radius = MOON_DISTANCE * Math.tan(moon.size / 2) * (moon.ringed ? RING_REACH : 1)

  const corners = [
    [-1, 1, 0, 0],
    [1, 1, 1, 0],
    [1, -1, 1, 1],
    [-1, -1, 0, 1],
  ]
  const vertices = corners.flatMap(([right, above, u, v]) => {
    const x = sin * out * MOON_DISTANCE - (cos * right + sin * up * above) * radius
    const y = up * MOON_DISTANCE + out * above * radius
    const z = cos * out * MOON_DISTANCE + (sin * right - cos * up * above) * radius
    return [x, y, z, u, -sin * out, -up, -cos * out, v]
  })
  return { vertices: Float32Array.from(vertices), indices: Uint32Array.of(0, 2, 1, 0, 3, 2) }
}

/** Hangs the planet's moons low over the mountains, where the camera sees them when it is close to the ground. */
export function createMoons(world: World): void {
  const planet = world.resource(MapPlanet)
  const { seed } = world.resource(BattleSetup)
  const nearest = ImageFilterMode.Nearest

  planet.moons.forEach((moon, i) => {
    const texture = registerImage(world, () => moonImage(moon, planet, seed + i * 7), {
      sampler: { magFilter: nearest, minFilter: ImageFilterMode.Linear, mipmapFilter: ImageFilterMode.Linear },
    })
    const material = world.resource(Materials).add(StandardMaterial({ baseColorTexture: texture, unlit: true }), {
      alphaMode: AlphaMode.Blend,
      cullMode: 'none',
    })

    const entity = world.create()
    world.add(entity, Transform)
    world.add(entity, MeshInstance, { mesh: world.resource(Meshes).add({ name: `Moon ${i}`, ...moonGeometry(moon) }) })
    world.add(entity, MeshMaterial, material)
    world.add(entity, NotShadowCaster)
  })
}
