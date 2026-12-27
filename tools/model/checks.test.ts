import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { UNIT_TYPES } from '../../src/config'
import { parseGlb } from '../../src/scene/gltf'
import { checkModel } from './checks'

test.each(Object.values(UNIT_TYPES).map((type) => [type.name, type] as const))(
  '%s has a complete model',
  async (_, type) => {
    const file = Bun.file(join(import.meta.dir, '../../public', type.model))

    expect(checkModel(await parseGlb(await file.arrayBuffer()), type)).toEqual([])
  },
)
