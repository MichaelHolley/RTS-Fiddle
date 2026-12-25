import type { PropColor } from '../config'
import { random } from '../random'
import type { Geometry } from '../scene/gltf'
import { DECK_OVERLAP, deckRise } from '../terrain/deck'
import type { Deck } from '../terrain/deck'
import { block, box, flatMesh, loft } from './lowPoly'
import type { Part, Vec3 } from './lowPoly'

/** Metres the piers and abutments reach below the water. */
const FOOTING = 3
/** Metres of stone between the top of an arch and the deck, and from the water to where the arches spring. */
const CROWN = 0.6
const SPRING = 0.2
/** Metres an arch spans at most, roughly, and the thickness of the piers between them. */
const SPAN = 11
const PIER = 1.6
/** Metres per straight piece of the arches. */
const PIECE = 0.8

/** Metres from the middle to the edge of the roadway, matching the road that leads onto the bridge. */
const LANE = 2.6
/** Metres per paving slab along and across the bridge. */
const SLAB = 1.6
const DASH = { spacing: 7, length: 3.5, width: 0.9 }

const PARAPET = { width: 0.55, height: 0.7 }
/** Metres the posts at the four corners rise above the deck. */
const POST_HEIGHT = 1.7

/** A stone bridge along the x axis, seen from the water's surface: low arches under a gently humped, paved deck. */
export function bridgeMesh(deck: Deck, water: number): Geometry {
  const { halfLength, halfWidth } = deck
  const rand = random(1)
  const parts: Part[] = []

  const top = (x: number): number => deck.level - water + deckRise(deck, x)
  const stone = halfWidth + PARAPET.width

  // The arches spring from abutments at both ends and from the piers between them.
  const river = (halfLength - DECK_OVERLAP) * 2
  const arches = Math.max(Math.round(river / SPAN), 1)
  const span = river / arches
  const underside = (x: number): number => {
    const at = (((x + river / 2) % span) + span) % span
    const off = (at - span / 2) / ((span - PIER) / 2)
    if (Math.abs(x) >= river / 2 || Math.abs(off) >= 1) return -FOOTING
    return SPRING + (top(x) - CROWN - SPRING) * Math.sqrt(1 - off * off)
  }

  const pieces = Math.ceil((halfLength * 2) / PIECE)
  const at = (i: number): number => (i / pieces) * halfLength * 2 - halfLength
  for (let i = 0; i < pieces; i++) {
    const [from, to] = [at(i), at(i + 1)]
    const under = underside((from + to) / 2)
    const body = (x: number) => ({ x, y: under, width: stone * 2, height: top(x) - 0.02 - under })
    parts.push(loft(body(from), body(to), 'masonry'))
  }

  // Paving: the road runs on between two strips of slabs.
  const columns = Math.round((halfLength * 2) / SLAB)
  const slab = (halfLength * 2) / columns
  const verge = Math.round((halfWidth - LANE) / SLAB)
  const row = (halfWidth - LANE) / verge
  for (let column = 0; column < columns; column++) {
    const from = column * slab - halfLength
    paved(from, from + slab, -LANE, LANE, 'paving')

    for (let i = 0; i < verge; i++) {
      for (const side of [-1, 1]) {
        const tint = rand()
        const color = tint < 0.2 ? 'pavingDark' : tint < 0.55 ? 'paving' : 'pavingLight'
        paved(from, from + slab, side * (LANE + i * row), side * (LANE + (i + 1) * row), color)
      }
    }
  }

  const dashes = Math.floor((halfLength * 2) / DASH.spacing)
  for (let i = 0; i < dashes; i++) {
    const middle = (i + 0.5 - dashes / 2) * DASH.spacing
    // In pieces, so they follow the hump.
    for (const half of [-0.5, 0]) {
      const from = middle + half * DASH.length
      paved(from, from + DASH.length / 2, -DASH.width / 2, DASH.width / 2, 'marking', 0.03)
    }
  }

  for (const side of [-1, 1]) {
    const z = side * (halfWidth + PARAPET.width / 2)

    for (let column = 0; column < columns; column++) {
      const wall = (x: number) => ({ x, y: top(x) - 0.1, width: PARAPET.width, height: PARAPET.height + 0.1 })
      const from = column * slab - halfLength
      parts.push(loft(wall(from), wall(from + slab), 'masonry', 'masonryLight', z))
    }

    // Buttresses against the piers, carried up as posts in the parapet.
    for (let i = 0; i <= arches; i++) {
      const x = i * span - river / 2
      const height = top(x) + PARAPET.height + 0.25 + FOOTING
      const size = [PIER * 0.8, PARAPET.width * 2] as const
      parts.push(block([x, -FOOTING, z + side * 0.2], height, size, size, 'masonry', 'masonryLight'))
    }

    for (const end of [-1, 1]) {
      const x = end * (halfLength - 0.4)
      const height = top(x) + POST_HEIGHT
      parts.push(
        block([x, -1, z], height + 1, [1.1, 1.1], [0.85, 0.85], 'masonry', 'masonryLight'),
        box([x, height, z], [0.5, 0.35, 0.5], 'lamp'),
      )
    }
  }

  return flatMesh(parts)

  /** A flat piece of paving on the deck, `lift` metres above it. */
  function paved(fromX: number, toX: number, fromZ: number, toZ: number, color: PropColor, lift = 0): void {
    const a: Vec3 = [fromX, top(fromX) + lift, fromZ]
    const b: Vec3 = [toX, top(toX) + lift, fromZ]
    const c: Vec3 = [toX, top(toX) + lift, toZ]
    const e: Vec3 = [fromX, top(fromX) + lift, toZ]
    const inside: Vec3 = [(fromX + toX) / 2, top(fromX) - 1, (fromZ + toZ) / 2]
    parts.push({
      triangles: [
        [a, b, c],
        [a, c, e],
      ],
      inside,
      color,
    })
  }
}
