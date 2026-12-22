import type { Image } from '@dylanebert/shallot/rendering'

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
/** Channels per pixel by PNG color type. */
const PNG_CHANNELS: Partial<Record<number, number>> = { 2: 3, 6: 4 }

/** An engine image from raw sRGB pixels. Needs no canvas, so it also works outside a browser. */
export function rgbaImage(width: number, height: number, pixels: Uint8Array | Uint8ClampedArray): Image {
  const bytes = new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength)
  return { format: 'rgba8unorm', width, height, levels: [bytes] }
}

/** The PNG spec's Paeth predictor: whichever of left, up and up-left is closest to `left + up - upLeft`. */
function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft
  const toLeft = Math.abs(estimate - left)
  const toUp = Math.abs(estimate - up)
  const toUpLeft = Math.abs(estimate - upLeft)

  if (toLeft <= toUp && toLeft <= toUpLeft) return left
  return toUp <= toUpLeft ? up : upLeft
}

/** Undoes PNG's per-row filters: each row is a filter byte, then bytes stored relative to their neighbours. */
function unfilter(raw: Uint8Array, stride: number, height: number, channels: number): Uint8Array {
  const out = new Uint8Array(stride * height)

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x
      const left = x >= channels ? out[at - channels] : 0
      const up = y > 0 ? out[at - stride] : 0
      const upLeft = x >= channels && y > 0 ? out[at - stride - channels] : 0

      const predicted = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter]
      if (predicted === undefined) throw new Error(`PNG has unknown row filter ${filter}`)

      out[at] = raw[y * (stride + 1) + 1 + x] + predicted
    }
  }

  return out
}

/** Decodes the PNGs Blender embeds in a GLB: 8-bit RGB or RGBA, not interlaced. */
export async function decodePng(png: Uint8Array<ArrayBuffer>): Promise<Image> {
  if (PNG_SIGNATURE.some((byte, i) => png[i] !== byte)) throw new Error('not a PNG file')

  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const width = view.getUint32(16)
  const height = view.getUint32(20)

  const [depth, colorType, , , interlace] = png.subarray(24, 29)
  const channels = PNG_CHANNELS[colorType]
  if (depth !== 8 || !channels || interlace !== 0) throw new Error('only 8-bit RGB or RGBA PNGs are supported')

  const compressed: Uint8Array<ArrayBuffer>[] = []
  for (let offset = PNG_SIGNATURE.length; offset < png.length;) {
    const length = view.getUint32(offset)
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8))
    if (type === 'IDAT') compressed.push(png.subarray(offset + 8, offset + 8 + length))
    offset += length + 12
  }

  const inflated = new Blob(compressed).stream().pipeThrough(new DecompressionStream('deflate'))
  const raw = new Uint8Array(await new Response(inflated).arrayBuffer())
  const samples = unfilter(raw, width * channels, height, channels)

  const pixels = new Uint8Array(width * height * 4).fill(255)
  for (let i = 0; i < width * height; i++) {
    pixels.set(samples.subarray(i * channels, (i + 1) * channels), i * 4)
  }

  return rgbaImage(width, height, pixels)
}
