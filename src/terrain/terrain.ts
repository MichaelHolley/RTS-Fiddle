import { ImageFilterMode, Meshes, MeshInstance, MeshMaterial, registerImage, Transform } from '@dylanebert/shallot'
import type { Plugin, World } from '@dylanebert/shallot'
import type { Image } from '@dylanebert/shallot/rendering'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import { celMaterial, CelMaterialPlugin } from '../scene/celMaterial'
import type { Geometry } from '../scene/gltf'
import { waterMaterial, WaterMaterialPlugin } from '../scene/waterMaterial'
import { Terrain } from './heightmap'
import { riverGeometry } from './river'
import { backdropColors, backdropGeometry, groundColors, terrainGeometry } from './terrainMesh'

const NEAREST = ImageFilterMode.Nearest
const LINEAR = ImageFilterMode.Linear

function spawnMesh(world: World, name: string, geometry: Geometry, material: MaterialHandle): void {
  const entity = world.create()
  world.add(entity, Transform)
  world.add(entity, MeshInstance, { mesh: world.resource(Meshes).add({ name, ...geometry }) })
  world.add(entity, MeshMaterial, material)
}

function groundMaterial(world: World, paint: () => Image): MaterialHandle {
  // Nearest when magnified so ground pixels stay crisp squares up close; mipmapped when minified so they don't shimmer far away.
  const texture = registerImage(world, paint, {
    sampler: { magFilter: NEAREST, minFilter: LINEAR, mipmapFilter: LINEAR },
  })
  return celMaterial(world, { baseColorTexture: texture, perceptualRoughness: 0.95 })
}

function spawnGround(world: World): void {
  const map = world.resource(Terrain)
  const { land } = map

  const ground = groundMaterial(world, () => groundColors(map))
  spawnMesh(world, 'terrain', terrainGeometry(map), ground)

  const backdrop = groundMaterial(world, () => backdropColors(map))
  spawnMesh(world, 'backdrop', backdropGeometry(map), backdrop)

  const { river } = land.layout
  if (river) spawnMesh(world, 'river', riverGeometry(river, land), waterMaterial(world))
}

/** The procedural ground, its river and the land around the map, all from the map seed. */
export const TerrainPlugin: Plugin = {
  name: 'RtsTerrain',
  dependencies: [CelMaterialPlugin, WaterMaterialPlugin],
  initialize: spawnGround,
}
