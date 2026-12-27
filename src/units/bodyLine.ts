import type { Body } from '../config'

/** Metres from a body's center to its farthest edge. */
export const bodyReach = ({ radius, halfLength = 0 }: Body): number => radius + halfLength

/**
 * Where on the middle line of a body turned to `heading` the point `(dx, dz)` from its center is nearest, in metres
 * ahead of the center. Always 0 for a round body, whose line is just its center.
 */
export function nearestAlong({ halfLength = 0 }: Body, heading: number, dx: number, dz: number): number {
  if (halfLength === 0) return 0
  return Math.min(Math.max(dx * Math.sin(heading) + dz * Math.cos(heading), -halfLength), halfLength)
}
