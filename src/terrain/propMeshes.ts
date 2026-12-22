import { PropShape } from '../config'
import { random } from '../random'
import type { Geometry } from '../scene/gltf'

type Vec3 = [number, number, number]
type Triangle = [Vec3, Vec3, Vec3]

/** sRGB colors of the prop palette texture, one texel each. */
export const PROP_PALETTE = [
  '#6b4a32',
  '#24603a',
  '#3a843c',
  '#8f897f',
  '#b9b2a5',
  '#3b7d2b',
  '#6fae3a',
  '#5a812a',
  '#9cbb45',
] as const

const Texel = {
  Bark: 0,
  Needles: 1,
  NeedlesLight: 2,
  Rock: 3,
  RockLight: 4,
  Leaves: 5,
  LeavesLight: 6,
  LeavesDry: 7,
  LeavesDryLight: 8,
} as const

/** Faces whose normal points up more steeply than this take a part's `topTexel`. */
const TOP_NORMAL_Y = 0.55

const BALL_SEGMENTS = 7
const BALL_RINGS = 4
const ROCK_VARIANTS = 3
const ROCK_FLATTEN = 0.65
const ROCK_SINK = 0.25

const PINE_SEGMENTS = 7
const TRUNK = { bottom: -0.5, top: 8 }

/** Canopy cones as [base height, tip height, base radius], in units of the trunk radius. */
const PINE_CONES: readonly [number, number, number][] = [
  [5, 16, 6],
  [10, 21, 4.6],
  [15, 26, 3.2],
]

const BROADLEAF_VARIANTS = 3
const BROADLEAF_TRUNK_TOP = 12
const CANOPY_FLATTEN = 0.8

/** Canopy blobs as [x, y, z, radius], in units of the trunk radius. */
const CANOPY_BLOBS: readonly [number, number, number, number][] = [
  [0, 15, 0, 7],
  [4.5, 13.5, 1.5, 4.5],
  [-3.5, 14, -2.5, 5],
  [1, 19.5, -1, 4.5],
]
const CANOPY_JITTER = 1.5

/** Canopy texels per variant, as [shade, sunlit top]; one dry, yellower variant in three. */
const CANOPY_TEXELS: readonly [number, number][] = [
  [Texel.Leaves, Texel.LeavesLight],
  [Texel.Leaves, Texel.LeavesLight],
  [Texel.LeavesDry, Texel.LeavesDryLight],
]

interface Part {
  triangles: Triangle[]
  /** A point inside the convex part, so every face can be wound to face away from it. */
  inside: Vec3
  texel: number
  topTexel?: number
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// Flat-shaded: every triangle gets its own vertices and face normal, for a low-poly look.
function flatMesh(parts: readonly Part[]): Geometry {
  const count = parts.reduce((sum, part) => sum + part.triangles.length, 0)
  const vertices = new Float32Array(count * 3 * 8)
  let v = 0
  for (const { triangles, inside, texel, topTexel = texel } of parts) {
    for (const triangle of triangles) {
      const [a, b, c] = triangle

      let normal = cross(sub(b, a), sub(c, a))
      const centroid: Vec3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
      const ordered = dot(normal, sub(centroid, inside)) >= 0 ? triangle : [a, c, b]
      if (ordered !== triangle) normal = [-normal[0], -normal[1], -normal[2]]

      const length = Math.hypot(...normal) || 1
      const u = ((normal[1] / length > TOP_NORMAL_Y ? topTexel : texel) + 0.5) / PROP_PALETTE.length

      for (const p of ordered) {
        vertices.set([p[0], p[1], p[2], u, normal[0] / length, normal[1] / length, normal[2] / length, 0.5], v * 8)
        v++
      }
    }
  }

  return { vertices, indices: Uint32Array.from({ length: count * 3 }, (_, i) => i) }
}

function ring(segments: number, radius: number, y: number, jitter?: () => number): Vec3[] {
  return Array.from({ length: segments }, (_, i) => {
    const angle = (i / segments) * Math.PI * 2
    const r = radius * (jitter?.() ?? 1)
    return [Math.cos(angle) * r, y, Math.sin(angle) * r]
  })
}

function band(lower: readonly Vec3[], upper: readonly Vec3[]): Triangle[] {
  return lower.flatMap((a, i): Triangle[] => {
    const b = lower[(i + 1) % lower.length]
    const c = upper[i]
    const d = upper[(i + 1) % upper.length]
    return [
      [a, b, c],
      [b, d, c],
    ]
  })
}

function fan(tip: Vec3, around: readonly Vec3[]): Triangle[] {
  return around.map((a, i): Triangle => [tip, a, around[(i + 1) % around.length]])
}

/** A lumpy ball `radius` across horizontally, squashed vertically by `flatten`. */
function lumpyBall(rand: () => number, center: Vec3, radius: number, flatten: number): Triangle[] {
  const jitter = (): number => 0.8 + rand() * 0.25

  const at = ([x, y, z]: Vec3): Vec3 => [
    center[0] + x * radius,
    center[1] + y * radius * flatten,
    center[2] + z * radius,
  ]

  const rings = Array.from({ length: BALL_RINGS - 1 }, (_, i) => {
    const theta = ((i + 1) / BALL_RINGS) * Math.PI
    return ring(BALL_SEGMENTS, Math.sin(theta), Math.cos(theta), jitter).map(([x, y, z]) => at([x, y * jitter(), z]))
  })

  return [
    ...fan(at([0, jitter(), 0]), rings[0]),
    ...rings.slice(1).flatMap((lower, i) => band(lower, rings[i])),
    ...fan(at([0, -1, 0]), rings[rings.length - 1]),
  ]
}

/** A lumpy, squashed rock about one unit across horizontally, sunk slightly into the ground. */
function rock(seed: number): Geometry {
  const center: Vec3 = [0, -ROCK_SINK, 0]
  return flatMesh([
    {
      triangles: lumpyBall(random(seed), center, 1, ROCK_FLATTEN),
      inside: center,
      texel: Texel.Rock,
      topTexel: Texel.RockLight,
    },
  ])
}

function trunk(top: number): Part {
  const lower = ring(PINE_SEGMENTS, 1, TRUNK.bottom)
  const upper = ring(PINE_SEGMENTS, 1, top)
  return { triangles: band(lower, upper), inside: [0, (TRUNK.bottom + top) / 2, 0], texel: Texel.Bark }
}

/** A pine with a trunk one unit in radius, the size of its collider. */
function pine(): Geometry {
  const parts: Part[] = [trunk(TRUNK.top)]
  PINE_CONES.forEach(([base, tip, radius], i) => {
    const around = ring(PINE_SEGMENTS, radius, base)
    parts.push({
      triangles: [...fan([0, tip, 0], around), ...fan([0, base, 0], around)],
      inside: [0, base + (tip - base) / 4, 0],
      texel: i % 2 === 0 ? Texel.Needles : Texel.NeedlesLight,
    })
  })

  return flatMesh(parts)
}

/** A broadleaf tree with a trunk one unit in radius and a rounded canopy of overlapping blobs. */
function broadleaf(variant: number): Geometry {
  const rand = random(variant + 101)
  const shift = (): number => (rand() - 0.5) * 2 * CANOPY_JITTER
  const [texel, topTexel] = CANOPY_TEXELS[variant % CANOPY_TEXELS.length]

  const canopy = CANOPY_BLOBS.map(([x, y, z, radius]): Part => {
    const center: Vec3 = [x + shift(), y + shift() / 2, z + shift()]
    return { triangles: lumpyBall(rand, center, radius, CANOPY_FLATTEN), inside: center, texel, topTexel }
  })

  return flatMesh([trunk(BROADLEAF_TRUNK_TOP), ...canopy])
}

/** Mesh variants of each prop shape, scaled so one unit is the collision radius. */
export function propMeshes(): Record<PropShape, Geometry[]> {
  return {
    [PropShape.Rock]: Array.from({ length: ROCK_VARIANTS }, (_, i) => rock(i + 1)),
    [PropShape.Pine]: [pine()],
    [PropShape.Broadleaf]: Array.from({ length: BROADLEAF_VARIANTS }, (_, i) => broadleaf(i)),
  }
}
