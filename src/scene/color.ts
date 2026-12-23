export const linear = (channel: number): number => channel ** 2.2

/** Linear RGB of an sRGB hex color. */
export function linearColor(hex: number): [number, number, number] {
  return [linear((hex >> 16) / 255), linear(((hex >> 8) & 0xff) / 255), linear((hex & 0xff) / 255)]
}
