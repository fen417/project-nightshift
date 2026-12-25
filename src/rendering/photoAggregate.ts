// Two CC0 photogrammetric materials, four grayscale channels per page.
// One 2n×n RGBA sampler with periodic gutters (1/16 page on each side).
// Medium/High/Ultra use n=256/512/1024; Low never requests this source.
import scanURL from './asphalt04-packed.jpg?url'

export async function photoAggregate(n: number): Promise<Uint8Array | undefined> {
  if (n !== 256 && n !== 512 && n !== 1024) return
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return
  const abort = new AbortController()
  let bitmap: ImageBitmap | undefined
  const timeout = setTimeout(() => abort.abort(), 4000)
  try {
    const res = await fetch(scanURL, { signal: abort.signal, mode: 'same-origin' })
    if (!res.ok) return
    bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' })
    const source = 1024
    if (bitmap.width !== 2 * source || bitmap.height !== 4 * source) return
    const ctx = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const texels = new Uint8Array(2 * n * n * 4)
    // All atlas regions are monochrome, so neither JPEG chroma subsampling
    // nor the canvas's alpha/premultiply can corrupt tangent slopes or roughness.
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    for (let page = 0; page < 2; page++)
      for (let k = 0; k < 4; k++) {
        ctx.drawImage(bitmap, page * source, k * source, source, source, 0, 0, n, n)
        const pixels = ctx.getImageData(0, 0, n, n).data
        for (let y = 0; y < n; y++) {
          let src = y * n * 4, dst = (y * 2 * n + page * n) * 4 + k
          for (let x = 0; x < n; x++, src += 4, dst += 4) texels[dst] = pixels[src]
        }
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
