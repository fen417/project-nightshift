import type { DirectLightJob } from './directLightBake'
import { lampColour } from './nightPhotometry'

// The fixed grid is shared by every receiver and every camera. One texel
// selects up to four real strips. Three subsequent texels per source give
// centre/extent, axis/radius and colour. No texture updates while driving.
export const fixtureCells = 832 // four metres across the city field
const size = fixtureCells
const table = size * size * 4

export function bakeFixtureGrid({ lamps, axes, span, left, bottom }: DirectLightJob) {
  const count = lamps.length / 6
  // A positive integer address with four fractional mask bits fits exactly
  // in float32. Also leave room for the table on 2048-wide capable devices.
  const height = size + Math.ceil(((count + 1) * 3) / size)
  if (!axes || height > 2048) return
  const data = new Float32Array(size * height * 4)
  const rank = new Float32Array(table)
  const scale = size / span
  for (let id = 1; id <= count; id++) {
    const i = (id - 1) * 6
    const x = lamps[i],
      y = lamps[i + 1],
      z = lamps[i + 2]
    const half = lamps[i + 3],
      radius = lamps[i + 4],
      color = lamps[i + 5]
    const dx = axes[i / 3] ?? 1,
      dz = axes[i / 3 + 1] ?? 0
    const rgb = lampColour(color, true)
    const r = (rgb >> 16) / 255,
      g = ((rgb >> 8) & 255) / 255,
      b = (rgb & 255) / 255
    data.set([x, y, z, half, dx, 0, dz, radius, r, g, b, color < 0 ? 1 : 0.86], table + id * 12)
    const priority =
      (color < 0 ? 1.4 : 1) *
      (0.36 + 0.21 * r + 0.72 * g + 0.07 * b) *
      (0.55 + Math.min(1.2, Math.sqrt(half * radius)))
    const sx = (x - left) * scale - 0.5,
      sz = (z - bottom) * scale - 0.5
    const extent = (32 + half) * scale
    const endX = Math.min(size - 1, Math.floor(sx + extent))
    const endZ = Math.min(size - 1, Math.floor(sz + extent))
    for (let row = Math.max(0, Math.ceil(sz - extent)); row <= endZ; row++) {
      for (let col = Math.max(0, Math.ceil(sx - extent)); col <= endX; col++) {
        const u = (col - sx) / scale,
          v = (row - sz) / scale
        const slide = Math.min(half, Math.max(-half, u * dx + v * dz))
        const d2 = (u - slide * dx) ** 2 + (v - slide * dz) ** 2
        if (d2 > 32 * 32) continue
        const score = priority / (29 + d2)
        const q = (row * size + col) * 4
        if (rank[q + 3] >= score) continue
        let j = q + 3
        while (j > q && score > rank[j - 1]) {
          rank[j] = rank[j - 1]
          data[j] = data[j - 1]
          j--
        }
        rank[j] = score
        data[j] = id
      }
    }
  }

  // Keep a light at a grid corner only if all four incident cells contain
  // it. Adjacent cells then interpolate exactly the same radiance on their
  // common edge, including when the order of sources is completely different.
  const has = (p: number, id: number) =>
    (data[p] | 0) === id || (data[p + 1] | 0) === id || (data[p + 2] | 0) === id || (data[p + 3] | 0) === id
  const stride = 4 * size
  for (let p = 0; p < table; p += 4) {
    if (!data[p]) continue
    const left = p % stride !== 0,
      right = p % stride !== stride - 4
    for (let i = p; i < p + 4 && data[i]; i++) {
      const id = data[i]
      const a = left && has(p - 4, id),
        b = right && has(p + 4, id)
      const c = p >= stride && has(p - stride, id),
        d = p < table - stride && has(p + stride, id)
      const mask =
        +(a && c && has(p - stride - 4, id)) +
        2 * +(b && c && has(p - stride + 4, id)) +
        4 * +(a && d && has(p + stride - 4, id)) +
        8 * +(b && d && has(p + stride + 4, id))
      data[i] += mask / 16
    }
  }
  return data
}
