import { random } from '../random'
import type { Geometry } from '../scene/gltf'
import { block, box, column, dome, flatMesh, loft, lumpyBall, moved, strut, turned, vault } from './lowPoly'
import type { Part, Vec3 } from './lowPoly'

const FOOTING = 1.2

/** A round bar lying along x from `from` to `to`, seen from the end as `segments` sides. */
const lying = (
  [from, to]: readonly [number, number],
  [start, end]: readonly [number, number],
  [y, z]: readonly [number, number],
  color: Part['color'],
  top?: Part['top'],
  segments = 8,
): Part => strut([from, y, z], [to, y, z], [start, end], color, top, segments)

/** A small transport on its landing legs, nose towards +x, wings folded up. */
export function shuttles(): Geometry[] {
  const hull = [
    loft(
      { x: -4.4, y: 1.3, width: 2.8, height: 2.2 },
      { x: -2.6, y: 1.1, width: 3.5, height: 2.6 },
      'hull',
      'hullLight',
    ),
    loft({ x: -2.6, y: 1.1, width: 3.5, height: 2.6 }, { x: 2, y: 1.1, width: 3.1, height: 2.4 }, 'hull', 'hullLight'),
    loft({ x: 2, y: 1.1, width: 3.1, height: 2.4 }, { x: 5.4, y: 1.35, width: 1.3, height: 0.7 }, 'hull', 'hullLight'),
    loft({ x: 2.2, y: 2.7, width: 2.3, height: 0.85 }, { x: 4, y: 2.15, width: 1.7, height: 0.62 }, 'glass', 'glass'),
    loft({ x: -4, y: 3.5, width: 0.9, height: 0.5 }, { x: 1.4, y: 3.5, width: 0.7, height: 0.12 }, 'trim', 'trimLight'),
    box([-0.2, 1.75, 0], [3.4, 0.4, 3.52], 'trim'),
    box([-4.4, 1.5, 0], [0.1, 1.7, 1.8], 'shadow'),
  ]

  const sides = [-1, 1].flatMap((side) => {
    const engine = [
      lying([-4.9, -1], [0.72, 0.85], [2.1, side * 2.05], 'metal', 'metalLight'),
      lying([-1, -0.5], [0.85, 0.5], [2.1, side * 2.05], 'hullDark', 'metalLight'),
      lying([-5, -4.88], [0.5, 0.55], [2.1, side * 2.05], 'power'),
    ]
    const wing = [
      turned(block([-1.6, 0, 0], 4.3, [3.6, 0.32], [1.5, 0.18], 'hull', 'hullLight'), 'x', side * 0.3),
      turned(block([-1.6, 3, 0], 0.5, [2.2, 0.36], [1.95, 0.32], 'trim'), 'x', side * 0.3),
    ].map((part) => moved(part, [0, 3, side * 1.5]))
    const legs = [strut([-2.6, 1.3, side * 1.2], [-3, 0.1, side * 1.8], [0.17, 0.13], 'hullDark')]
    const feet = [block([-3, -0.3, side * 1.8], 0.45, [0.9, 0.7], [0.5, 0.4], 'hullDark', 'metalLight')]
    return [...engine, ...wing, ...legs, ...feet]
  })
  const noseLeg = [
    strut([3, 1.3, 0], [3.3, 0.1, 0], [0.16, 0.12], 'hullDark'),
    block([3.3, -0.3, 0], 0.45, [0.9, 0.7], [0.5, 0.4], 'hullDark', 'metalLight'),
  ]
  return [flatMesh([...hull, ...sides, ...noseLeg])]
}

/** An open hover car nose towards +x, floating on lit repulsor pads, and a flatbed hauler. */
export function speeders(): Geometry[] {
  const pads = (xs: readonly number[]): Part[] =>
    xs.map((x) => moved(column(6, [0.3, 0.32], [0.42, 0.4], 'power'), [x, 0, 0]))

  const speeder = [
    ...pads([-1, 0.7]),
    loft(
      { x: -1.7, y: 0.5, width: 1.5, height: 0.55 },
      { x: 0.5, y: 0.42, width: 1.5, height: 0.6 },
      'trim',
      'trimLight',
    ),
    loft(
      { x: 0.5, y: 0.42, width: 1.5, height: 0.6 },
      { x: 2.3, y: 0.5, width: 0.6, height: 0.2 },
      'trim',
      'trimLight',
    ),
    box([-0.3, 0.95, 0], [1.3, 0.12, 1.1], 'shadow', 'shadow'),
    moved(turned(box([0, 0, 0], [0.08, 0.5, 1.2], 'glass'), 'z', 0.5), [0.5, 1, 0]),
    ...[-1, 1].map((side) => lying([-2, -0.5], [0.24, 0.3], [0.95, side * 0.95], 'metal', 'metalLight', 6)),
    ...[-1, 1].map((side) => lying([-2.05, -1.98], [0.16, 0.16], [0.95, side * 0.95], 'warning', undefined, 6)),
  ]

  const hauler = [
    ...pads([-1.2, 0, 1.2]),
    box([-0.4, 0.45, 0], [3.2, 0.25, 1.6], 'hullDark', 'metalLight'),
    block([1.65, 0.45, 0], 1.2, [1, 1.6], [0.6, 1.3], 'hull', 'hullLight'),
    block([1.85, 0.95, 0], 0.45, [0.72, 1.3], [0.6, 1.2], 'glass'),
    box([-1.3, 0.7, 0.2], [1, 0.75, 1], 'cargo', 'cargoLight'),
    box([-0.2, 0.7, -0.15], [0.9, 0.55, 1.1], 'cargo', 'cargoLight'),
  ]
  return [flatMesh(speeder), flatMesh(hauler)]
}

/** Armoured gun emplacement with twin barrels, aimed along +z. */
export function turrets(): Geometry[] {
  const barrels = [-0.42, 0.42].flatMap((x) => [
    strut([x, 2.05, 0.6], [x, 2.35, 3.3], [0.17, 0.13], 'hullDark', 'metalLight', 6),
    strut([x, 2.32, 3.05], [x, 2.37, 3.45], [0.2, 0.2], 'metal', 'metalLight', 6),
  ])
  return [
    flatMesh([
      column(8, [-FOOTING, 1.75], [0.55, 1.6], 'hullDark', 'metalLight'),
      column(8, [0.55, 1], [1.25, 0.85], 'metal', 'metalLight'),
      block([0, 1.25, -0.1], 1.35, [2.2, 2.3], [1.5, 1.3], 'hull', 'hullLight'),
      block([0, 1.25, -0.1], 0.3, [2.26, 2.36], [2.14, 2.22], 'trim'),
      box([0, 2.05, 0.62], [0.9, 0.12, 0.3], 'warning'),
      dome(6, [0.4, 2.6, -0.3], [0.3, 0.3], 'glass'),
      ...barrels,
    ]),
  ]
}

/** Chest-high blast cover along x: sloped armour with hazard paint and a lamp at each end. */
export function barricades(): Geometry[] {
  return [0, 1].map((i) => {
    const plates = [-1.6, 0, 1.6].map((x) =>
      block(
        [x, -FOOTING, 0],
        FOOTING + 1.25,
        [1.55, 1.35],
        [1.4, 0.4],
        i === 1 && x === 0 ? 'char' : 'hull',
        'hullLight',
      ),
    )
    return flatMesh([
      ...plates,
      ...[-1.6, 1.6].map((x) => block([x, 0.55, 0], 0.25, [1.52, 0.82], [1.5, 0.72], 'trim')),
      ...[-2.3, 2.3].map((x) => box([x, 0.9, 0], [0.14, 0.25, 0.14], 'lamp')),
    ])
  })
}

/** Stacked cargo containers, some with a lit control panel. */
export function crates(): Geometry[] {
  const crate = ([x, y, z]: Vec3, [w, h, d]: Vec3, kind: 'cargo' | 'hull' | 'trim'): Part[] => {
    const top = ({ cargo: 'cargoLight', hull: 'hullLight', trim: 'trimLight' } as const)[kind]
    return [
      box([x, y, z], [w, h, d], kind, top),
      ...[-1, 1].map((side) =>
        box([x + side * w * 0.36, y - 0.01, z], [0.12, h + 0.05, d + 0.08], 'hullDark', 'metalLight'),
      ),
    ]
  }
  return [
    flatMesh([
      ...crate([-0.6, -0.1, 0], [1.3, 1.05, 1.2], 'cargo'),
      ...crate([0.75, -0.1, 0.1], [1.2, 0.85, 1], 'hull'),
      ...crate([-0.35, 0.95, 0], [1.1, 0.7, 0.9], 'trim'),
      box([-0.6, 0.35, 0.62], [0.3, 0.2, 0.06], 'power'),
    ]),
    flatMesh([
      ...crate([0, -0.1, 0], [2.7, 1.2, 1.3], 'cargo'),
      box([0, 0.45, 0.68], [0.5, 0.22, 0.06], 'warning'),
      ...crate([0.6, 1.1, -0.05], [0.9, 0.55, 0.8], 'hull'),
    ]),
    flatMesh([
      ...[-0.75, 0.1].map((x) => moved(column(7, [-0.2, 0.42], [1.1, 0.42], 'trim', 'metalLight'), [x, 0, -0.2])),
      ...crate([1, -0.1, 0.1], [0.9, 0.9, 1], 'cargo'),
      moved(column(7, [-0.2, 0.42], [1.1, 0.42], 'hull', 'metalLight'), [-0.3, 0, 0.55]),
    ]),
  ]
}

/** The front half of a crashed starship: nose buried towards +x, broken open behind. */
export function wreckHulls(): Geometry[] {
  const rand = random(131)
  const [low, high] = [0.6, 2.6]
  const at = (x: number): number => high + ((low - high) * (x + 7)) / 14

  const body = [
    strut([-5.2, at(-5.2), 0], [2.6, at(2.6), 0], [3, 2.9], 'hull', 'hullLight', 8),
    strut([2.6, at(2.6), 0], [7.4, at(7.4) - 0.5, 0], [2.9, 1.2], 'hull', 'hullLight', 8),
    strut([-2.1, at(-2.1), 0], [-1.4, at(-1.4), 0], [3.12, 3.12], 'trim', 'trimLight', 8),
    strut([2, at(2), 0], [2.4, at(2.4), 0], [3.05, 3.05], 'char', 'charLight', 8),
  ]
  // The torn end: a dark hollow, bare ribs sticking out of it and cables still sparking.
  const hollow = strut([-5.3, at(-5.3), 0], [-5.15, at(-5.15), 0], [2.7, 2.7], 'shadow', 'shadow', 8)
  const ribs = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2 + 0.4
    const [y, z] = [Math.sin(angle) * 2.8, Math.cos(angle) * 2.8]
    const length = 0.7 + rand() * 2
    return strut([-5, at(-5) + y, z], [-5.2 - length, at(-5.2) + y * 0.95, z * 0.95], [0.2, 0.08], 'char', 'charLight')
  })
  const sparks = [
    box([-5.45, 2.4, 0.9], [0.16, 0.7, 0.16], 'warning'),
    box([-5.45, 1.8, -1.1], [0.16, 0.45, 0.4], 'warning'),
  ]

  const windows = [-3.6, -0.4, 0.9].flatMap((x) =>
    [-1, 1].map((side) => box([x, at(x) + 0.7, side * 2.7], [0.75, 0.42, 0.24], 'glass')),
  )
  const fin = [
    turned(block([0, 0, 0], 4.2, [3.4, 0.4], [1.2, 0.2], 'hull', 'hullLight'), 'z', 0.3),
    turned(block([0, 2.8, 0], 0.6, [1.95, 0.42], [1.65, 0.38], 'trim'), 'z', 0.3),
  ].map((part) => moved(part, [-3, 4.6, 0]))
  const stub = block([-0.8, 1, 3], 0.45, [3.4, 1.6], [3, 1.4], 'char', 'charLight')

  const soil = Array.from({ length: 7 }, (_, i) => {
    const angle = -1.4 + i * 0.47
    return lumpyBall(
      rand,
      [5.6 + Math.cos(angle) * 2, 0, Math.sin(angle) * 2.5],
      0.9 + rand() * 0.4,
      0.7,
      'char',
      'charLight',
    )
  })
  return [flatMesh([...body, hollow, ...ribs, ...sparks, ...windows, ...fin, stub, ...soil])]
}

/** An engine torn off its ship, still hot inside. */
export function wreckEngines(): Geometry[] {
  const parts = [
    column(9, [-1.4, 1.5], [1.6, 1.65], 'metal', 'metalLight'),
    column(9, [0.2, 1.72], [0.6, 1.74], 'trim'),
    column(9, [1.6, 1.65], [2.6, 1.25], 'hullDark'),
    column(9, [2.6, 1.05], [2.64, 1.05], 'magma', 'magma'),
    ...[0, 1, 2].map((i) => turned(box([1.65, -0.6, 0], [0.3, 1.8, 0.5], 'char', 'charLight'), 'y', i * 2.1)),
  ]
  return [flatMesh(parts.map((part) => turned(part, 'x', 0.75)))]
}

/** Sheets of torn hull standing in the ground. */
export function hullPlates(): Geometry[] {
  return [0, 1, 2].map((i) => {
    const lean = [0.35, -0.5, 0.75][i]
    const plate = [
      block([0, -0.8, 0], 2.2 + i * 0.5, [3, 0.18], [1.5 + i * 0.4, 0.14], 'hull', 'hullLight'),
      block([-0.2, 0.3, 0], 0.4, [2.3, 0.24], [2.1, 0.22], i === 1 ? 'trim' : 'char', 'charLight'),
      strut([-1, -0.3, -0.1], [-0.6, 1.4, -0.14], [0.1, 0.07], 'hullDark'),
      strut([1, -0.3, -0.1], [0.5, 1.4, -0.14], [0.1, 0.07], 'hullDark'),
    ]
    return flatMesh(plate.map((part) => turned(turned(part, 'z', 0.12 * (i - 1)), 'x', lean)))
  })
}

/** A four-legged war machine brought down on its belly, legs folded and head in the dirt. */
export function walkerWrecks(): Geometry[] {
  const tipped = (part: Part): Part => moved(turned(turned(part, 'z', -0.16), 'x', 0.13), [0, 0.35, 0])
  const body = [
    loft({ x: -2.7, y: 0.4, width: 2.2, height: 1.8 }, { x: -1.7, y: 0, width: 3.1, height: 2.8 }, 'hull', 'hullLight'),
    loft({ x: -1.7, y: 0, width: 3.1, height: 2.8 }, { x: 1.7, y: 0, width: 3.1, height: 2.8 }, 'hull', 'hullLight'),
    loft(
      { x: 1.7, y: 0.4, width: 2.7, height: 1.9 },
      { x: 2.3, y: 0.7, width: 1.6, height: 1.2 },
      'hullDark',
      'metalLight',
    ),
    box([-0.4, 1, 0], [3, 0.5, 3.2], 'trim'),
    box([-0.7, 2.75, 0.3], [1.5, 0.12, 1.3], 'shadow', 'shadow'),
    vault([0.9, 2.75, -0.4], [1, 0.5, 1.1], 'char', 'charLight'),
  ].map(tipped)

  const legs = [
    [1.4, 1.5, 2.5, 3.1, 2.2],
    [1.4, -1.5, 2.8, 1.4, -2.3],
    [-1.4, 1.5, -2.6, 2.5, 2.2],
    [-1.4, -1.5, -2.2, 3.4, -2.1],
  ].flatMap(([x, z, kneeX, kneeY, kneeZ]) => {
    const footX = kneeX + Math.sign(kneeX) * 1.2
    return [
      strut([x, 1.2, z], [kneeX, kneeY, kneeZ], [0.38, 0.3], 'hullDark', 'metalLight', 6),
      lumpyBall(random(141), [kneeX, kneeY, kneeZ], 0.42, 1, 'metal', 'metalLight'),
      strut([kneeX, kneeY, kneeZ], [footX, 0.2, kneeZ], [0.3, 0.24], 'hull', 'hullLight', 6),
      block([footX, -0.4, kneeZ], 0.75, [1.2, 1.1], [0.7, 0.6], 'hullDark', 'metalLight'),
    ]
  })

  const head = [
    strut([2.2, 1.4, 0], [3.2, 0.9, 0.3], [0.45, 0.4], 'hullDark', 'metalLight', 6),
    loft(
      { x: 3, y: 0.1, width: 1.6, height: 1.4 },
      { x: 4.5, y: -0.2, width: 1.1, height: 0.9 },
      'hull',
      'hullLight',
      0.3,
    ),
    box([3.9, 0.65, 0.3], [0.7, 0.22, 1.5], 'glass'),
    strut([4.2, 0.1, 0.9], [5.3, -0.2, 1.1], [0.1, 0.08], 'hullDark'),
  ]
  return [flatMesh([...body, ...legs, ...head])]
}
