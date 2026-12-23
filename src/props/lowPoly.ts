import { PROP_COLORS } from '../config'
import type { PropColor } from '../config'
import type { Geometry } from '../scene/gltf'

export type Vec3 = [number, number, number]
type Triangle = [Vec3, Vec3, Vec3]

/** One convex piece of a prop, painted in a single color. */
export interface Part {
  triangles: Triangle[]
  /** A point inside the piece, so every face can be wound to face away from it. */
  inside: Vec3
  color: PropColor
  /** Color of the faces that point up; `color` when left out. */
  top?: PropColor
}

/** Order of the colors in the palette texture, one texel each. */
export const PALETTE_ORDER = Object.keys(PROP_COLORS) as PropColor[]
const TEXELS = Object.fromEntries(PALETTE_ORDER.map((color, i) => [color, i])) as Record<PropColor, number>

/** Faces whose normal points up more steeply than this take a part's `top` color. */
const TOP_NORMAL_Y = 0.55

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Joins parts into one mesh. Flat-shaded: every triangle gets its own vertices and face normal, for a low-poly look. */
export function flatMesh(parts: readonly Part[]): Geometry {
  const count = parts.reduce((sum, part) => sum + part.triangles.length, 0)
  const vertices = new Float32Array(count * 3 * 8)
  let v = 0
  for (const { triangles, inside, color, top = color } of parts) {
    for (const triangle of triangles) {
      const [a, b, c] = triangle

      let normal = cross(sub(b, a), sub(c, a))
      const centroid: Vec3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
      const ordered = dot(normal, sub(centroid, inside)) >= 0 ? triangle : [a, c, b]
      if (ordered !== triangle) normal = [-normal[0], -normal[1], -normal[2]]

      const length = Math.hypot(...normal) || 1
      const texel = TEXELS[normal[1] / length > TOP_NORMAL_Y ? top : color]
      const u = (texel + 0.5) / PALETTE_ORDER.length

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

const BALL_SEGMENTS = 7
const BALL_RINGS = 4

/** A lumpy ball `radius` across horizontally, scaled vertically by `stretch`. */
export function lumpyBall(
  rand: () => number,
  center: Vec3,
  radius: number,
  stretch: number,
  color: PropColor,
  top?: PropColor,
): Part {
  const jitter = (): number => 0.8 + rand() * 0.25

  const at = ([x, y, z]: Vec3): Vec3 => [
    center[0] + x * radius,
    center[1] + y * radius * stretch,
    center[2] + z * radius,
  ]

  const rings = Array.from({ length: BALL_RINGS - 1 }, (_, i) => {
    const theta = ((i + 1) / BALL_RINGS) * Math.PI
    return ring(BALL_SEGMENTS, Math.sin(theta), Math.cos(theta), jitter).map(([x, y, z]) => at([x, y * jitter(), z]))
  })

  const triangles = [
    ...fan(at([0, jitter(), 0]), rings[0]),
    ...rings.slice(1).flatMap((lower, i) => band(lower, rings[i])),
    ...fan(at([0, -1, 0]), rings[rings.length - 1]),
  ]
  return { triangles, inside: center, color, top }
}

/** An upright column narrowing from `bottom` to `top` radius, open underneath. */
export function column(
  segments: number,
  [bottomY, bottom]: readonly [number, number],
  [topY, top]: readonly [number, number],
  color: PropColor,
  topColor?: PropColor,
): Part {
  const lower = ring(segments, bottom, bottomY)
  const upper = ring(segments, top, topY)
  return {
    triangles: [...band(lower, upper), ...fan([0, topY, 0], upper)],
    inside: [0, (bottomY + topY) / 2, 0],
    color,
    top: topColor,
  }
}

/** An upright cone. `closed` adds the underside, for cones seen from below. */
export function cone(
  segments: number,
  [baseY, radius]: readonly [number, number],
  tipY: number,
  color: PropColor,
  top?: PropColor,
  closed = true,
): Part {
  const around = ring(segments, radius, baseY)
  return {
    triangles: closed ? [...fan([0, tipY, 0], around), ...fan([0, baseY, 0], around)] : fan([0, tipY, 0], around),
    inside: [0, baseY + (tipY - baseY) / 4, 0],
    color,
    top,
  }
}

/** A box spanning `size`, standing on `y` with its middle at `(x, z)`. */
export function box([x, y, z]: Vec3, [width, height, depth]: Vec3, color: PropColor, top?: PropColor): Part {
  const corners = (level: number): Vec3[] => [
    [x - width / 2, level, z - depth / 2],
    [x + width / 2, level, z - depth / 2],
    [x + width / 2, level, z + depth / 2],
    [x - width / 2, level, z + depth / 2],
  ]
  const lower = corners(y)
  const upper = corners(y + height)
  const middle: Vec3 = [x, y + height / 2, z]
  return {
    triangles: [
      ...band(lower, upper),
      [upper[0], upper[1], upper[2]],
      [upper[0], upper[2], upper[3]],
      [lower[0], lower[1], lower[2]],
      [lower[0], lower[2], lower[3]],
    ],
    inside: middle,
    color,
    top,
  }
}

/** A gable roof: a triangular prism with its ridge along x. */
export function gable([x, y, z]: Vec3, [width, height, depth]: Vec3, color: PropColor, top?: PropColor): Part {
  const [left, right] = [x - width / 2, x + width / 2]
  const [front, back] = [z + depth / 2, z - depth / 2]
  const a: Vec3 = [left, y, front]
  const b: Vec3 = [right, y, front]
  const c: Vec3 = [right, y, back]
  const e: Vec3 = [left, y, back]
  const ridgeLeft: Vec3 = [left, y + height, z]
  const ridgeRight: Vec3 = [right, y + height, z]
  return {
    triangles: [
      [a, b, ridgeRight],
      [a, ridgeRight, ridgeLeft],
      [c, e, ridgeLeft],
      [c, ridgeLeft, ridgeRight],
      [a, e, ridgeLeft],
      [b, c, ridgeRight],
      [a, b, c],
      [a, c, e],
    ],
    inside: [x, y + height / 3, z],
    color,
    top,
  }
}

/** A smooth half ball standing on `y`, `radius` across and `height` tall. */
export function dome(
  segments: number,
  [x, y, z]: Vec3,
  [radius, height]: readonly [number, number],
  color: PropColor,
  top?: PropColor,
): Part {
  const rings = [0, 0.5, 1].map((lift) => {
    const angle = (lift * Math.PI) / 3
    return ring(segments, Math.cos(angle) * radius, y + Math.sin(angle) * height)
  })
  const triangles = [...band(rings[0], rings[1]), ...band(rings[1], rings[2]), ...fan([0, y + height, 0], rings[2])]
  return moved({ triangles, inside: [0, y + height / 4, 0], color, top }, [x, 0, z])
}

/** A half cylinder lying along x like a tunnel, standing on `y`. */
export function vault(
  [x, y, z]: Vec3,
  [length, height, depth]: Vec3,
  color: PropColor,
  top?: PropColor,
  segments = 6,
): Part {
  const arch = (at: number): Vec3[] =>
    Array.from({ length: segments + 1 }, (_, i) => {
      const angle = (i / segments) * Math.PI
      return [at, y + Math.sin(angle) * height, z + (Math.cos(angle) * depth) / 2]
    })
  const left = arch(x - length / 2)
  const right = arch(x + length / 2)
  return {
    triangles: [...band(left, right), ...fan([x - length / 2, y, z], left), ...fan([x + length / 2, y, z], right)],
    inside: [x, y + height / 3, z],
    color,
    top,
  }
}

/** A rectangle across the x axis: where it is, the height of its lower edge, and its size. */
export interface Section {
  x: number
  y: number
  width: number
  height: number
}

/** A hull stretched along x between two rectangles; `z` moves it sideways. */
export function loft(from: Section, to: Section, color: PropColor, top?: PropColor, z = 0): Part {
  const [a, b] = [from, to].map(({ x, y, width, height }): Vec3[] => [
    [x, y, z - width / 2],
    [x, y, z + width / 2],
    [x, y + height, z + width / 2],
    [x, y + height, z - width / 2],
  ])
  return {
    triangles: [...band(a, b), [a[0], a[1], a[2]], [a[0], a[2], a[3]], [b[0], b[1], b[2]], [b[0], b[2], b[3]]],
    inside: [(from.x + to.x) / 2, (from.y + to.y) / 2 + (from.height + to.height) / 4, z],
    color,
    top,
  }
}

/** A box whose upper face has a size of its own, standing on `y` with its middle at `(x, z)`. */
export function block(
  [x, y, z]: Vec3,
  height: number,
  [width, depth]: readonly [number, number],
  [topWidth, topDepth]: readonly [number, number],
  color: PropColor,
  top?: PropColor,
): Part {
  const corners = (level: number, w: number, d: number): Vec3[] => [
    [x - w / 2, level, z - d / 2],
    [x + w / 2, level, z - d / 2],
    [x + w / 2, level, z + d / 2],
    [x - w / 2, level, z + d / 2],
  ]
  const lower = corners(y, width, depth)
  const upper = corners(y + height, topWidth, topDepth)
  return {
    triangles: [
      ...band(lower, upper),
      [upper[0], upper[1], upper[2]],
      [upper[0], upper[2], upper[3]],
      [lower[0], lower[1], lower[2]],
      [lower[0], lower[2], lower[3]],
    ],
    inside: [x, y + height / 2, z],
    color,
    top,
  }
}

/** A straight bar between two points, narrowing from one radius to the other. */
export function strut(
  from: Vec3,
  to: Vec3,
  [start, end]: readonly [number, number],
  color: PropColor,
  top?: PropColor,
  segments = 4,
): Part {
  const along = sub(to, from)
  // Any direction not in line with the bar gives two directions square to it.
  const helper: Vec3 = Math.abs(along[1]) > Math.hypot(along[0], along[2]) ? [1, 0, 0] : [0, 1, 0]
  const right = unit(cross(along, helper))
  const up = unit(cross(right, along))

  const end3 = (center: Vec3, radius: number): Vec3[] =>
    Array.from({ length: segments }, (_, i) => {
      const angle = ((i + 0.5) / segments) * Math.PI * 2
      const [r, u] = [Math.cos(angle) * radius, Math.sin(angle) * radius]
      return [
        center[0] + right[0] * r + up[0] * u,
        center[1] + right[1] * r + up[1] * u,
        center[2] + right[2] * r + up[2] * u,
      ]
    })

  const a = end3(from, start)
  const b = end3(to, end)
  return {
    triangles: [...band(a, b), ...fan(from, a), ...fan(to, b)],
    inside: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    color,
    top,
  }
}

function mapped(part: Part, move: (p: Vec3) => Vec3): Part {
  return {
    ...part,
    triangles: part.triangles.map(([a, b, c]): Triangle => [move(a), move(b), move(c)]),
    inside: move(part.inside),
  }
}

export const moved = (part: Part, [dx, dy, dz]: Vec3): Part => mapped(part, ([x, y, z]) => [x + dx, y + dy, z + dz])

/** Turns a part around one axis through the origin, following the right-hand rule. */
export function turned(part: Part, axis: 'x' | 'y' | 'z', angle: number): Part {
  const sin = Math.sin(angle)
  const cos = Math.cos(angle)
  return mapped(part, ([x, y, z]) => {
    if (axis === 'x') return [x, y * cos - z * sin, y * sin + z * cos]
    if (axis === 'y') return [x * cos + z * sin, y, z * cos - x * sin]
    return [x * cos - y * sin, x * sin + y * cos, z]
  })
}
