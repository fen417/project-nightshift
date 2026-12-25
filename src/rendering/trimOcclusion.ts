import type { Batch } from './geometry'
import type { Shape } from './cabinLayout'
import { TrimBatch } from './keycaps'

// Estimate contact in narrow seams and deeper recesses from surface area in
// two grids. Accumulate area rather than vertices so that small stitches don't
// blacken the whole seat. Run once per interior and cache only a byte per point.
const cache = new Map<string, Uint8Array>()

function field(m: Batch, size: number) {
  const step = 1 / size
  const stride = Math.ceil(2.4 * step),
    plane = stride * stride
  const voxels = new Float32Array(plane * 2 * stride)
  const { pos, idx } = m
  // The cabin bounds are inside [-1,1], [0,2], [-2.2,1.8].
  const x0 = stride * 0.5,
    y0 = stride * 0.5 - step,
    z0 = stride + step * 0.2
  const put = (x: number, y: number, z: number, area: number) => {
    const l = Math.floor(x),
      h = Math.floor(y),
      d = Math.floor(z)
    const i = l + h * stride + d * plane
    const a = x - l,
      b = y - h,
      c = z - d
    const ab = area * (1 - a) * (1 - b),
      bc = area * a * (1 - b),
      cd = area * (1 - a) * b,
      da = area * a * b
    voxels[i] += ab * (1 - c)
    voxels[i + 1] += bc * (1 - c)
    voxels[i + stride] += cd * (1 - c)
    voxels[i + stride + 1] += da * (1 - c)
    voxels[i + plane] += ab * c
    voxels[i + plane + 1] += bc * c
    voxels[i + plane + stride] += cd * c
    voxels[i + plane + stride + 1] += da * c
  }
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k] * 3,
      b = idx[k + 1] * 3,
      c = idx[k + 2] * 3
    const x = pos[a] * step + x0,
      y = pos[a + 1] * step + y0,
      z = pos[a + 2] * step + z0
    const ux = (pos[b] - pos[a]) * step,
      uy = (pos[b + 1] - pos[a + 1]) * step,
      uz = (pos[b + 2] - pos[a + 2]) * step
    const vx = (pos[c] - pos[a]) * step,
      vy = (pos[c + 1] - pos[a + 1]) * step,
      vz = (pos[c + 2] - pos[a + 2]) * step
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const area = Math.sqrt(nx * nx + ny * ny + nz * nz) * 0.5
    if (area < 0.26) {
      put(x + (ux + vx) / 3, y + (uy + vy) / 3, z + (uz + vz) / 3, area)
      continue
    }
    const n = Math.ceil(Math.sqrt(area * 2))
    const weight = area / (n * n)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n - i; j++) {
        const u = (i + 1 / 3) / n,
          v = (j + 1 / 3) / n
        put(x + u * ux + v * vx, y + u * uy + v * vy, z + u * uz + v * vz, weight)
        if (j + i === n - 1) continue
        const r = (i + 2 / 3) / n,
          s = (j + 2 / 3) / n
        put(x + r * ux + s * vx, y + r * uy + s * vy, z + r * uz + s * vz, weight)
      }
  }
  const sample = (x: number, y: number, z: number) => {
    const l = Math.floor(x),
      h = Math.floor(y),
      d = Math.floor(z)
    const i = l + h * stride + d * plane
    const a = x - l,
      b = y - h,
      c = z - d
    return (
      (1 - c) *
        ((1 - b) * ((1 - a) * voxels[i] + a * voxels[i + 1]) +
          b * ((1 - a) * voxels[i + stride] + a * voxels[i + stride + 1])) +
      c *
        ((1 - b) * ((1 - a) * voxels[i + plane] + a * voxels[i + plane + 1]) +
          b * ((1 - a) * voxels[i + plane + stride] + a * voxels[i + plane + stride + 1]))
    )
  }
  // Upholstery is double-sided. Sample on both sides and favour the exposed
  // hemisphere so a solid seat stays bright while joints pick up contact.
  const { norm } = m
  return (i: number) => {
    const x = pos[i] * step + x0,
      y = pos[i + 1] * step + y0,
      z = pos[i + 2] * step + z0
    const u = norm[i] * 1.04,
      v = norm[i + 1] * 1.04,
      w = norm[i + 2] * 1.04
    const open = Math.min(sample(x + u, y + v, z + w), sample(x - u, y - v, z - w))
    return Math.max(0, open - 0.105) * 0.78 + 0.24 * Math.max(0, sample(x, y, z) - 1)
  }
}

export function trimOcclusion(m: Batch, shape: Shape) {
  const count = m.pos.length / 3
  const key = shape + (m instanceof TrimBatch && m.roadLod ? ':road' : ':full')
  let shade = cache.get(key)
  if (!shade || shade.length !== count) {
    shade = new Uint8Array(count)
    const near = field(m, 0.034),
      far = field(m, 0.108)
    for (let i = 0; i < count; i++) {
      const dark = 0.39 * near(i * 3) + 0.243 * far(i * 3)
      shade[i] = Math.round(255 * (0.403 + 0.597 / (1 + dark * 1.64)))
    }
    cache.set(key, shade)
  }
  for (let i = 0; i < count; i++) {
    const k = i * 4,
      kind = m.col[k + 3]
    if (kind === 3) continue
    const contact = shade[i] / 255
    for (let j = k; j < k + 3; j++) m.col[j] *= contact
  }
}
