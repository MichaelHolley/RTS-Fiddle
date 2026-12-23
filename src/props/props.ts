import {
  ImageFilterMode,
  Meshes,
  MeshInstance,
  MeshMaterial,
  NotShadowCaster,
  registerImage,
  Transform,
} from '@dylanebert/shallot'
import type { Plugin, World } from '@dylanebert/shallot'
import { PROP_TYPES, PropId } from '../config'
import { celMaterial, CelMaterialPlugin } from '../scene/celMaterial'
import { MapBiome } from '../terrain/biome'
import { placeGroundCover } from '../terrain/groundCover'
import type { Decoration } from '../terrain/groundCover'
import { groundHeight, Terrain } from '../terrain/heightmap'
import type { Heightmap } from '../terrain/heightmap'
import { Layout } from '../terrain/layout'
import { Obstacles } from '../terrain/obstacles'
import { sails } from './buildings'
import { paletteImage, PROP_MESHES } from './propMeshes'
import { spawnSails, WindmillSystem } from './windmill'

const NEAREST = ImageFilterMode.Nearest

// The lowest ground under the footprint, so props on a slope don't float on their downhill side.
function groundUnder(map: Heightmap, x: number, z: number, radius: number): number {
  return Math.min(
    groundHeight(map, x, z),
    groundHeight(map, x + radius, z),
    groundHeight(map, x - radius, z),
    groundHeight(map, x, z + radius),
    groundHeight(map, x, z - radius),
  )
}

function spawnProps(world: World): void {
  const map = world.resource(Terrain)
  const obstacles = world.resource(Obstacles)

  const palette = registerImage(world, () => paletteImage(world.resource(MapBiome)), {
    sampler: { magFilter: NEAREST, minFilter: NEAREST, mipmapFilter: NEAREST },
  })
  const material = celMaterial(world, { baseColorTexture: palette, perceptualRoughness: 0.85 })

  // Only the props this map uses are built and uploaded.
  const registry = world.resource(Meshes)
  const built = new Map<PropId, number[]>()
  const meshesOf = (type: PropId): number[] => {
    let meshes = built.get(type)
    if (!meshes) {
      const { name } = PROP_TYPES[type]
      meshes = PROP_MESHES[type]().map((geometry, i) => registry.add({ name: `${name} ${i}`, ...geometry }))
      built.set(type, meshes)
    }
    return meshes
  }

  let sailMesh = -1
  const spawn = ({ type, x, z, yaw, scale }: Decoration, i: number): void => {
    const { solid, shadowless } = PROP_TYPES[type]
    const y = groundUnder(map, x, z, (solid?.radius ?? 0) * scale)
    const variants = meshesOf(type)

    const prop = world.create()
    world.add(prop, Transform, {
      translation: [x, y, z],
      rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
      scale: [scale, scale, scale],
    })
    world.add(prop, MeshInstance, { mesh: variants[i % variants.length] })
    world.add(prop, MeshMaterial, material)
    if (shadowless) world.add(prop, NotShadowCaster)

    if (type !== PropId.Windmill) return
    if (sailMesh === -1) sailMesh = registry.add({ name: 'Windmill sails', ...sails() })
    spawnSails(world, { x, y, z, yaw, scale }, sailMesh, material)
  }

  obstacles.list.forEach(spawn)
  placeGroundCover(world.resource(Layout), obstacles).forEach(spawn)
}

/** Everything standing on the ground that isn't a soldier: trees, rocks, buildings, crops and grass. */
export const PropsPlugin: Plugin = {
  name: 'RtsProps',
  dependencies: [CelMaterialPlugin],
  systems: [WindmillSystem],
  initialize: spawnProps,
}
