import { ImageFilterMode, Meshes, registerImage, Transform } from '@dylanebert/shallot'
import type { MeshHandle, Resource, World } from '@dylanebert/shallot'
import type { Image } from '@dylanebert/shallot/rendering'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import { FACTIONS, FORMATIONS, SOLDIER_FAR_DISTANCE, SOLDIER_LOD_DISTANCE, UNIT_TYPES, UnitTypeId } from '../config'
import type { Body, UnitType } from '../config'
import { celMaterial } from '../scene/celMaterial'
import { loadGlb } from '../scene/gltf'
import { rgbaImage } from '../scene/image'
import { RtsView } from '../scene/world'
import { TEAM_MARKER } from './teamMarker'

const LOD_DISTANCE_SQ = SOLDIER_LOD_DISTANCE * SOLDIER_LOD_DISTANCE
const FAR_DISTANCE_SQ = SOLDIER_FAR_DISTANCE * SOLDIER_FAR_DISTANCE

export interface SoldierFrames {
  idle: MeshHandle
  run: MeshHandle[]
}

export interface SoldierPoses extends SoldierFrames {
  /** With the shield raised overhead, for unit types with a formation that has a `roof`. */
  cover?: SoldierFrames
}

/** One unit type's soldier meshes. */
export interface SoldierModel {
  detail: SoldierPoses
  lod: SoldierPoses
  far: SoldierPoses

  /** The palette as exported, with the team marker unpainted. */
  palette: number
  /** Indexed by `FactionId`, each with the team-colored parts in the faction's color. */
  materials: MaterialHandle[]
}

/** Indexed by `UnitTypeId`. */
export const SoldierModels: Resource<SoldierModel[]> = { create: () => [] }

export function soldierMaterial(
  world: World,
  palette: number,
  baseColor?: readonly [number, number, number, number],
): MaterialHandle {
  return celMaterial(world, { baseColor, baseColorTexture: palette, perceptualRoughness: 0.6 })
}

/** A copy of the palette with every `TEAM_MARKER` pixel in `color`, so painting a team costs nothing per frame. */
function paintTeam(palette: Image, color: number, model: string): Image {
  const pixels = palette.levels[0].slice()

  let painted = false
  for (let i = 0; i < pixels.length; i += 4) {
    if (((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]) !== TEAM_MARKER) continue
    pixels.set([color >> 16, (color >> 8) & 0xff, color & 0xff], i)
    painted = true
  }

  if (!painted) throw new Error(`${model} has no team-colored parts`)
  return rgbaImage(palette.width, palette.height, pixels)
}

interface Point3 {
  x: number
  y: number
  z: number
}

export function cameraPosition(world: World): Point3 {
  const { translation } = world.storage(Transform)
  const camera = world.resource(RtsView).camera
  return { x: translation.x.get(camera), y: translation.y.get(camera), z: translation.z.get(camera) }
}

export type SoldierDetail = 'detail' | 'lod' | 'far'

/** Which of a `SoldierModel`'s frame sets a soldier of this size at `(x, y, z)` shows. */
export function soldierDetail(camera: Point3, { centerHeight }: Body, x: number, y: number, z: number): SoldierDetail {
  const size = centerHeight / UNIT_TYPES[UnitTypeId.Trooper].body.centerHeight
  const distanceSq = ((x - camera.x) ** 2 + (y - camera.y) ** 2 + (z - camera.z) ** 2) / (size * size)
  if (distanceSq > FAR_DISTANCE_SQ) return 'far'
  return distanceSq > LOD_DISTANCE_SQ ? 'lod' : 'detail'
}

async function loadSoldierModel(world: World, type: UnitType): Promise<SoldierModel> {
  const { meshes, images } = await loadGlb(type.model)
  const registry = world.resource(Meshes)

  const add = (name: string): MeshHandle => {
    const geometry = meshes.get(name)
    if (!geometry) throw new Error(`${type.model} has no mesh "${name}"`)
    return registry.add({ name: `${type.name} ${name}`, ...geometry })
  }

  const cycle = (prefix: string): MeshHandle[] =>
    [...meshes.keys()]
      .filter((name) => name.startsWith(`${prefix}run_`))
      .sort()
      .map(add)

  const roofed = type.formations?.some((formation) => FORMATIONS[formation].roof)
  const frames = (prefix: string): SoldierPoses => ({
    idle: add(`${prefix}idle`),
    run: cycle(prefix),
    cover: roofed ? { idle: add(`${prefix}cover`), run: cycle(`${prefix}cover_`) } : undefined,
  })

  const nearest = ImageFilterMode.Nearest
  const register = (image: Image): number =>
    registerImage(world, () => image, {
      sampler: { magFilter: nearest, minFilter: nearest, mipmapFilter: nearest },
    })

  return {
    detail: frames(''),
    lod: frames('lod_'),
    far: frames('far_'),

    palette: register(images[0]),
    materials: Object.values(FACTIONS).map(({ color }) =>
      soldierMaterial(world, register(paintTeam(images[0], color, type.model))),
    ),
  }
}

export async function loadSoldierModels(world: World): Promise<void> {
  const models = world.resource(SoldierModels)

  await Promise.all(
    Object.values(UnitTypeId).map(async (id) => {
      models[id] = await loadSoldierModel(world, UNIT_TYPES[id])
    }),
  )
}
