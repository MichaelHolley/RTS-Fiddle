import { FORMATIONS } from '../../src/config'
import type { UnitType } from '../../src/config'
import type { GlbAsset, Geometry } from '../../src/scene/gltf'
import { TEAM_MARKER } from '../../src/units/teamMarker'

/** Fewer run frames than this look jerky. */
const MIN_RUN_FRAMES = 12

/** Triangles one soldier may have per detail level. Zoomed out nearly every soldier is `far_`, so that one matters most. */
const TRIANGLE_LIMITS = { '': 8500, lod_: 3600, far_: 800 } as const
/** Walkers are few, so each may cost more; `''` is held back by the download, which stores it once per pose. */
const WALKER_TRIANGLE_LIMITS = { '': 9000, lod_: 5500, far_: 2500 } as const

/** Height, sole to top, as a multiple of the unit's `centerHeight`. */
const HEIGHT = { min: 1.6, max: 2.35 }
const GROUND_TOLERANCE = 0.03

/** Share of triangles that may stretch over two palette colors, which simplifying the far mesh can cause. */
const SMEAR_LIMIT = 0.03

/** Floats per vertex: position, u, normal, v. */
const STRIDE = 8

/** Rules every soldier GLB must keep for the game to draw it properly. Returns what is wrong with this one. */
export function checkModel({ meshes, images }: GlbAsset, { body, formations }: UnitType): string[] {
  const problems: string[] = []
  if (images.length !== 1) problems.push(`has ${images.length} images instead of one palette`)

  const runFrames = [...meshes.keys()].filter((name) => name.startsWith('run_')).length
  if (runFrames < MIN_RUN_FRAMES) problems.push(`has ${runFrames} run frames, fewer than ${MIN_RUN_FRAMES}`)

  const cycle = Array.from({ length: runFrames }, (_, i) => `run_${String(i).padStart(2, '0')}`)
  const roofed = formations?.some((formation) => FORMATIONS[formation].roof)
  const poses = ['idle', ...cycle, ...(roofed ? ['cover', ...cycle.map((pose) => `cover_${pose}`)] : [])]
  const expected = new Set(Object.keys(TRIANGLE_LIMITS).flatMap((prefix) => poses.map((pose) => prefix + pose)))
  for (const name of meshes.keys()) if (!expected.has(name)) problems.push(`has an unexpected mesh "${name}"`)

  const limits = body.walker ? WALKER_TRIANGLE_LIMITS : TRIANGLE_LIMITS
  for (const [prefix, limit] of Object.entries(limits)) {
    for (const pose of poses) {
      const mesh = meshes.get(prefix + pose)
      if (!mesh) {
        problems.push(`has no mesh "${prefix + pose}"`)
        continue
      }

      const triangles = mesh.indices.length / 3
      if (triangles === 0 || triangles > limit)
        problems.push(`${prefix + pose}: ${triangles} triangles, limit ${limit}`)
      if (!mesh.vertices.every(Number.isFinite)) problems.push(`${prefix + pose}: has invalid numbers`)
    }

    const idle = meshes.get(`${prefix}idle`)
    if (!idle) continue
    problems.push(...checkStance(idle, body.centerHeight).map((problem) => `${prefix}idle: ${problem}`))
    if (images.length > 0) problems.push(...checkColors(idle, images[0]).map((problem) => `${prefix}idle: ${problem}`))
  }

  return problems
}

function checkStance({ vertices }: Geometry, centerHeight: number): string[] {
  let bottom = Infinity
  let top = -Infinity
  for (let i = 1; i < vertices.length; i += STRIDE) {
    bottom = Math.min(bottom, vertices[i])
    top = Math.max(top, vertices[i])
  }

  const problems: string[] = []
  if (Math.abs(bottom) > GROUND_TOLERANCE) problems.push(`feet are ${bottom.toFixed(2)} m off the ground`)
  const [min, max] = [HEIGHT.min * centerHeight, HEIGHT.max * centerHeight]
  if (top < min || top > max) {
    problems.push(`is ${top.toFixed(2)} m tall, not ${min.toFixed(2)} to ${max.toFixed(2)} m`)
  }
  return problems
}

function checkColors({ vertices, indices }: Geometry, palette: GlbAsset['images'][number]): string[] {
  const colorAt = (vertex: number): number => {
    const x = Math.floor(vertices[vertex * STRIDE + 3] * palette.width)
    const y = Math.floor(vertices[vertex * STRIDE + 7] * palette.height)
    if (x < 0 || y < 0 || x >= palette.width || y >= palette.height) return -1

    const [r, g, b] = palette.levels[0].subarray((y * palette.width + x) * 4)
    return (r << 16) | (g << 8) | b
  }

  let smeared = 0
  let team = 0
  let outside = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [colorAt(indices[i]), colorAt(indices[i + 1]), colorAt(indices[i + 2])]
    if (a === -1 || b === -1 || c === -1) outside++
    else if (a !== b || b !== c) smeared++
    else if (a === TEAM_MARKER) team++
  }

  const triangles = indices.length / 3
  const problems: string[] = []
  if (outside > 0) problems.push(`${outside} triangles have texture coordinates outside the palette`)
  if (smeared > triangles * SMEAR_LIMIT) problems.push(`${smeared} of ${triangles} triangles smear two palette colors`)
  if (team === 0) problems.push('has no team-colored parts')
  return problems
}
