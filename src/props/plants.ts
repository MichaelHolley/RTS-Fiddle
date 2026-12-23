import type { PropColor } from '../config'
import { random } from '../random'
import type { Geometry } from '../scene/gltf'
import { column, cone, dome, flatMesh, lumpyBall, moved, strut, turned } from './lowPoly'
import type { Part, Vec3 } from './lowPoly'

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

      // The tip is a slightly wider cone over the last tier, white with snow on cold planets.
      if (tier < tiers - 1) continue
      const tip = base + (height / tiers) * 1.7
      parts.push(cone(TRUNK_SEGMENTS, [tip - (tip - base) * 0.5, radius * 0.56], tip + 0.3, 'needlesTip'))
    }

    return flatMesh(parts)
  })
}

/** A giant with a flared, buttressed foot and layered shelves of needles high above the soldiers' heads. */
export function redwoods(): Geometry[] {
  return [0, 1, 2].map((i) => {
    const rand = random(i + 351)
    const height = 25 + i * 2.5
    const roots = [0, 1, 2, 3, 4].map((root) => {
      const angle = root * 1.26 + rand() * 0.4
      return strut([0, 2.6, 0], [Math.cos(angle) * 1.5, -0.9, Math.sin(angle) * 1.5], [0.5, 0.35], 'bark')
    })

    const shelves = Array.from({ length: 6 }, (_, shelf) => {
      const share = shelf / 6
      const y = 12 + share * (height - 11)
      const shift = (1 - share) * 1.1
      const [color, top] =
        shelf % 2 === 0 ? (['needles', 'needlesLight'] as const) : (['needles', 'needlesTip'] as const)
      return lumpyBall(
        rand,
        [(rand() - 0.5) * 2 * shift, y, (rand() - 0.5) * 2 * shift],
        4.7 * (1 - share * 0.62),
        0.42 + share * 0.4,
        color,
        top,
      )
    })

    const snags = [7, 9.5].map((y, n) => {
      const angle = rand() * 6 + n * 2
      return strut([0, y, 0], [Math.cos(angle) * 2.4, y + 0.7, Math.sin(angle) * 2.4], [0.2, 0.08], 'bark')
    })
    return flatMesh([column(8, [ROOT_DEPTH, 1.25], [height - 1, 0.45], 'bark'), ...roots, ...snags, ...shelves])
  })
}

/** Stands on stilt roots over the swamp, its flat crown hung with moss. */
export function gnarltrees(): Geometry[] {
  return [0, 1, 2].map((i) => {
    const rand = random(i + 421)
    const roots = Array.from({ length: 6 }, (_, root) => {
      const angle = root * 1.05 + rand() * 0.5
      const [x, z] = [Math.cos(angle), Math.sin(angle)]
      const knee: Vec3 = [x * 1.3, 2.4 + rand(), z * 1.3]
      return [strut([0, 5, 0], knee, [0.55, 0.4], 'bark'), strut(knee, [x * 2.1, -1.2, z * 2.1], [0.4, 0.22], 'bark')]
    })

    const bend: Vec3 = [rand() * 2 - 1, 9, rand() * 2 - 1]
    const crown = Array.from({ length: 4 }, (_, limb) => {
      const angle = limb * 1.57 + rand()
      const reach = 3.4 + rand() * 1.6
      const tip: Vec3 = [bend[0] + Math.cos(angle) * reach, 12 + rand() * 1.8, bend[2] + Math.sin(angle) * reach]
      const paint = limb % 2 === 0 ? LUSH : PALE

      const drapes = [0, 1, 2].map((drape) => {
        const [dx, dz] = [Math.cos(angle + drape * 2.1) * 2.2, Math.sin(angle + drape * 2.1) * 2.2]
        const length = 2.6 + rand() * 2.4
        return strut(
          [tip[0] + dx, tip[1] + 0.3, tip[2] + dz],
          [tip[0] + dx, tip[1] - length, tip[2] + dz],
          [0.35, 0.03],
          paint[0],
          undefined,
          3,
        )
      })
      return [strut(bend, tip, [0.6, 0.25], 'bark'), lumpyBall(rand, tip, 3.6, 0.42, ...paint), ...drapes]
    })

    return flatMesh([...roots.flat(), strut([0, 4, 0], bend, [1, 0.7], 'bark', undefined, 6), ...crown.flat()])
  })
}

/** Glowing gills light the ground under a cap as wide as a tent. */
export function mushrooms(): Geometry[] {
  const fungus = (rand: () => number, x: number, z: number, height: number, size: number): Part[] => {
    const lean = (rand() - 0.5) * 0.16
    const parts = [
      column(7, [ROOT_DEPTH, size * 0.3], [height * 0.45, size * 0.17], 'stem'),
      column(7, [height * 0.45, size * 0.17], [height, size * 0.22], 'stem'),
      column(9, [height - size * 0.12, size * 0.55], [height + size * 0.06, size * 0.96], 'spore'),
      dome(9, [0, height + size * 0.06, 0], [size, size * 0.62], 'cap', 'capLight'),
      ...[0.4, 2.3, 4.1].map((angle) => {
        const [sx, sz] = [Math.cos(angle) * size * 0.56, Math.sin(angle) * size * 0.56]
        return dome(5, [sx, height + size * 0.47, sz], [size * 0.15, size * 0.13], 'stem')
      }),
    ]
    return parts.map((part) => moved(turned(part, 'z', lean), [x, 0, z]))
  }

  return [0, 1, 2].map((i) => {
    const rand = random(i + 441)
    const small = [
      [1.6, 0.6, 3.4, 1.7],
      [-1.1, 1.4, 2.2, 1.2],
    ].slice(0, i === 1 ? 1 : 2)
    return flatMesh([
      ...fungus(rand, 0, 0, [10, 13, 7.5][i], [4.4, 5, 3.8][i]),
      ...small.flatMap(([x, z, height, size]) => fungus(rand, x, z, height, size)),
    ])
  })
}

/** Ribbed columns with raised arms, and a fat barrel in bloom. */
export function cacti(): Geometry[] {
  const arm = (angle: number, y: number, reach: number, height: number): Part[] => {
    const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach]
    return [
      strut([0, y, 0], [x, y + 0.4, z], [0.55, 0.6], 'cactus', 'cactusLight', 6),
      strut([x, y, z], [x, y + height, z], [0.62, 0.45], 'cactus', 'cactusLight', 6),
    ]
  }
  const trunkOf = (height: number): Part[] => [
    column(7, [ROOT_DEPTH, 0.85], [height, 0.8], 'cactus'),
    dome(7, [0, height, 0], [0.8, 0.7], 'cactus', 'cactusLight'),
  ]
  return [
    flatMesh([...trunkOf(8.5), ...arm(0.3, 3.4, 1.9, 3.2), ...arm(3.6, 4.6, 1.7, 2.2)]),
    flatMesh([...trunkOf(6), ...arm(1.4, 2.6, 1.8, 2.4)]),
    flatMesh([
      column(8, [ROOT_DEPTH, 1], [1.4, 1.25], 'cactus'),
      dome(8, [0, 1.4, 0], [1.25, 1], 'cactus', 'cactusLight'),
      ...[0, 1.6, 3.2, 4.8].map((a) => dome(5, [Math.cos(a) * 0.5, 2.2, Math.sin(a) * 0.5], [0.24, 0.4], 'flowerCool')),
    ]),
  ]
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

/** A fallen trunk lying along x, as long as its collision shape. */
export function logs(): Geometry[] {
  const lying = (part: Part): Part => moved(turned(part, 'z', Math.PI / 2), [0, 0.75, 0])
  const branch = moved(turned(cone(4, [0, 0.4], 3.4, 'bark'), 'x', 0.7), [1.5, 1.2, 0.3])
  return [
    flatMesh([
      lying(column(TRUNK_SEGMENTS, [-5.6, 1.05], [5.6, 0.8], 'bark', 'moss')),
      lying(turned(column(TRUNK_SEGMENTS, [5.55, 0.8], [5.7, 0.7], 'barkPale'), 'z', Math.PI)),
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

/** Fronds arching out from the middle and drooping at their tips. */
export function ferns(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 921)
    const fronds = Array.from({ length: 8 }, (_, frond) => {
      const angle = frond * 0.785 + rand() * 0.5
      const reach = 0.8 + rand() * 0.35
      const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach]
      const color = frond % 2 === 0 ? 'leaves' : 'leavesPale'
      const crest: Vec3 = [x * 0.6, 0.55 + rand() * 0.2, z * 0.6]
      return [
        strut([0, -0.1, 0], crest, [0.05, 0.15], color, 'leavesLight', 3),
        strut(crest, [x * 1.25, 0.2, z * 1.25], [0.15, 0.02], color, 'leavesLight', 3),
      ]
    })
    return flatMesh(fronds.flat())
  })
}

/** Bulbs that glow at the end of bent stalks. */
export function glowPods(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 941)
    const stalks = Array.from({ length: 4 }, () => {
      const [x, z] = [(rand() - 0.5) * 1.1, (rand() - 0.5) * 1.1]
      const height = 0.45 + rand() * 0.75
      const tip: Vec3 = [x * 1.4, height, z * 1.4]
      return [
        strut([x * 0.6, -0.15, z * 0.6], tip, [0.07, 0.03], 'reed', undefined, 3),
        lumpyBall(rand, tip, 0.13 + rand() * 0.06, 1.25, 'spore'),
      ]
    })
    return flatMesh([...stalks.flat(), lumpyBall(rand, [0, 0.02, 0], 0.4, 0.45, 'leavesPale', 'leavesPaleLight')])
  })
}

/** Tall stems with heavy seed heads. */
export function grain(): Geometry[] {
  const shape = { count: 9, height: 1, width: 0.12, spread: 0.7, lean: 0.2 }
  return [0, 1].map((i) => {
    const rand = random(i + 1001)
    const heads = Array.from({ length: 4 }, () =>
      moved(cone(4, [0, 0.13], 0.45, 'cropLight'), [(rand() - 0.5) * 1.2, 0.75 + rand() * 0.2, (rand() - 0.5) * 1.2]),
    )
    return flatMesh([...blades(rand, shape, 'crop', 'cropLight'), ...heads])
  })
}

/** A rosette around a ripe pod. */
export function podplants(): Geometry[] {
  const rand = random(1101)
  return [
    flatMesh([
      lumpyBall(rand, [0, 0.1, 0], 0.42, 0.5, 'crop', 'cropLight'),
      lumpyBall(rand, [0, 0.36, 0], 0.17, 1.2, 'flowerWarm'),
    ]),
  ]
}
