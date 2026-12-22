import type { Pose } from '../../../shared/roads'
import type { Batch } from '../geometry'

/** Street-front origin, local +z runs into the plot. Reserve the cornice,
 * escape platforms and side walls, not just the centre of the building. */
export class Parcel {
  readonly c: number
  readonly s: number
  sx = 1
  sz = 1
  constructor(
    readonly front: Pose,
    readonly width: number,
    readonly depth: number,
    readonly fixed = false,
  ) {
    this.s = Math.sin(front.yaw)
    this.c = Math.cos(front.yaw)
  }
  // Support of the oriented rectangle along a separating axis, relative to the frontage.
  private extent(x: number, z: number) {
    return (
      Math.abs(x * this.c - z * this.s) * this.width * 0.5 * this.sx +
      Math.max(0, x * this.s + z * this.c) * this.depth * this.sz
    )
  }
  /** Positive when the envelopes overlap. Fast rejection also handles the distant skyline. */
  overlap(b: Parcel) {
    const x = b.front.x - this.front.x,
      z = b.front.z - this.front.z
    if (x * x + z * z > 82 * 82) return -Infinity
    const axis = (u: number, v: number) => this.extent(u, v) + b.extent(-u, -v) - x * u - z * v
    return Math.min(
      axis(this.c, -this.s),
      axis(-this.c, this.s),
      axis(this.s, this.c),
      axis(-this.s, -this.c),
      axis(b.c, -b.s),
      axis(-b.c, b.s),
      axis(b.s, b.c),
      axis(-b.s, -b.c),
    )
  }
  /** Resolve an inside bend once during layout. Keep the front entrance at its address.
   * Since envelopes only shrink, later neighbours cannot invalidate a previous fit. */
  fit(b: Parcel) {
    if (this.overlap(b) <= -0.16 || (this.fixed && b.fixed)) return
    const ax = this.sx,
      az = this.sz,
      bx = b.sx,
      bz = b.sz
    const apply = (t: number) => {
      if (!this.fixed) {
        this.sx = Math.min(ax, 1 - t * 0.34)
        this.sz = Math.min(az, 1 - t * 0.61)
      }
      if (!b.fixed) {
        b.sx = Math.min(bx, 1 - t * 0.34)
        b.sz = Math.min(bz, 1 - t * 0.61)
      }
    }
    let l = 0,
      h = 1.2
    for (let i = 0; i < 12; i++) {
      const t = (l + h) * 0.5
      apply(t)
      if (this.overlap(b) > -0.16) l = t
      else h = t
    }
    apply(h)
  }
  /** Apply to a slice of both resident and streamed geometry. Never scale height,
   * shop depth, shade projections or exterior furniture toward the carriageway. */
  conform(b: Batch, start: number) {
    const { sx, sz, c, s, front } = this
    if (sx === 1 && sz === 1) return
    const { pos, norm, uv, col } = b
    for (let j = start; j < pos.length; j += 3) {
      const i = j / 3,
        v = i * 2,
        k = col[i * 4 + 3]
      const dx = pos[j] - front.x,
        dz = pos[j + 2] - front.z
      const localX = dx * c - dz * s,
        localZ = dx * s + dz * c
      const x = localX * (sx - 1),
        z = Math.max(0, localZ) * (sz - 1)
      pos[j] += x * c + z * s
      pos[j + 2] += z * c - x * s
      if ((k === 70 || k === 71) && uv[v + 1] < -8192) {
        const px = uv[v] - front.x,
          pz = uv[v + 1] + 16384 - front.z
        const u = (px * c - pz * s) * (sx - 1),
          w = (px * s + pz * c) * (sz - 1)
        uv[v] += u * c + w * s
        uv[v + 1] += w * c - u * s
      }
      const nx = norm[j] * c - norm[j + 2] * s,
        nz = norm[j] * s + norm[j + 2] * c
      // Preserve window pitch on the shortened side walls.
      if (k === 1 || k === 13 || k === 22 || k === 23) uv[v] *= Math.abs(nx) > 0.9 ? sz : sx
      const a = nx / sx,
        d = nz / (localZ > 0 ? sz : 1)
      const inv = 1 / (Math.hypot(a, d, norm[j + 1]) || 1)
      norm[j] = (a * c + d * s) * inv
      norm[j + 1] *= inv
      norm[j + 2] = (d * c - a * s) * inv
    }
  }
}
