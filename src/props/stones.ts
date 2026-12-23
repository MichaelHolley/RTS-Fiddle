import { random } from '../random'
import type { Geometry } from '../scene/gltf'
import { block, column, cone, dome, flatMesh, lumpyBall, moved, strut, turned } from './lowPoly'
import type { Part, Vec3 } from './lowPoly'

const ROCK_FLATTEN = 0.65
/** Share of a rock's size it is sunk into the ground. */
const ROCK_SINK = 0.25
/** Units tall stones reach into the ground, so none hangs in the air on a slope. */
const ROOT = 0.6

/** Lumpy, squashed rocks about one unit across, sunk slightly into the ground. */
export function rocks(): Geometry[] {
  return [1, 2, 3, 4].map((seed) => {
    const rand = random(seed)
    const parts = [lumpyBall(rand, [0, -ROCK_SINK, 0], 1, ROCK_FLATTEN, 'rock', 'rockLight')]
    // Half of them are split, with a smaller slab leaning on the big one.
    if (seed % 2 === 0) parts.push(lumpyBall(rand, [0.35, 0.05, 0.25], 0.62, 1, 'rock', 'rockLight'))
    return flatMesh(parts)
  })
}

export function pebbles(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 41)
    const stones = Array.from({ length: 5 }, () => {
      const size = 0.1 + rand() * 0.17
      return lumpyBall(rand, [(rand() - 0.5) * 1.8, 0, (rand() - 0.5) * 1.8], size, 0.7, 'rock', 'rockLight')
    })
    return flatMesh(stones)
  })
}

/** Wind-carved pillars: hard and soft layers of stone, with a wide cap balanced on top. */
export function spires(): Geometry[] {
  const profiles = [
    [1.05, 0.85, 0.95, 0.62, 0.72, 0.5, 0.95],
    [1.1, 0.9, 0.7, 0.8, 0.55, 0.85],
    [1, 0.8, 0.88, 0.7, 0.45, 0.52, 0.36, 0.2],
  ]
  return profiles.map((radii, i) => {
    const rand = random(i + 45)
    let y = -ROOT
    const layers = radii.slice(1).map((radius, layer) => {
      const height = 0.6 + rand() * 0.35
      const color = layer % 2 === 0 ? 'rock' : 'strata'
      const part = turned(column(7, [y, radii[layer]], [y + height, radius], color, 'rockLight'), 'y', rand())
      y += height - 0.02
      return moved(part, [(rand() - 0.5) * 0.12, 0, (rand() - 0.5) * 0.12])
    })
    return flatMesh([...layers, lumpyBall(rand, [0.85, 0, 0.35], 0.35, 0.7, 'rock', 'rockLight')])
  })
}

/** Six-sided columns packed together, broken off at different heights. */
export function basalt(): Geometry[] {
  return [0, 1, 2].map((i) => {
    const rand = random(i + 55)
    const spots = [[0, 0], ...[0, 1, 2, 3, 4, 5].map((n) => [Math.cos(n * 1.047), Math.sin(n * 1.047)])]
    const columns = spots.map(([x, z], n) => {
      const height = (n === 0 ? 2.8 : 0.7 + rand() * 2) * (1 - i * 0.18)
      const color = n % 2 === 0 ? 'rock' : 'strata'
      return moved(column(6, [-ROOT, 0.4], [height, 0.38], color, 'rockLight'), [x * 0.68, 0, z * 0.68])
    })
    return flatMesh(columns)
  })
}

/** One pointed crystal leaning away from the middle of its cluster. */
function crystal(
  angle: number,
  lean: number,
  length: number,
  radius: number,
  color: 'crystal' | 'crystalCore',
): Part[] {
  const light = color === 'crystal' ? 'crystalLight' : 'crystalCore'
  const parts = [
    column(5, [-ROOT, radius * 0.8], [length * 0.72, radius], color, light),
    cone(5, [length * 0.72, radius], length, color, light),
  ]
  return parts.map((part) => turned(turned(part, 'z', -lean), 'y', -angle))
}

export function crystals(): Geometry[] {
  return [0, 1, 2].map((i) => {
    const rand = random(i + 65)
    const around = Array.from({ length: 5 }, (_, n) =>
      crystal(
        n * 1.26 + rand() * 0.6,
        0.35 + rand() * 0.4,
        1.2 + rand() * 1.3,
        0.24 + rand() * 0.12,
        n === 2 ? 'crystalCore' : 'crystal',
      ),
    )
    return flatMesh([...crystal(rand() * 6, 0.08 + i * 0.07, 3.2 - i * 0.4, 0.42, 'crystal'), ...around.flat()])
  })
}

export function shards(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 75)
    const splinters = Array.from({ length: 4 }, (_, n) => {
      const splinter = crystal(rand() * 6, rand() * 0.6, 0.35 + rand() * 0.5, 0.09, n === 0 ? 'crystalCore' : 'crystal')
      const spot: Vec3 = [(rand() - 0.5) * 1.4, 0, (rand() - 0.5) * 1.4]
      return splinter.map((part) => moved(part, spot))
    })
    return flatMesh(splinters.flat())
  })
}

/** A small cone with molten rock in its mouth. */
export function vents(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 85)
    const height = 1.3 + i * 0.5
    const rim = Array.from({ length: 6 }, (_, n) => {
      const angle = n * 1.047 + rand() * 0.3
      return lumpyBall(
        rand,
        [Math.cos(angle) * 0.42, height - 0.05, Math.sin(angle) * 0.42],
        0.17,
        0.9,
        'rock',
        'rockLight',
      )
    })
    const runs = [0.6, 2.9].map((angle) => {
      const [x, z] = [Math.cos(angle), Math.sin(angle)]
      return strut([x * 0.45, height, z * 0.45], [x * 1.02, 0, z * 1.02], [0.07, 0.12], 'magma')
    })
    return flatMesh([
      column(8, [-ROOT, 1.15], [height, 0.48], 'rock', 'strata'),
      dome(7, [0, height - 0.04, 0], [0.36, 0.14], 'magma'),
      ...rim,
      ...runs,
    ])
  })
}

/** The ribcage and skull of something huge, half buried along x. */
export function bones(): Geometry[] {
  const rand = random(95)
  const ribs = [-3.4, -2.1, -0.8, 0.5, 1.8].flatMap((x, i) => {
    const size = [0.72, 0.92, 1, 0.94, 0.78][i]
    return [-1, 1].flatMap((side) => {
      const curve: Vec3[] = [
        [x, -0.5, side * 1.5 * size],
        [x - 0.15, 1.5 * size, side * 1.75 * size],
        [x - 0.4, 2.9 * size, side * 1.05 * size],
        [x - 0.6, 3.3 * size, side * 0.1],
      ]
      // Some ribs have snapped off.
      const kept = i % 2 === 1 && side === 1 ? 2 : 3
      return Array.from({ length: kept }, (_, n) =>
        strut(curve[n], curve[n + 1], [0.24 - n * 0.03, 0.21 - n * 0.03], 'bone', 'boneLight'),
      )
    })
  })
  const spine = [-3.9, -2.7, -1.4, -0.1, 1.2].map((x) => lumpyBall(rand, [x, 3.15, 0], 0.4, 0.8, 'bone', 'boneLight'))

  const skull = [
    lumpyBall(rand, [3.9, 0.75, 0], 1.15, 0.9, 'bone', 'boneLight'),
    block([4.9, -0.3, 0], 1, [1.5, 1.2], [1.2, 0.8], 'bone', 'boneLight'),
    ...[-1, 1].map((side) => lumpyBall(rand, [4.35, 1.05, side * 0.82], 0.32, 1, 'shadow')),
    ...[-1, 1].map((side) => strut([3.6, 1.4, side * 0.7], [2.9, 2.5, side * 1.3], [0.25, 0.04], 'bone', 'boneLight')),
  ]
  return [flatMesh([...ribs, ...spine, ...skull])]
}

/** Black slabs older than any army here, their glyphs still lit; the glyphs face the middle of the circle. */
export function monoliths(): Geometry[] {
  return [5.6, 4.8, 3].map((height, i) => {
    const slab = block([0, -ROOT, 0], height + ROOT, [1.5, 0.95], [1.05, 0.6], 'obelisk', 'obeliskLight')
    // Each side leans in towards the top, so the glyphs lean with it.
    const slope = Math.atan2((0.95 - 0.6) / 2, height + ROOT)
    const marks: Vec3[] = [
      [0, height * 0.3, 0.14],
      [0.2, height * 0.52, 0.5],
      [-0.18, height * 0.66, 0.34],
    ]
    const glyphs = marks.flatMap(([x, y, width]) =>
      [-1, 1].map((side) => {
        const face = 0.475 - Math.tan(slope) * (y + ROOT)
        return block([x, y, side * face], width > 0.2 ? 0.12 : height * 0.32, [width, 0.05], [width, 0.05], 'glyph')
      }),
    )
    const crown = i === 2 ? [] : [block([0, height, 0], 0.5, [1.05, 0.6], [0.3, 0.6], 'obelisk', 'obeliskLight')]
    return flatMesh([slab, ...glyphs, ...crown])
  })
}

/** A stepped plinth with a crystal floating above it. */
export function altars(): Geometry[] {
  return [
    flatMesh([
      column(6, [-ROOT, 1.45], [0.35, 1.4], 'obelisk', 'obeliskLight'),
      column(6, [0.35, 1], [0.8, 0.9], 'obelisk', 'obeliskLight'),
      moved(column(6, [0, 0.5], [0.05, 0.45], 'glyph'), [0, 0.8, 0]),
      cone(4, [2.3, 0.42], 3.2, 'glyph'),
      turned(moved(cone(4, [-2.3, 0.42], -1.6, 'glyph'), [0, 0, 0]), 'z', Math.PI),
    ]),
  ]
}
