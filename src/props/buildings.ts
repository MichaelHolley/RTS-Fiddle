import type { PropColor } from '../config'
import { random } from '../random'
import type { Geometry } from '../scene/gltf'
import { box, column, cone, flatMesh, gable, lumpyBall, moved, turned } from './lowPoly'
import type { Part } from './lowPoly'

/** Metres a building's stone footing reaches into the ground, so no corner hangs in the air. */
const FOOTING = 1.2
const HALF_TURN = Math.PI

/** Metres above the ground and in front of the tower where a windmill's sails turn. */
export const SAIL_HUB = { height: 8.6, front: 2.75 }

interface House {
  width: number
  depth: number
  wall: number
  roof: number
  roofColor: PropColor
  roofTop: PropColor
}

/** Plastered walls in a timber frame under a deep gable roof; the door is on the +z side. */
function house({ width, depth, wall, roof, roofColor, roofTop }: House): Part[] {
  const front = depth / 2
  const posts = [-1, -0.36, 0.36, 1].flatMap((at) =>
    [-1, 1].map((side) => box([at * (width / 2 - 0.1), 0.4, side * front], [0.24, wall - 0.4, 0.14], 'woodDark')),
  )
  const beams = [-1, 1].map((side) => box([0, wall * 0.62, side * front], [width, 0.2, 0.12], 'woodDark'))
  const windows = [-1, 1].flatMap((side) => [
    box([side * width * 0.33, 1.2, front], [0.7, 0.75, 0.16], 'shadow'),
    box([side * width * 0.33, 1.2, -front], [0.7, 0.75, 0.16], 'shadow'),
  ])

  return [
    box([0, -FOOTING, 0], [width + 0.2, FOOTING + 0.45, depth + 0.2], 'rock', 'rockLight'),
    box([0, 0.4, 0], [width, wall - 0.4, depth], 'plaster'),
    gable([0, wall, 0], [width, roof * 0.86, depth], 'plaster'),
    ...posts,
    ...beams,
    ...windows,
    box([0, 0.3, front], [1.1, 2, 0.2], 'wood'),
    ...roofing(width, depth, wall, roof, roofColor, roofTop),
  ]
}

/** Two sloping slabs that overhang the walls. */
function roofing(width: number, depth: number, wall: number, height: number, color: PropColor, top: PropColor): Part[] {
  const pitch = Math.atan2(height, depth / 2)
  const slope = Math.hypot(height, depth / 2) + 0.75
  return [-1, 1].map((side) => {
    const slab = box([0, 0, (side * slope) / 2], [width + 0.9, 0.34, slope], color, top)
    return moved(turned(slab, 'x', side * pitch), [0, wall + height, 0])
  })
}

const chimney = (x: number, top: number): Part => box([x, 1, -0.9], [0.75, top - 1, 0.75], 'rock', 'shadow')

export function cottages(): Geometry[] {
  const thatched = { roofColor: 'thatch', roofTop: 'thatchLight' } as const
  const tiled = { roofColor: 'slate', roofTop: 'slateLight' } as const
  return [
    flatMesh([...house({ width: 7, depth: 4.8, wall: 2.7, roof: 2.9, ...thatched }), chimney(2.2, 6)]),
    flatMesh([...house({ width: 6.4, depth: 4.8, wall: 3.1, roof: 2.6, ...tiled }), chimney(-1.9, 6.2)]),
    flatMesh([...house({ width: 7.2, depth: 5, wall: 2.6, roof: 3.2, ...thatched }), chimney(-2.4, 6.3)]),
  ]
}

/** A long timber barn with a hay loft, open doors and a steep roof. */
export function barns(): Geometry[] {
  const [width, depth, wall, roof] = [11, 5.8, 3.4, 3.4]
  const planks = Array.from({ length: 9 }, (_, i) => (i - 4) * 1.32).flatMap((x) =>
    [-1, 1].map((side) => box([x, 0.3, (side * depth) / 2], [0.16, wall - 0.3, 0.12], 'woodDark')),
  )
  return [
    flatMesh([
      box([0, -FOOTING, 0], [width + 0.2, FOOTING + 0.4, depth + 0.2], 'rock', 'rockLight'),
      box([0, 0.3, 0], [width, wall - 0.3, depth], 'wood'),
      gable([0, wall, 0], [width, roof * 0.88, depth], 'wood'),
      ...planks,
      box([0, 0.2, depth / 2], [2.7, 2.8, 0.22], 'shadow'),
      box([-2.1, 0.2, depth / 2 + 0.12], [1.35, 2.8, 0.14], 'woodLight'),
      box([2.1, 0.2, depth / 2 + 0.12], [1.35, 2.8, 0.14], 'woodLight'),
      lumpyBall(random(11), [0, 0.6, depth / 2], 0.9, 0.9, 'hay', 'hayLight'),
      ...roofing(width, depth, wall, roof, 'slate', 'slateLight'),
    ]),
  ]
}

/** A stone tower mill; its sails are a mesh of their own because they turn. */
export function windmills(): Geometry[] {
  const { height, front } = SAIL_HUB
  const axle = moved(turned(column(6, [0, 0.28], [2, 0.28], 'woodDark'), 'x', HALF_TURN / 2), [0, height, front - 1.6])
  return [
    flatMesh([
      column(9, [-FOOTING, 3.3], [1, 3.05], 'rock', 'rockLight'),
      column(9, [1, 2.95], [8, 2.1], 'plaster'),
      column(9, [7.7, 2.4], [8.1, 2.45], 'woodDark'),
      cone(9, [8.05, 2.6], 11.2, 'slate', 'slateLight'),
      box([0, 0, 2.9], [1.2, 2.2, 0.5], 'wood'),
      box([0, 5, 2.35], [0.7, 0.9, 0.3], 'shadow'),
      box([2.5, 3.2, 0], [0.4, 0.9, 0.7], 'shadow'),
      axle,
    ]),
  ]
}

/** Four canvas sails around the origin, facing +z. */
export function sails(): Geometry {
  const blade = [
    box([0, 0, 0], [0.18, 6.2, 0.16], 'woodDark'),
    box([0.55, 1.4, 0.02], [1.05, 4.6, 0.07], 'canvasLight'),
    ...[1.4, 2.9, 4.4, 5.9].map((y) => box([0.5, y, 0.05], [1.15, 0.1, 0.08], 'wood')),
  ]
  const hub = turned(column(6, [-0.2, 0.42], [0.35, 0.3], 'woodDark'), 'x', HALF_TURN / 2)
  const blades = [0, 1, 2, 3].flatMap((quarter) => blade.map((part) => turned(part, 'z', (quarter * HALF_TURN) / 2)))
  return flatMesh([hub, ...blades])
}

export function wells(): Geometry[] {
  return [
    flatMesh([
      column(8, [-FOOTING, 1.1], [0.95, 1.05], 'rock', 'rockLight'),
      moved(column(8, [0, 0.72], [0.04, 0.72], 'shadow'), [0, 0.95, 0]),
      box([-0.95, 0.6, 0], [0.16, 1.9, 0.16], 'woodDark'),
      box([0.95, 0.6, 0], [0.16, 1.9, 0.16], 'woodDark'),
      box([0, 2, 0], [2, 0.14, 0.14], 'wood'),
      gable([0, 2.4, 0], [2.7, 0.9, 1.9], 'thatch', 'thatchLight'),
    ]),
  ]
}

/** Domed stacks one unit in collision radius. */
export function haystacks(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 21)
    return flatMesh([
      column(8, [-0.4, 0.95], [0.7, 1], 'hay'),
      lumpyBall(rand, [0, 0.7, 0], 1.08, 0.95, 'hay', 'hayLight'),
      column(4, [1.3, 0.05], [2, 0.04], 'woodDark'),
    ])
  })
}

function wheel(x: number, z: number, radius: number): Part[] {
  const upright = (part: Part): Part => moved(turned(part, 'x', HALF_TURN / 2), [x, radius, z])
  return [
    upright(column(9, [-0.07, radius], [0.07, radius], 'woodDark', 'woodDark')),
    upright(column(6, [-0.13, 0.18], [0.13, 0.18], 'woodLight', 'woodLight')),
  ]
}

/** A farm cart tipped onto its shafts, half full of hay. */
export function carts(): Geometry[] {
  const bed = [
    box([0, 0.75, 0], [2.3, 0.14, 1.25], 'wood', 'woodLight'),
    box([0, 0.85, 0.6], [2.3, 0.45, 0.09], 'wood', 'woodLight'),
    box([0, 0.85, -0.6], [2.3, 0.45, 0.09], 'wood', 'woodLight'),
    box([-1.12, 0.85, 0], [0.09, 0.45, 1.2], 'wood', 'woodLight'),
  ]
  const shafts = [-0.42, 0.42].map((z) =>
    moved(turned(box([0.8, 0, z], [1.7, 0.1, 0.1], 'woodDark'), 'z', -0.4), [1, 0.8, 0]),
  )
  const load = lumpyBall(random(31), [-0.15, 1, 0], 0.75, 0.6, 'hay', 'hayLight')
  return [flatMesh([...bed, ...shafts, ...wheel(-0.1, 0.78, 0.62), ...wheel(-0.1, -0.78, 0.62), load])]
}

export function fences(): Geometry[] {
  const posts = [-2.4, -0.8, 0.8, 2.4].map((x, i) =>
    box([x, -FOOTING, 0], [0.2, FOOTING + 1.15 + (i % 2) * 0.12, 0.2], 'wood', 'woodLight'),
  )
  const rails = [0.4, 0.85].map((y, i) =>
    turned(box([0, y, 0.12], [5.3, 0.13, 0.08], 'wood', 'woodLight'), 'z', i === 0 ? 0.015 : -0.02),
  )
  return [flatMesh([...posts, ...rails])]
}

/** Ridge tents, open towards +z. */
export function tents(): Geometry[] {
  return [0, 1].map((i) => {
    const color = i === 0 ? 'canvas' : 'hay'
    const top = i === 0 ? 'canvasLight' : 'hayLight'
    // Built with the ridge along x, then turned so the open end faces the front.
    const canvas = [
      gable([0, -0.1, 0], [3.7, 2.5, 3], color, top),
      gable([1.83, -0.1, 0], [0.12, 1.9, 1.5], 'shadow'),
      box([1.9, 0, 0], [0.12, 2.8, 0.12], 'woodDark'),
      box([-1.9, 0, 0], [0.12, 2.8, 0.12], 'woodDark'),
    ]
    return flatMesh(canvas.map((part) => turned(part, 'y', -HALF_TURN / 2)))
  })
}

export function campfires(): Geometry[] {
  const rand = random(91)
  const stones = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2
    return lumpyBall(rand, [Math.cos(angle) * 0.8, 0.05, Math.sin(angle) * 0.8], 0.24, 0.8, 'rock', 'rockLight')
  })
  const logs = [0, 1, 2, 3].map((i) =>
    turned(moved(turned(column(5, [0, 0.1], [1.1, 0.08], 'woodDark'), 'z', 0.7), [0.4, 0, 0]), 'y', i * 1.57),
  )
  return [flatMesh([...stones, ...logs, cone(5, [0.05, 0.32], 1.05, 'ember', 'ember')])]
}
