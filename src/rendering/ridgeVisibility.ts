type Point = { x: number; y: number; z: number }

/** Test solid terrain only. These are the exact vertices of the 16 m ground
 * mesh, not the analytic height function (which can differ on road cuts).
 * Each tested section is an edge of that lattice, so its height is linear
 * between consecutive samples regardless of the quad's diagonal. */
export class RidgeVisibility {
  constructor(
    private heights: Float64Array,
    private west: number,
    private south: number,
    private depth: number,
  ) {}

  // The caller caches a 4 x 2 x 4 m eye cell. Cover every ray joining it to
  // the candidate, including the whole wind envelope of the branch cards.
  blocked(x: number, y: number, z: number, lo: Point, hi: Point) {
    const dx = (lo.x + hi.x) / 2 - x,
      dz = (lo.z + hi.z) / 2 - z
    const alongX = Math.abs(dx) > Math.abs(dz)
    const sign = (alongX ? dx : dz) < 0 ? -1 : 1
    const origin = alongX ? x : z,
      across = alongX ? z : x
    const a = sign * ((alongX ? lo.x : lo.z) - origin)
    const b = sign * ((alongX ? hi.x : hi.z) - origin)
    const near = Math.min(a, b) - 0.35,
      far = Math.max(a, b) + 0.35
    if (!(near > 38)) return false
    const left = (alongX ? lo.z : lo.x) - 0.35,
      right = (alongX ? hi.z : hi.x) + 0.35
    const start = alongX ? this.west : this.south,
      side = alongX ? this.south : this.west
    const width = this.heights.length / this.depth
    const stride = alongX ? 1 : this.depth
    // Require a section ABOVE the surface beyond the near clip, followed
    // by one BELOW it. This also fails open inside cuts and below the map.
    let above = false
    let at = Math.ceil((sign * origin + 8) / 16) * 16 - sign * origin
    for (; at < near && at < 850; at += 16) {
      const column = (origin + sign * at - start) / 16
      // Bounds on interpolation t over all eye and object depths.
      const t0 = (at - 2) / (far - 2),
        t1 = (at + 2) / (near + 2)
      const dl = left - (across - 2),
        dr = right - (across + 2)
      const l = across - 2 + dl * (dl < 0 ? t1 : t0)
      const r = across + 2 + dr * (dr < 0 ? t0 : t1)
      // The city streams ground at 900 m around the car. Allow for camera
      // offset, cell reuse and streaming hysteresis. Never use absent ground.
      if (at * at + Math.max(across - l, r - across) ** 2 > 850 ** 2) return false
      const first = Math.floor((l - side) / 16),
        last = Math.ceil((r - side) / 16)
      if (!(
        column >= 0 &&
        column < (alongX ? width : this.depth) &&
        first >= 0 &&
        last < (alongX ? this.depth : width)
      ))
        return false
      let index = column * (alongX ? this.depth : 1) + first * stride
      if (!above) {
        const dy = lo.y - 0.35 - (y - 1)
        const bottom = y - 1 + dy * (dy < 0 ? t1 : t0)
        above = true
        for (let i = first; i <= last; i++, index += stride) {
          if (!(this.heights[index] < bottom - 0.12)) {
            above = false
            break
          }
        }
      } else {
        const dy = hi.y + 0.35 - (y + 1)
        const top = y + 1 + dy * (dy < 0 ? t0 : t1)
        let below = true
        for (let i = first; i <= last; i++, index += stride) {
          if (!(this.heights[index] > top + 0.12)) {
            below = false
            break
          }
        }
        if (below) return true
      }
    }
    return false
  }
}
