// The packed source is one 4 m CC0 scan. Medium through Ultra decode into
// their existing 256/512/1024 slots. Low never requests this source.
import scanURL from './asphalt04-packed.jpg?url'

export async function photoAggregate(n: number): Promise<Uint8Array | undefined> {
  if (n !== 256 && n !== 512 && n !== 1024) return
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return
  const abort = new AbortController()
  let bitmap: ImageBitmap | undefined
  const timeout = setTimeout(() => abort.abort(), 2500)
  try {
    const res = await fetch(scanURL, { signal: abort.signal, mode: 'same-origin' })
    if (!res.ok) return
    bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' })
    const source = 1024, half = source >> 1
    if (bitmap.width !== source || bitmap.height !== 2 * source) return
    const ctx = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const texels = new Uint8Array(n * n * 4)
    // All atlas regions are monochrome, so neither JPEG chroma subsampling
    // nor the canvas's alpha/premultiply can corrupt tangent slopes or roughness.
    const channels = [[0, source, half], [half, source, half], [0, source + half, half], [0, 0, source]]
    ctx.imageSmoothingEnabled = true
    for (let k = 0; k < 4; k++) {
      const [x, y, side] = channels[k]
      ctx.drawImage(bitmap, x, y, side, side, 0, 0, n, n)
      const pixels = ctx.getImageData(0, 0, n, n).data
      for (let j = 0; j < pixels.length; j += 4) texels[j + k] = pixels[j]
    }
    return texels
  } catch {
    // Offline / unsupported decoder: retain the original seeded asphalt bake.
    return
  } finally {
    clearTimeout(timeout)
    bitmap?.close()
  }
}
