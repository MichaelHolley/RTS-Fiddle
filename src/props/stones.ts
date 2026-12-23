import { random } from '../random'
import type { Geometry } from '../scene/gltf'
import { box, column, flatMesh, lumpyBall, moved, turned } from './lowPoly'
import type { Part } from './lowPoly'

const ROCK_FLATTEN = 0.65
/** Share of a rock's size it is sunk into the ground. */
const ROCK_SINK = 0.25
/** Metres walls and towers reach into the ground, so none hangs in the air on a slope. */
const FOOTING = 1.2

const TOWER_SIDES = 9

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

/** Blocks side by side along x, each as high as `heights` says and slightly out of line. */
function blockWall(rand: () => number, length: number, thickness: number, heights: readonly number[]): Part[] {
  const width = length / heights.length
  return heights.map((height, i) => {
    const x = (i + 0.5) * width - length / 2
    const depth = thickness * (0.85 + rand() * 0.25)
    const top = height * (0.92 + rand() * 0.16)
    return box([x, -FOOTING, (rand() - 0.5) * 0.12], [width * 0.99, FOOTING + top, depth], 'rock', 'rockLight')
  })
}

/** Low dry-stone walls around fields. */
export function fieldWalls(): Geometry[] {
  return [0, 1].map((i) => {
    const rand = random(i + 51)
    const coping = Array.from({ length: 4 }, (_, stone) =>
      lumpyBall(rand, [stone * 1.5 - 2.3, 0.95, 0], 0.42, 0.6, 'rock', 'moss'),
    )
    return flatMesh([...blockWall(rand, 6, 0.8, [0.9, 1, 0.85, 0.95, 0.9]), ...coping])
  })
}

/** Castle walls crumbled down to steps, with rubble at the low end. */
export function ruinWalls(): Geometry[] {
  const profiles = [
    [3.6, 3.8, 2.6, 2.1, 1.1, 0.6],
    [0.8, 1.9, 3.2, 3.4, 1.6, 0.5],
    [2.4, 2.6, 0.7, 0.6, 1.8, 2.9],
  ]
  return profiles.map((heights, i) => {
    const rand = random(i + 61)
    const rubble = [-1, 1].map((side) => lumpyBall(rand, [2.4 - rand(), 0.1, side * 0.7], 0.45, 0.8, 'rock', 'moss'))
    return flatMesh([...blockWall(rand, 6.8, 1.1, heights), ...rubble])
  })
}

/** A round keep with half its wall fallen in, open to the sky. */
export function brokenTowers(): Geometry[] {
  const heights = [8.6, 9, 7.4, 5.2, 3, 1.8, 2.4, 4.6, 7]
  const side = 2 * 3.2 * Math.tan(Math.PI / TOWER_SIDES)

  const walls = heights.map((height, i) => {
    const slab = box([0, -FOOTING, 2.75], [side, FOOTING + height, 0.8], 'rock', 'rockLight')
    return turned(slab, 'y', (i / TOWER_SIDES) * Math.PI * 2)
  })
  const slits = [0, 1, 8].map((i) =>
    turned(box([0, 4, 3.13], [0.35, 1.3, 0.1], 'shadow'), 'y', (i / TOWER_SIDES) * Math.PI * 2),
  )

  const rand = random(71)
  const rubble = Array.from({ length: 6 }, (_, i) => {
    const angle = 3.2 + i * 0.32
    const reach = 1.2 + (i % 2) * 1.3
    return lumpyBall(rand, [Math.sin(angle) * reach, 0.3, Math.cos(angle) * reach], 0.9, 0.7, 'rock', 'moss')
  })
  return [flatMesh([...walls, ...slits, ...rubble])]
}

export function pillars(): Geometry[] {
  return [3.8, 2.2, 1.1].map((height, i) => {
    const tilt = i === 0 ? 0 : 0.06
    return flatMesh([
      box([0, -FOOTING, 0], [1.3, FOOTING + 0.35, 1.3], 'rock', 'moss'),
      turned(column(8, [0.3, 0.48], [height, 0.42], 'rockLight'), 'z', tilt),
      ...(i === 0 ? [box([0, height, 0], [1.2, 0.35, 1.2], 'rock', 'rockLight')] : []),
    ])
  })
}

/** Tall rough stones, broad side towards the middle of their circle. */
export function menhirs(): Geometry[] {
  return [3.9, 3.2, 4.4].map((height, i) => {
    const rand = random(i + 81)
    const stone = lumpyBall(rand, [0, height * 0.42, 0], 0.85, height / 1.6, 'rock', 'moss')
    return flatMesh([moved(turned(stone, 'z', (rand() - 0.5) * 0.18), [0, 0, 0])])
  })
}
