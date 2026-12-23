import { ImageFilterMode, Materials, Meshes, registerImage, StandardMaterial, Transform } from '@dylanebert/shallot'
import type { MeshHandle, Resource, World } from '@dylanebert/shallot'
import type { Image } from '@dylanebert/shallot/rendering'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import {
  FACTIONS,
  SOLDIER_FAR_DISTANCE,
  SOLDIER_FAR_WASH,
  SOLDIER_LOD_DISTANCE,
  UNIT_TYPES,
  UnitTypeId,
} from '../config'
import type { UnitType } from '../config'
import { celMaterial } from '../scene/celMaterial'
import { linear } from '../scene/color'
import { loadGlb } from '../scene/gltf'
import { rgbaImage } from '../scene/image'
import { RtsView } from '../scene/world'

const LOD_DISTANCE_SQ = SOLDIER_LOD_DISTANCE * SOLDIER_LOD_DISTANCE
const FAR_DISTANCE_SQ = SOLDIER_FAR_DISTANCE * SOLDIER_FAR_DISTANCE

/** sRGB hex of the palette cell the models use for team-colored parts (`ACCENT` in their Blender build scripts). */
const TEAM_MARKER = 0xff00ff

export interface SoldierFrames {
  idle: MeshHandle
  run: MeshHandle[]
}

/** The `fx_` frames of a model's glowing parts, drawn on a second entity per soldier. */
export interface GlowModel {
  frames: SoldierFrames
  /** Indexed by `FactionId`. */
  materials: MaterialHandle[]
}

/** One unit type's soldier meshes. */
export interface SoldierModel {
  detail: SoldierFrames
  lod: SoldierFrames
  far: SoldierFrames

  glow: GlowModel | undefined
  /** The palette as exported, with the team marker unpainted. */
  palette: number
  /** Indexed by `FactionId`, each with the team-colored parts in the faction's color. */
  materials: MaterialHandle[]
  /** The same with the color washed over the whole soldier, for the `far` frames. */
  farMaterials: MaterialHandle[]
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

/** Linear RGB, each channel 0 to 1. */
function linearRgb(color: number): [number, number, number] {
  return [linear((color >> 16) / 255), linear(((color >> 8) & 0xff) / 255), linear((color & 0xff) / 255)]
}

// Additive and unlit so the glow brightens whatever is behind it and stays bright in shadow.
function glowMaterial(world: World, palette: number, color: number): MaterialHandle {
  const [r, g, b] = linearRgb(color)

  // Scaled to full brightness, as a dark color would add next to no light.
  const peak = Math.max(r, g, b) || 1

  return world
    .resource(Materials)
    .add(StandardMaterial({ baseColor: [r / peak, g / peak, b / peak, 1], baseColorTexture: palette, unlit: true }), {
      alphaMode: { kind: 'add' },
      cullMode: 'none',
    })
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

/** Linear RGBA that multiplies white armor most of the way to `color`. */
function farWash(color: number): [number, number, number, number] {
  const [r, g, b] = linearRgb(color).map((channel) => 1 - SOLDIER_FAR_WASH * (1 - channel))
  return [r, g, b, 1]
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

/** Which of a `SoldierModel`'s frame sets a soldier at `(x, y, z)` shows. */
export function soldierDetail(camera: Point3, x: number, y: number, z: number): SoldierDetail {
  const distanceSq = (x - camera.x) ** 2 + (y - camera.y) ** 2 + (z - camera.z) ** 2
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

  const frames = (prefix: string): SoldierFrames => ({
    idle: add(`${prefix}idle`),
    run: [...meshes.keys()]
      .filter((name) => name.startsWith(`${prefix}run_`))
      .sort()
      .map(add),
  })

  const nearest = ImageFilterMode.Nearest
  const register = (image: Image): number =>
    registerImage(world, () => image, {
      sampler: { magFilter: nearest, minFilter: nearest, mipmapFilter: nearest },
    })

  const palette = register(images[0])
  const factions = Object.values(FACTIONS).map(({ color }) => ({
    color,
    palette: register(paintTeam(images[0], color, type.model)),
  }))

  return {
    detail: frames(''),
    lod: frames('lod_'),
    far: frames('far_'),

    glow: meshes.has('fx_idle')
      ? { frames: frames('fx_'), materials: factions.map(({ color }) => glowMaterial(world, palette, color)) }
      : undefined,
    palette,
    materials: factions.map((faction) => soldierMaterial(world, faction.palette)),
    farMaterials: factions.map((faction) => soldierMaterial(world, faction.palette, farWash(faction.color))),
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
