import { lampColour } from './nightPhotometry'

export type DirectLightJob = { cells: number; lamps: Float32Array; axes?: Float32Array; span: number; left: number; bottom: number }
export const directLightCells = [0, 512, 768, 1024] as const

/** Static area-source moments in world metres, at a continuous XZ lattice.
 * Page 0: luminance-weighted position relative to texel, real absolute height,
 * mean horizontal radius (angular ambiguity of opposing sources).
 * Page 1: compressed linear spectral irradiance; alpha = peak confidence.
 * Compact directional field rather than one light list or loop per fragment.
 */
export function bakeDirectLight({ cells, lamps, axes, span, left, bottom }: DirectLightJob) {
  const stride = 8, samples = cells * cells, scale = cells / span
  const acc = new Float32Array(samples * stride)
  const tex = new Uint8Array(samples * 8)
  for (let i = 0; i < lamps.length; i += 6) {
    const [centerX, y, centerZ, half, radius, rgb] = lamps.subarray(i, i + 6)
    const street = rgb < 0, color = lampColour(rgb, true)
    const area = Math.max(.06, half * radius * 4)
    // Road luminaires are intense compact area sources; signage and facade
    // strips use smaller flux per unit area. The finite reach is tapered to
    // zero and limited by the existing spatial index's 32 m bounds.
    const flux = street ? 3.75 * Math.sqrt(area) : Math.min(3.1, 1.15 * Math.sqrt(area))
    const reach = street ? Math.min(32, 22 + 2.3 * Math.sqrt(area)) : Math.min(27, 11 + 4 * Math.sqrt(area))
    const red = ((color >> 16) / 255) ** 2, green = (((color >> 8) & 255) / 255) ** 2, blue = ((color & 255) / 255) ** 2
    const lum = .2126 * red + .7152 * green + .0722 * blue
    // Integrate long strips along their real horizontal axis. Keep total
    // flux constant and leave short lamps and compact port floods intact.
    const axis = i/3
    const count = axes && axis+1<axes.length && half>1.2 ? (half>4 ? 5 : 3) : 1
    for (let j=0;j<count;j++) {
      const offset = ((j+.5)*2/count-1)*half
      const x = centerX + offset*(axes?.[axis] ?? 0)
      const z = centerZ + offset*(axes?.[axis+1] ?? 0)
      const cx = (x - left) * scale - .5, cz = (z - bottom) * scale - .5, extent = reach * scale
      const ymin = Math.max(0, Math.ceil(cz - extent)), ymax = Math.min(cells - 1, Math.floor(cz + extent))
      const xmin = Math.max(0, Math.ceil(cx - extent)), xmax = Math.min(cells - 1, Math.floor(cx + extent))
      for (let row = ymin; row <= ymax; row++) for (let col = xmin; col <= xmax; col++) {
        const dx = (cx - col) / scale, dz = (cz - row) / scale, r2 = dx * dx + dz * dz
        if (r2 >= reach * reach) continue
        const border = 1 - r2 / (reach * reach)
        const power = flux/count * border * border / (1 + .062 * r2)
        const w = power * Math.max(.09, lum)
        const q = (row * cells + col) * stride
        acc[q] += w
        acc[q + 1] += dx * w
        acc[q + 2] += dz * w
        acc[q + 3] += y * w
        acc[q + 4] += Math.sqrt(r2) * w
        acc[q + 5] += red * power
        acc[q + 6] += green * power
        acc[q + 7] += blue * power
      }
    }
  }
  const byte = (x: number) => Math.round(255 * Math.min(1, Math.max(0, x)))
  const encode = (x: number) => byte(x / (1 + x))
  for (let i = 0; i < samples; i++) {
    const j = i * 4, q = i * stride, u = j + samples * 4
    const w = acc[q]
    tex[j] = tex[j + 1] = 128
    if (w <= 0) continue
    tex[j] = byte(.5 + acc[q + 1] / (w * 64))
    tex[j + 1] = byte(.5 + acc[q + 2] / (w * 64))
    tex[j + 2] = byte((acc[q + 3] / w + 16) / 144)
    tex[j + 3] = byte(acc[q + 4] / (w * 32))
    tex[u] = encode(acc[q + 5])
    tex[u + 1] = encode(acc[q + 6])
    tex[u + 2] = encode(acc[q + 7])
    tex[u + 3] = encode(w)
  }
  return tex
}
