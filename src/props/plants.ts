import type { PropColor } from '../config'
import { random } from '../random'
import type { Geometry } from '../scene/gltf'
import { column, cone, flatMesh, lumpyBall, moved, turned } from './lowPoly'
import type { Part } from './lowPoly'

/** Tree meshes have trunks one unit in radius, the size of their collision circle, and start below ground for slopes. */
const ROOT_DEPTH = -1
const TRUNK_SEGMENTS = 7

const CANOPY_FLATTEN = 0.8
const CANOPY_JITTER = 1.5

/** Canopy blobs as [x, y, z, radius], in units of the trunk radius. */
type Blob = readonly [number, number, number, number]
type Paint = readonly [shade: PropColor, sunlit: PropColor]

const LUSH: Paint = ['leaves', 'leavesLight']
const DRY: Paint = ['leavesDry', 'leavesDryLight']
const PALE: Paint = ['leavesPale', 'leavesPaleLight']

const OAKS: readonly { blobs: readonly Blob[]; paint: Paint }[] = [
  {
    blobs: [
      [0, 15, 0, 7],
      [4.5, 13.5, 1.5, 4.5],
      [-3.5, 14, -2.5, 5],
      [1, 19.5, -1, 4.5],
    ],
    paint: LUSH,
  },
  {
    blobs: [
      [0, 14, 0, 8],
      [-6, 13, 1, 4.5],
      [5, 15, -3, 5],
      [2, 18, 4, 4.5],
      [-2, 20, -1, 4],
    ],
    paint: LUSH,
  },
  {
    blobs: [
      [0, 15, 0, 6.5],
      [3.5, 14, -3, 4.5],
      [-3, 18, 1, 5],
    ],
    paint: DRY,
  },
]

const trunk = (height: number, tip: number, color: PropColor): Part =>
  column(TRUNK_SEGMENTS, [ROOT_DEPTH, 1.15], [height, tip], color)

function canopy(rand: () => number, blobs: readonly Blob[], [color, top]: Paint, stretch: number): Part[] {
  const shift = (): number => (rand() - 0.5) * 2 * CANOPY_JITTER
  return blobs.map(([x, y, z, radius]) =>
    lumpyBall(rand, [x + shift(), y + shift() / 2, z + shift()], radius, stretch, color, top),
  )
}

export function oaks(): Geometry[] {
  return OAKS.map(({ blobs, paint }, i) =>
    flatMesh([trunk(12, 0.8, 'bark'), ...canopy(random(i + 101), blobs, paint, CANOPY_FLATTEN)]),
  )
}

/** Slender, with a pale trunk ringed in dark bark and small airy canopies. */
export function birches(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 201)
    const scars = [4, 8.5, 12].map((y) => column(TRUNK_SEGMENTS, [y, 1.05], [y + 0.7, 1.02], 'barkDead'))
    const blobs: Blob[] = [
      [0, 20, 0, 5.5],
      [2.5, 25, 1, 4.6],
      [-1.5, 30, -1, 3.6],
      [-3.5, 17, 2, 3.4],
    ]
    return flatMesh([trunk(22, 0.6, 'barkPale'), ...scars, ...canopy(rand, blobs, PALE, 1.1)])
  })
}

/** Stacked cones, each wider than the one above; the tiers differ so a pine wood doesn't look stamped. */
export function pines(): Geometry[] {
  return [3, 4, 5].map((tiers, i) => {
    const rand = random(i + 301)
    const parts = [trunk(8, 0.8, 'bark')]
    const height = 16 + tiers * 3.6

    for (let tier = 0; tier < tiers; tier++) {
      const share = tier / tiers
      const base = 4.5 + share * height * 0.78
      const radius = (6.4 - i * 0.4) * (1 - share * 0.72)
      const part = cone(
        TRUNK_SEGMENTS,
        [base, radius],
        base + (height / tiers) * 1.7,
        tier % 2 === 0 ? 'needles' : 'needlesLight',
      )
      parts.push(turned(part, 'y', rand() * Math.PI))

      // The tip is a slightly wider cone over the last tier, white with snow in winter.
      if (tier < tiers - 1) continue
      const tip = base + (height / tiers) * 1.7
      parts.push(cone(TRUNK_SEGMENTS, [tip - (tip - base) * 0.5, radius * 0.56], tip + 0.3, 'needlesTip'))
    }

    return flatMesh(parts)
  })
}

/** A tall narrow column of leaves, planted beside farms and rivers. */
export function poplars(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 401)
    const paint = i === 0 ? LUSH : PALE
    return flatMesh([
      trunk(8, 0.8, 'bark'),
      lumpyBall(rand, [0, 17, 0], 4.4, 2.7, ...paint),
      lumpyBall(rand, [0.4, 25, 0.2], 3, 2.6, ...paint),
    ])
  })
}

/** Bare branches reaching up from a leaning trunk. */
export function deadTrees(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 501)
    const branches = Array.from({ length: 5 }, (_, branch) => {
      const lean = 0.6 + rand() * 0.5
      const part = turned(cone(4, [0, 0.45], 6 + rand() * 4, 'barkDead'), 'z', lean)
      return moved(turned(part, 'y', branch * 2.4 + rand()), [0, 7 + branch * 1.7, 0])
    })
    return flatMesh([trunk(10, 0.75, 'barkDead'), moved(cone(5, [0, 0.75], 9, 'barkDead'), [0, 10, 0]), ...branches])
  })
}

export function stumps(): Geometry[] {
  return [
    flatMesh([
      column(TRUNK_SEGMENTS, [ROOT_DEPTH, 1.25], [1.5, 0.95], 'bark', 'woodLight'),
      moved(turned(cone(4, [0, 0.4], 1.6, 'bark'), 'z', -1.3), [0.5, 0.2, 0.3]),
      moved(turned(cone(4, [0, 0.4], 1.6, 'bark'), 'z', 1.35), [-0.5, 0.2, -0.3]),
    ]),
  ]
}

/** A fallen trunk lying along x, as long as its collision shape. */
export function logs(): Geometry[] {
  const lying = (part: Part): Part => moved(turned(part, 'z', Math.PI / 2), [0, 0.75, 0])
  const branch = moved(turned(cone(4, [0, 0.4], 3.4, 'bark'), 'x', 0.7), [1.5, 1.2, 0.3])
  return [
    flatMesh([
      lying(column(TRUNK_SEGMENTS, [-5.6, 1.05], [5.6, 0.8], 'bark', 'moss')),
      lying(turned(column(TRUNK_SEGMENTS, [5.55, 0.8], [5.7, 0.7], 'woodLight'), 'z', Math.PI)),
      branch,
    ]),
  ]
}

export function bushes(): Geometry[] {
  const paints = [LUSH, DRY, PALE]
  return paints.map((paint, i) => {
    const rand = random(i + 601)
    return flatMesh([
      lumpyBall(rand, [0, 0.35, 0], 0.85, 0.8, ...paint),
      lumpyBall(rand, [0.65, 0.25, 0.3], 0.55, 0.8, ...paint),
      lumpyBall(rand, [-0.5, 0.25, -0.45], 0.6, 0.8, ...paint),
    ])
  })
}

interface Blades {
  count: number
  height: number
  width: number
  spread: number
  lean: number
}

/** Thin three-sided spikes leaning outward from a common root. */
function blades(rand: () => number, shape: Blades, color: PropColor, top: PropColor = color): Part[] {
  const { count, height, width, spread, lean } = shape
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + rand()
    const reach = spread * (0.3 + rand() * 0.7)
    const blade = cone(3, [-0.15, width], height * (0.7 + rand() * 0.4), i % 2 ? top : color, undefined, false)
    const leaning = turned(turned(blade, 'z', -lean * rand()), 'y', -angle)
    return moved(leaning, [Math.cos(angle) * reach, 0, Math.sin(angle) * reach])
  })
}

export function grassTufts(): Geometry[] {
  const shape = { count: 12, height: 0.5, width: 0.08, spread: 0.6, lean: 0.6 }
  return [0, 1, 2].map((i) => flatMesh(blades(random(i + 701), shape, 'grass', 'grassLight')))
}

export function flowers(): Geometry[] {
  const colors: PropColor[] = ['flowerWarm', 'flowerCool', 'flowerPale']
  return colors.map((color, i) => {
    const rand = random(i + 801)
    const heads = Array.from({ length: 7 }, () => {
      const [x, y, z] = [(rand() - 0.5) * 1.8, 0.3 + rand() * 0.25, (rand() - 0.5) * 1.8]
      const stalk = cone(3, [-0.1, 0.04], y, 'grass', undefined, false)
      return [moved(stalk, [x, 0, z]), moved(cone(5, [0.08, 0.15], 0, color), [x, y, z])]
    })
    const leaves = { count: 4, height: 0.35, width: 0.08, spread: 0.7, lean: 0.5 }
    return flatMesh([...heads.flat(), ...blades(rand, leaves, 'grass', 'grassLight')])
  })
}

export function reeds(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 901)
    const heads = Array.from({ length: 3 }, () => {
      const [x, z] = [(rand() - 0.5) * 0.7, (rand() - 0.5) * 0.7]
      const height = 1.4 + rand() * 0.4
      const stalk = cone(3, [-0.4, 0.05], height, 'reed', undefined, false)
      return [moved(stalk, [x, 0, z]), moved(column(4, [height - 0.45, 0.08], [height, 0.06], 'reedHead'), [x, 0, z])]
    })
    const stems = { count: 7, height: 1.4, width: 0.07, spread: 0.5, lean: 0.25 }
    return flatMesh([...heads.flat(), ...blades(rand, stems, 'reed', 'grassLight')])
  })
}

export function wheat(): Geometry[] {
  const shape = { count: 11, height: 1, width: 0.13, spread: 0.75, lean: 0.25 }
  return [0, 1].map((i) => flatMesh(blades(random(i + 1001), shape, 'wheat', 'wheatLight')))
}

export function cabbages(): Geometry[] {
  const rand = random(1101)
  return [flatMesh([lumpyBall(rand, [0, 0.16, 0], 0.36, 0.75, 'cabbage', 'cabbageLight')])]
}
