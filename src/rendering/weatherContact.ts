import type { Scene } from '@babylonjs/core/scene'
import { FootprintGrid } from './spatialVisibility'

interface Row {
  vertices: ArrayLike<number>
  from: number
  to: number
  x0: number
  z0: number
  x1: number
  z1: number
}

// Interpolate within an actual triangle of the opaque road mesh. Keep the
// highest layer at a crossing, even if the road entering it has a lower tag.
function triangle(p: ArrayLike<number>, i: number, j: number, k: number, x: number, z: number) {
  const a = p[j] - p[i],
    b = p[j + 2] - p[i + 2],
    c = p[k] - p[i],
    d = p[k + 2] - p[i + 2]
  const det = a * d - b * c
  if (Math.abs(det) < 1e-8) return -Infinity
  const dx = x - p[i],
    dz = z - p[i + 2]
  const u = (dx * d - dz * c) / det,
    v = (dz * a - dx * b) / det
  if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) return -Infinity
  return p[i + 1] + u * (p[j + 1] - p[i + 1]) + v * (p[k + 1] - p[i + 1])
}

/** Render-only projection. Borrow Babylon's retained CPU positions rather
 * than tessellating a duplicate road or calling physics for each wheel.
 * Tarmac is emitted by Batch.quad as ABC/ACD in world space, six quads
 * per 2 m section. Group a few consecutive sections per spatial record. */
export class WetContact {
  private rows = new FootprintGrid<Row>(12)
  constructor(scene: Scene) {
    for (const mesh of scene.meshes) {
      if (mesh.name !== 'tarmac') continue
      const p = mesh.getVerticesData('position')
      if (!p) continue
      this.register(p)
    }
  }
  private register(p: ArrayLike<number>) {
    const stride = 12 * 6 * 3
    for (let from = 0; from < p.length; from += stride) {
      const to = Math.min(p.length, from + stride)
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity
      for (let i = from; i < to; i += 3) {
        x0 = Math.min(x0, p[i])
        x1 = Math.max(x1, p[i])
        z0 = Math.min(z0, p[i + 2])
        z1 = Math.max(z1, p[i + 2])
      }
      this.rows.insert({ vertices: p, from, to, x0, z0, x1, z1 }, x0, z0, x1, z1)
    }
  }
  height(x: number, z: number) {
    let h = -Infinity
    for (const row of this.rows.at(x, z)) {
      if (x < row.x0 || x > row.x1 || z < row.z0 || z > row.z1) continue
      const p = row.vertices
      for (let i = row.from; i < row.to; i += 12) {
        if (
          x < Math.min(p[i], p[i + 3], p[i + 6], p[i + 9]) ||
          x > Math.max(p[i], p[i + 3], p[i + 6], p[i + 9]) ||
          z < Math.min(p[i + 2], p[i + 5], p[i + 8], p[i + 11]) ||
          z > Math.max(p[i + 2], p[i + 5], p[i + 8], p[i + 11])
        )
          continue
        h = Math.max(h, triangle(p, i, i + 3, i + 6, x, z), triangle(p, i, i + 6, i + 9, x, z))
      }
    }
    return h
  }
}
