import { Devices, MeshMaterial, Transform } from '@dylanebert/shallot'
import type { Resource, System, World } from '@dylanebert/shallot'
import type { MaterialHandle } from '@dylanebert/shallot/standard/rendering'
import { KEYS } from '../config'
import { anyKey } from '../input/keys'
import { Soldier, Unit } from './components'
import { cameraPosition, soldierDetail, soldierMaterial, SoldierModels } from './model'

const LOD_DEBUG_TINT = [1, 0.1, 1, 1] as const
const FAR_DEBUG_TINT = [0.1, 1, 1, 1] as const

const SOLDIERS = [Soldier]

/** Indexed by `UnitTypeId`. */
const LodDebugMaterials: Resource<{ lod: MaterialHandle; far: MaterialHandle }[]> = {
  create: (world) =>
    world.resource(SoldierModels).map((model) => ({
      lod: soldierMaterial(world, model.palette, LOD_DEBUG_TINT),
      far: soldierMaterial(world, model.palette, FAR_DEBUG_TINT),
    })),
}

/** Debug view: L tints soldiers drawn with the LOD mesh magenta and with the far mesh cyan. */
export const SoldierLod: Resource<{ highlight: boolean; lod: number; far: number }> = {
  create: () => ({ highlight: false, lod: 0, far: 0 }),
}

function paintSoldiers(world: World): void {
  const state = world.resource(SoldierLod)
  if (anyKey(world.resource(Devices).keys.pressed, KEYS.lodDebug)) state.highlight = !state.highlight

  const models = world.resource(SoldierModels)
  const tints = world.resource(LodDebugMaterials)
  const units = world.storage(Unit)
  const soldiers = world.storage(Soldier)
  const { translation } = world.storage(Transform)
  const { material } = world.storage(MeshMaterial)
  const camera = cameraPosition(world)

  state.lod = 0
  state.far = 0
  for (const eid of world.query(SOLDIERS)) {
    const detail = soldierDetail(camera, translation.x.get(eid), translation.y.get(eid), translation.z.get(eid))
    if (detail !== 'detail') state[detail]++

    const unit = soldiers.unit.get(eid)
    const type = units.type.get(unit)
    const model = models[type]
    const paints = detail === 'far' ? model.farMaterials : model.materials

    const tinted = state.highlight && detail !== 'detail'
    const wanted = (tinted ? tints[type][detail] : paints[units.faction.get(unit)]).material

    if (material.get(eid) !== wanted) material.set(eid, wanted)
  }
}

/** Picks each soldier's material: its faction's paint for its distance, or the LOD debug tint. */
export const PaintSystem: System = {
  name: 'soldierPaint',
  group: 'simulation',
  update: paintSoldiers,
}
