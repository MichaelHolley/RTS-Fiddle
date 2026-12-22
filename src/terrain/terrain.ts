import { ImageFilterMode, Meshes, MeshInstance, MeshMaterial, registerImage, Transform } from '@dylanebert/shallot'
import type { Plugin, World } from '@dylanebert/shallot'
import type { Image } from '@dylanebert/shallot/rendering'
import { PROP_TYPES } from '../config'
import { celMaterial, CelMaterialPlugin } from '../scene/celMaterial'
import { rgbaImage } from '../scene/image'
import { Terrain, terrainHeight } from './heightmap'
import type { Heightmap } from './heightmap'
import { Obstacles } from './obstacles'
import { PROP_PALETTE, propMeshes } from './propMeshes'
import { groundColors, terrainGeometry } from './terrainMesh'

const NEAREST = ImageFilterMode.Nearest
const LINEAR = ImageFilterMode.Linear

// The lowest ground under the footprint, so props on a slope don't float on their downhill side.
function groundUnder(map: Heightmap, x: number, z: number, radius: number): number {
  return Math.min(
    terrainHeight(map, x, z),
    terrainHeight(map, x + radius, z),
    terrainHeight(map, x - radius, z),
    terrainHeight(map, x, z + radius),
    terrainHeight(map, x, z - radius),
  )
}

function paletteImage(): Image {
  const pixels = PROP_PALETTE.flatMap((color) => {
    const rgb = Number.parseInt(color.slice(1), 16)
    return [rgb >> 16, (rgb >> 8) & 0xff, rgb & 0xff, 0xff]
  })
  return rgbaImage(PROP_PALETTE.length, 1, Uint8Array.from(pixels))
}

function spawnGround(world: World): void {
  const map = world.resource(Terrain)

  // Nearest when magnified so ground pixels stay crisp squares up close; mipmapped when minified so they don't shimmer far away.
  const texture = registerImage(world, () => groundColors(map), {
    sampler: { magFilter: NEAREST, minFilter: LINEAR, mipmapFilter: LINEAR },
  })

  const ground = world.create()
  world.add(ground, Transform)
  world.add(ground, MeshInstance, { mesh: world.resource(Meshes).add({ name: 'terrain', ...terrainGeometry(map) }) })
  world.add(ground, MeshMaterial, celMaterial(world, { baseColorTexture: texture, perceptualRoughness: 0.95 }))
}

function spawnProps(world: World): void {
  const map = world.resource(Terrain)

  const palette = registerImage(world, paletteImage, {
    sampler: { magFilter: NEAREST, minFilter: NEAREST, mipmapFilter: NEAREST },
  })
  const material = celMaterial(world, { baseColorTexture: palette, perceptualRoughness: 0.85 })

  const registry = world.resource(Meshes)
  const shapes = propMeshes()
  const meshes = PROP_TYPES.map((type) =>
    shapes[type.shape].map((geometry, i) => registry.add({ name: `${type.name} ${i}`, ...geometry })),
  )

  world.resource(Obstacles).list.forEach((obstacle, i) => {
    const variants = meshes[obstacle.type]
    const { x, z, radius, yaw } = obstacle

    const prop = world.create()
    world.add(prop, Transform, {
      translation: [x, groundUnder(map, x, z, radius), z],
      rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
      scale: [radius, radius, radius],
    })
    world.add(prop, MeshInstance, { mesh: variants[i % variants.length] })
    world.add(prop, MeshMaterial, material)
  })
}

/** The procedural map: heightmap ground and scattered obstacles, both from the map seed. */
export const TerrainPlugin: Plugin = {
  name: 'RtsTerrain',
  dependencies: [CelMaterialPlugin],

  initialize(world) {
    spawnGround(world)
    spawnProps(world)
  },
}
