import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { UNIT_TYPES } from '../../src/config'
import { parseGlb } from '../../src/scene/gltf'
import { checkModel } from './checks'

test.each(Object.values(UNIT_TYPES).map(({ model }) => model))('%s is a complete soldier model', async (model) => {
  const file = Bun.file(join(import.meta.dir, '../../public', model))

  expect(checkModel(await parseGlb(await file.arrayBuffer()))).toEqual([])
})
