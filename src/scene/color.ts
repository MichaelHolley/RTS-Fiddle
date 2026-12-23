export const linear = (channel: number): number => channel ** 2.2

/** Linear RGB of an sRGB hex color. */
export function linearColor(hex: number): [number, number, number] {
  return [linear((hex >> 16) / 255), linear(((hex >> 8) & 0xff) / 255), linear((hex & 0xff) / 255)]
}

/** Alpha byte that marks a texture pixel as glowing, from 0 to 1; opaque pixels don't glow (see `celMaterial.ts`). */
export const glowAlpha = (glow: number): number => Math.round(255 * (1 - glow))
