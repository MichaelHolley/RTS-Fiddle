import type { PropColor } from '../config'
import type { Geometry } from '../scene/gltf'
import { block, box, column, cone, dome, flatMesh, moved, strut, turned, vault } from './lowPoly'
import type { Part, Vec3 } from './lowPoly'

/** Metres a building's foundation reaches into the ground, so no corner hangs in the air. */
const FOOTING = 1.2
const QUARTER_TURN = Math.PI / 2

/** Metres above the ground where a radar tower's dish turns. */
export const DISH_HEIGHT = 9.6

const around = (count: number, radius: number, start = 0): [number, number][] =>
  Array.from({ length: count }, (_, i) => {
    const angle = start + (i / count) * Math.PI * 2
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  })

/** A sliding door in a thick frame, with a lamp over it. Its outer side faces +z. */
function door([x, y, z]: Vec3, width: number, height: number): Part[] {
  return [
    block([x, y, z], height + 0.35, [width + 0.7, 0.5], [width + 0.3, 0.5], 'hullDark', 'metalLight'),
    box([x, y, z + 0.22], [width, height, 0.12], 'metal'),
    box([x, y, z + 0.27], [0.08, height, 0.08], 'shadow'),
    box([x, y + height + 0.06, z + 0.24], [width * 0.7, 0.14, 0.1], 'lamp'),
  ]
}

function antenna([x, y, z]: Vec3, height: number): Part[] {
  return [
    column(4, [0, 0.06], [height, 0.03], 'hullDark'),
    box([0, height * 0.7, 0], [0.7, 0.05, 0.05], 'hullDark'),
    moved(column(4, [0, 0.09], [0.16, 0.09], 'warning'), [0, height, 0]),
  ].map((part) => moved(part, [x, y, z]))
}

/** Twin domes: living quarters and a workshop joined by a low passage. */
function domeHabitat(): Part[] {
  const windows = [0.55, 1.1, 2.05, 2.6].map((angle) => {
    const slit = box([0, 1.25, 2.72], [0.75, 0.42, 0.14], 'lamp')
    return moved(turned(slit, 'y', angle - QUARTER_TURN), [-1.1, 0, 0])
  })
  return [
    moved(column(10, [-FOOTING, 3.15], [0.35, 3.05], 'hullDark', 'metalLight'), [-1.1, 0, 0]),
    moved(column(10, [0.35, 2.85], [1.1, 2.8], 'hull'), [-1.1, 0, 0]),
    moved(column(10, [1.1, 2.86], [1.75, 2.72], 'hullDark'), [-1.1, 0, 0]),
    dome(10, [-1.1, 1.75, 0], [2.7, 2], 'hull', 'hullLight'),
    moved(column(8, [-FOOTING, 1.9], [0.9, 1.8], 'hull'), [2.6, 0, 0]),
    dome(8, [2.6, 0.9, 0], [1.8, 1.3], 'trim', 'trimLight'),
    ...windows,
    ...door([-1.1, 0.2, 2.75], 1.1, 1.9),
    moved(column(6, [3.6, 0.55], [4.1, 0.45], 'metal', 'metalLight'), [-1.1, 0, 0]),
    ...antenna([2.6, 2.1, 0], 2.6),
  ]
}

/** A prefabricated tube dropped from orbit and levelled on its feet. */
function tubeHabitat(): Part[] {
  const ribs = [-3.3, -1.1, 1.1, 3.3].map((x) => vault([x, 0.3, 0], [0.3, 3.25, 5.1], 'hullDark', 'metalLight'))
  const windows = [-2.2, 2.2].map((x) => turned(box([x, 0, 2.42], [1.2, 0.5, 0.12], 'lamp'), 'x', -0.28))
  return [
    box([0, -FOOTING, 0], [7.4, FOOTING + 0.4, 5], 'hullDark', 'metalLight'),
    vault([0, 0.3, 0], [7.4, 3.05, 4.8], 'hull', 'hullLight'),
    ...ribs,
    ...windows.map((part) => moved(part, [0, 1.2, 0.06])),
    ...door([0, 0.3, 2.25], 1.2, 1.9),
    box([-2.2, 3, 0], [1.4, 0.75, 1.3], 'metal', 'metalLight'),
    box([2.2, 3.25, 0], [1.3, 0.1, 1.6], 'solar', 'solarLight'),
    ...antenna([-3.3, 3.2, 0], 1.9),
  ]
}

/** A squat command post with sloping armoured walls and a lit observation deck. */
function bunkerHabitat(): Part[] {
  return [
    box([0, -FOOTING, 0], [7, FOOTING + 0.3, 5.2], 'hullDark', 'metalLight'),
    block([0, 0.3, 0], 2.5, [6.8, 5], [5.8, 4], 'hull', 'hullLight'),
    block([0, 1.75, 0], 0.32, [6.5, 4.7], [6.4, 4.6], 'trim'),
    block([0.7, 2.8, 0], 0.95, [3.6, 2.8], [3.2, 2.4], 'hullDark', 'hullLight'),
    block([0.7, 3.05, 0], 0.42, [3.66, 2.86], [3.52, 2.72], 'lamp'),
    box([-2, 2.8, 0.7], [1, 0.6, 1], 'metal', 'metalLight'),
    box([-2, 2.8, -0.9], [1.1, 0.35, 1.2], 'metal', 'shadow'),
    ...door([-1, 0.3, 2.35], 1.2, 1.9),
    ...antenna([1.6, 3.7, -0.6], 2.3),
  ]
}

export function habitats(): Geometry[] {
  return [flatMesh(domeHabitat()), flatMesh(tubeHabitat()), flatMesh(bunkerHabitat())]
}

/** A vaulted hangar along x, one blast door half open on the lit bay inside. */
export function hangars(): Geometry[] {
  const [length, height, depth] = [11.6, 5, 6.4]
  const ribs = [-5.6, -2.8, 0, 2.8, 5.6].map((x) =>
    vault([x, 0.2, 0], [0.45, height + 0.25, depth + 0.5], 'hullDark', 'metalLight'),
  )
  const mouth = [
    box([5.85, 0.25, 0], [0.12, 3, 3.6], 'shadow'),
    box([5.93, 0.25, -1.25], [0.12, 3, 1.5], 'trim'),
    box([5.93, 0.25, 1.65], [0.12, 3, 0.5], 'trim'),
    box([5.93, 3.35, 0], [0.12, 0.22, 3.4], 'lamp'),
    box([5.9, 0.7, 0.45], [0.08, 0.14, 1.4], 'power'),
  ]
  return [
    flatMesh([
      box([0, -FOOTING, 0], [length + 0.4, FOOTING + 0.3, depth + 0.4], 'hullDark', 'metalLight'),
      vault([0, 0.2, 0], [length, height, depth], 'hull', 'hullLight'),
      ...ribs,
      ...mouth,
      box([-5.85, 0.25, 0], [0.12, 2.6, 3], 'metal'),
      ...door([-1.4, 0.2, depth / 2 - 0.05], 1.3, 2),
      box([1.4, height - 0.1, 0], [1.6, 0.7, 1.6], 'metal', 'metalLight'),
      box([-1.4, height, 0], [1.2, 0.5, 1.2], 'metal', 'shadow'),
    ]),
  ]
}

/** A braced mast on an armoured base; the dish on top is a mesh of its own because it turns. */
export function radars(): Geometry[] {
  const braces = around(4, 1.9, Math.PI / 4).flatMap(([x, z]) => [
    strut([x, 1.8, z], [x * 0.3, 6.6, z * 0.3], [0.13, 0.1], 'metal', 'metalLight'),
  ])
  return [
    flatMesh([
      column(8, [-FOOTING, 2.75], [0.4, 2.7], 'hullDark', 'metalLight'),
      column(8, [0.4, 2.5], [2.3, 2], 'hull', 'hullLight'),
      column(8, [1.3, 2.32], [1.62, 2.24], 'trim'),
      column(6, [2.3, 0.75], [8.4, 0.45], 'hull'),
      column(8, [7.2, 0.9], [7.4, 1.35], 'hullDark', 'metalLight'),
      column(8, [7.4, 1.35], [7.55, 1.35], 'lamp', 'metalLight'),
      column(6, [8.4, 0.62], [DISH_HEIGHT - 0.4, 0.5], 'hullDark', 'metalLight'),
      ...braces,
      ...door([0, 0.3, 2.2], 1.1, 1.8),
    ]),
  ]
}

/** The turning head of a radar tower, around the origin and looking up along +z. */
export function radarDish(): Geometry {
  const TILT = 1.1
  const aimed = (part: Part): Part => moved(turned(part, 'x', TILT), [0, 0.75, 0.2])
  const bowl = [
    // Built looking straight up: a shallow cone, a lighter rim and a dark hollow, then the receiver on its struts.
    turned(cone(10, [-0.85, 2.5], 0.1, 'hull', 'hullLight'), 'x', Math.PI),
    column(10, [0.85, 2.5], [0.95, 2.45], 'hullLight', 'hullLight'),
    column(10, [0.95, 1.9], [0.97, 1.9], 'metal', 'metal'),
    ...around(3, 1.7).map(([x, z]) => strut([x, 0.9, z], [0, 2.4, 0], [0.06, 0.05], 'hullDark')),
    moved(column(6, [0, 0.2], [0.4, 0.2], 'power', 'power'), [0, 2.3, 0]),
  ]
  return flatMesh([
    column(8, [-0.4, 0.62], [0.05, 0.62], 'trim', 'trimLight'),
    box([0, 0, -0.1], [0.5, 1, 0.7], 'hullDark', 'metalLight'),
    ...bowl.map(aimed),
  ])
}

/** A humming reactor: a glowing core held between two heavy plates. */
export function generators(): Geometry[] {
  const pillars = around(4, 1.2, Math.PI / 4).map(([x, z]) => box([x, 0.5, z], [0.34, 1.7, 0.34], 'hullDark'))
  const pipes = [-1, 1].map((side) =>
    strut([side * 1.4, 0.35, 0.5], [side * 0.7, 2.6, 0.3], [0.13, 0.13], 'metal', 'metalLight', 5),
  )
  return [
    flatMesh([
      column(8, [-FOOTING, 1.75], [0.5, 1.65], 'hullDark', 'metalLight'),
      column(8, [0.5, 0.72], [2.2, 0.72], 'power'),
      ...[0.9, 1.35, 1.8].map((y) => column(8, [y, 0.84], [y + 0.12, 0.84], 'metal', 'metalLight')),
      ...pillars,
      ...pipes,
      column(8, [2.2, 1.65], [2.75, 1.35], 'hull', 'hullLight'),
      column(6, [2.75, 0.5], [3.2, 0.4], 'trim', 'trimLight'),
    ]),
  ]
}

/** Draws water from the air with stacks of cooling fins on a tall mast. */
export function condensers(): Geometry[] {
  return [0, 1].map((i) => {
    const fins = [1.5, 1.85, 2.2, 3.2, 3.5].map((y) =>
      column(6, [y, 0.55], [y + 0.14, 0.5], i === 0 ? 'metal' : 'trim', 'metalLight'),
    )
    const arms = around(3, 0.75, i).map(([x, z]) => box([x * 0.6, 2.7, z * 0.6], [0.16, 0.9, 0.16], 'hullDark'))
    return flatMesh([
      column(6, [-FOOTING, 0.8], [0.4, 0.72], 'hullDark', 'metalLight'),
      column(6, [0.4, 0.45], [1.3, 0.3], 'hull', 'hullLight'),
      column(6, [1.3, 0.24], [4.4, 0.18], 'hull'),
      ...fins,
      ...arms,
      box([0, 0.75, 0.4], [0.3, 0.24, 0.12], 'power'),
      column(6, [4.4, 0.34], [4.8, 0.22], 'hull', 'hullLight'),
      ...antenna([0, 4.8, 0], 0.9),
    ])
  })
}

/** Tanks one unit in collision radius: an upright capsule, and a ball on a cradle. */
export function fuelTanks(): Geometry[] {
  const ladder = box([0, 0.2, 0.97], [0.3, 1.6, 0.08], 'hullDark')
  return [
    flatMesh([
      column(9, [-0.6, 1], [0.2, 0.98], 'hullDark'),
      column(9, [0.2, 0.92], [1.8, 0.92], 'hull'),
      column(9, [1.05, 0.95], [1.35, 0.95], 'trim'),
      dome(9, [0, 1.8, 0], [0.92, 0.5], 'hull', 'hullLight'),
      moved(column(5, [0, 0.16], [0.22, 0.16], 'metal', 'metalLight'), [0, 2.28, 0]),
      ladder,
    ]),
    flatMesh([
      column(8, [-0.6, 0.95], [0.25, 0.8], 'hullDark', 'metalLight'),
      turned(moved(dome(9, [0, 0, 0], [0.95, 0.9], 'trim'), [0, -1.15, 0]), 'x', Math.PI),
      dome(9, [0, 1.15, 0], [0.95, 0.9], 'hull', 'hullLight'),
      column(9, [1.08, 1], [1.24, 1], 'metal', 'metalLight'),
      box([0.5, 0.25, 0.6], [0.2, 0.3, 0.2], 'warning'),
    ]),
  ]
}

/** A tilted table of cells, lower at the front; rows of them make a solar array. */
export function solarPanels(): Geometry[] {
  const tilt = 0.5
  const panel = (part: Part): Part => moved(turned(part, 'x', tilt), [0, 1.35, 0])
  const seams = [-1.7, 0, 1.7].map((x) => box([x, 0.09, 0], [0.07, 0.03, 2.3], 'metalLight', 'metalLight'))
  return [
    flatMesh([
      ...[-1.6, 1.6].map((x) => moved(column(5, [-FOOTING, 0.14], [1.35, 0.1], 'hullDark'), [x, 0, 0])),
      box([0, -0.2, 0], [0.7, 0.75, 0.7], 'hullDark', 'metalLight'),
      panel(box([0, -0.07, 0], [5.2, 0.12, 2.5], 'metal', 'metalLight')),
      panel(box([0, 0.04, 0], [5, 0.05, 2.3], 'solar', 'solarLight')),
      ...seams.map(panel),
    ]),
  ]
}

/** Two emitter posts with beams between them. */
export function laserFences(): Geometry[] {
  const posts = [-2.45, 2.45].flatMap((x) => [
    block([x, -FOOTING, 0], FOOTING + 1.55, [0.36, 0.36], [0.24, 0.24], 'hullDark', 'metalLight'),
    box([x, 1.55, 0], [0.18, 0.16, 0.18], 'warning'),
  ])
  const beams = [0.4, 0.8, 1.2].map((y) => box([0, y, 0], [4.7, 0.055, 0.055], 'warning'))
  return [flatMesh([...posts, ...beams])]
}

/** A light post for roads and landing pads. */
export function beacons(): Geometry[] {
  const lit = (color: PropColor): Geometry =>
    flatMesh([
      column(6, [-FOOTING, 0.34], [0.35, 0.28], 'hullDark', 'metalLight'),
      column(5, [0.35, 0.11], [2.3, 0.08], 'metal'),
      column(6, [2.3, 0.2], [2.75, 0.2], color),
      column(6, [2.75, 0.28], [2.88, 0.2], 'hullDark', 'metalLight'),
    ])
  return [lit('lamp')]
}
