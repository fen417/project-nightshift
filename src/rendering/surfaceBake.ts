/** Pure worker-side bake. WebGL resources belong to the render thread. */
import { skylineMap } from './skylineBake'
export type BakeJob = { size: number; cells: number; lamps: Float32Array; walls?: Float32Array; facades?: Float32Array }
export type SurfaceMaps = { aggregate?: Uint8Array; probes?: Uint8Array; skyline?: Uint8Array }
export const probeSpan = 3584
export const probeLeft = -1664
export const probeSouth = -1792
export const directions = 8
// The vehicle skyline atlas packs existing RGB/elevation plus one static facade metadata page.
export const skylinePages = 2

/** Periodic, metric aggregate. RG = tangent slopes, B = roughness, A = albedo.
 * Keep derivatives continuous over wrap seams before hardware mip filtering. */
export function aggregateMap(size: number) {
  let seed = 17197
  const next = () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
  const h = new Float32Array(size * size)
  const rgba = new Uint8ClampedArray(h.length * 4)
  for (const [period, amplitude] of [
    [16, 0.43],
    [48, 0.28],
    [128, 0.19],
    [256, 0.1],
    [512, 0.065],
  ]) {
    if (period > size / 2) break
    const lattice = Float32Array.from({ length: period * period }, next)
    for (let y = 0; y < size; y++) {
      const v = (y * period) / size,
        j = Math.floor(v),
        t = v - j,
        w = t * t * (3 - 2 * t)
      const a = j * period,
        b = ((j + 1) % period) * period
      for (let x = 0; x < size; x++) {
        const u = (x * period) / size,
          i = Math.floor(u),
          k = (i + 1) % period,
          s = u - i,
          f = s * s * (3 - 2 * s)
        const top = lattice[a + i] * (1 - f) + lattice[a + k] * f
        const bottom = lattice[b + i] * (1 - f) + lattice[b + k] * f
        h[y * size + x] += amplitude * (top + (bottom - top) * w - 0.5)
      }
    }
  }
  const mask = size - 1
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const j = y * size + x,
        i = j * 4,
        grit = (next() - 0.5) * 0.072
      const dx = h[y * size + ((x - 1) & mask)] - h[y * size + ((x + 1) & mask)]
      const dy = h[((y - 1) & mask) * size + x] - h[((y + 1) & mask) * size + x]
      rgba[i] = 128 + 416 * dx
      rgba[i + 1] = 128 + 416 * dy
      rgba[i + 2] = 128 + 174 * (h[j] + grit) + 60 * (Math.abs(dx) + Math.abs(dy))
      rgba[i + 3] = 128 + 228 * (h[j] + grit)
    }
  return new Uint8Array(rgba.buffer)
}

/** Horizontal low-frequency reflection probes. Eight azimuths per site,
 * spaced in world metres. The diffuse lobe in alpha is shared by directions.
 * Source lights are the same strips as the direct specular solver. */
export function probeMap(cells: number, lamps: Float32Array) {
  const page = cells * cells * 4,
    step = probeSpan / cells
  const flux = new Float32Array(page * directions)
  const radius = 108
  for (let i = 0; i < lamps.length; i += 4) {
    const x = (lamps[i] - probeLeft) / step - 0.5,
      z = (lamps[i + 1] - probeSouth) / step - 0.5
    const rgb = lamps[i + 2],
      area = lamps[i + 3],
      reach = radius / step
    for (let v = Math.max(0, Math.ceil(z - reach)); v <= Math.min(cells - 1, z + reach); v++)
      for (let u = Math.max(0, Math.ceil(x - reach)); u <= Math.min(cells - 1, x + reach); u++) {
        const dx = (x - u) * step,
          dz = (z - v) * step,
          d = Math.hypot(dx, dz)
        if (d >= radius) continue
        const l = (Math.min(2, Math.sqrt(area) * 0.5) * (1 - d / radius) ** 2) / (1 + 0.00092 * d * d)
        const a = (Math.atan2(dz, dx) * directions) / (2 * Math.PI) + directions
        for (let k = -1; k <= 2; k++) {
          const bin = Math.floor(a) + k,
            angle = bin - a
          const weight = l * Math.max(0, 1 - Math.abs(angle) * 0.6)
          const j = (v * cells + u) * 4 + (bin % directions) * page
          flux[j] += (rgb >> 16) * weight
          flux[j + 1] += ((rgb >> 8) & 255) * weight
          flux[j + 2] += (rgb & 255) * weight
        }
        flux[(v * cells + u) * 4 + 3] += l
      }
  }
  const texels = new Uint8Array(flux.length)
  for (let i = 0; i < flux.length; i += 4) {
    for (let c = 0; c < 3; c++) texels[i + c] = (255 * flux[i + c]) / (345 + flux[i + c])
    const a = flux[(i % page) + 3]
    texels[i + 3] = (255 * a) / (4 + a)
  }
  return texels
}
export function bakeSurface({ size, cells, lamps, walls, facades }: BakeJob): SurfaceMaps {
  return {
    aggregate: size ? aggregateMap(size) : undefined,
    ...(cells && walls?.length ? { skyline: skylineMap(cells, walls, facades) } : {}),
    probes: cells ? probeMap(cells, lamps) : undefined,
  }
}
