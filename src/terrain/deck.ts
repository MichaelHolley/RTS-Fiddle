import { BRIDGE } from '../config'
import { alongCrossing, besideCrossing } from './crossings'
import type { Crossing } from './crossings'

/** Metres the deck reaches onto the embankments, so the ground never gapes where the two meet. */
export const DECK_OVERLAP = 3
/** Metres the deck lies above the embankments, so it never flickers against them. */
const LIP = 0.05

/** The part of a bridge over the river; its ramps are embankments of raised ground, see `land.ts`. */
export interface Deck extends Crossing {
  /** Height of its ends. */
  level: number
}

export const createDeck = (bridge: Crossing, water: number): Deck => ({
  ...bridge,
  halfLength: bridge.halfLength - BRIDGE.ramp + DECK_OVERLAP,
  level: water + BRIDGE.clearance + LIP,
})

/** Metres the deck arches above its ends, `along` metres from its middle. */
export const deckRise = ({ halfLength }: Crossing, along: number): number =>
  BRIDGE.rise * (1 - (along / halfLength) ** 2)

/** Height of the deck under a position, `-Infinity` beside every bridge. */
export function deckHeight(decks: readonly Deck[], x: number, z: number): number {
  for (const deck of decks) {
    const along = alongCrossing(deck, x, z)
    if (Math.abs(along) > deck.halfLength || Math.abs(besideCrossing(deck, x, z)) > deck.halfWidth) continue

    return deck.level + deckRise(deck, along)
  }

  return -Infinity
}
