import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import type { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { FootprintGrid } from './spatialVisibility'
import type { RidgeVisibility } from './ridgeVisibility'

type Wall = { x: number; z: number; tx: number; tz: number; w: number; lo: number; hi: number }
type Cone = Wall & { nx: number; nz: number; l: number; r: number; top: number; bottom: number }

// Only complete opaque vertical rectangles from BlockShells. No interpolated
// skyline, foliage, glazing, signage, slopes or assumed building footprints.
export class Facades extends FootprintGrid<Wall> {
  constructor() {
    super(64)
  }
  collect(p: number[]) {
    for (let i = 0; i < p.length; i += 12) {
      if (
        p[i + 1] !== p[i + 4] ||
        p[i + 7] !== p[i + 10] ||
        p[i] !== p[i + 9] ||
        p[i + 2] !== p[i + 11] ||
        p[i + 3] !== p[i + 6] ||
        p[i + 5] !== p[i + 8]
      )
        continue
      const dx = p[i + 3] - p[i],
        dz = p[i + 5] - p[i + 2],
        width = Math.hypot(dx, dz)
      const x = p[i] + dx / 2,
        z = p[i + 2] + dz / 2
      const lo = Math.min(p[i + 1], p[i + 7]) + 0.15,
        hi = Math.max(p[i + 1], p[i + 7]) - 0.15
      if (width < 7 || hi - lo < 6) continue
      this.insert(
        { x, z, tx: dx / width, tz: dz / width, w: width / 2 - 0.15, lo, hi },
        x - 92,
        z - 92,
        x + 92,
        z + 92,
      )
    }
  }
}

// Cache the potentially visible set for a 4 x 2 x 4 m eye cell. Each edge
// plane uses the smallest slope over that whole cell, including negative
// numerators. A partial intersection is always considered visible.
export class StreetVisibility {
  private cones: Cone[] = []
  private memo = new WeakMap<AbstractMesh, boolean>()
  private ridgeMemo = new WeakMap<object, boolean>()
  private useRidges = false
  private x = Infinity
  private y = Infinity
  private z = Infinity
  enabled = false
  range = 0
  rejected = 0
  hidden = 0
  terrainHidden = 0
  constructor(private walls: Facades, private ridges?: RidgeVisibility) {}
  prepare(eye: Vector3, nearRadius = Infinity) {
    this.rejected = this.hidden = this.terrainHidden = 0
    if (!this.enabled) return
    this.useRidges = !!this.ridges && nearRadius <= 4 && eye.z >= 950
    const x = Math.floor(eye.x / 4) * 4 + 2,
      y = Math.floor(eye.y / 2) * 2 + 1,
      z = Math.floor(eye.z / 4) * 4 + 2
    if (x === this.x && y === this.y && z === this.z) return
    this.x = x
    this.y = y
    this.z = z
    this.memo = new WeakMap()
    this.ridgeMemo = new WeakMap()
    this.cones.length = 0
    for (const wall of this.walls.at(x, z)) {
      const { tx, tz, w, hi, lo } = wall
      const dx = x - wall.x,
        dz = z - wall.z,
        u = dx * tx + dz * tz,
        v = dx * tz - dz * tx
      const d = Math.abs(v),
        pad = 2 * (Math.abs(tx) + Math.abs(tz))
      // Even the furthest corner must be inside the solid part of Low's
      // fade (142 * .76), with room for camera motion and streaming slack.
      if (d < pad + 2 || d * d + (Math.abs(u) + w) ** 2 > 92 ** 2) continue
      const slope = (a: number) => a / (a < 0 ? d - pad : d + pad)
      const sign = v > 0 ? 1 : -1
      this.cones.push({
        ...wall,
        nx: -tz * sign,
        nz: tx * sign,
        l: slope(w + u - pad),
        r: slope(w - u - pad),
        top: slope(hi - y - 1),
        bottom: slope(y - 1 - lo),
      })
    }
  }
  behindRidge(id: object, min: Vector3, max: Vector3) {
    if (!this.useRidges) return false
    let blocked = this.ridgeMemo.get(id)
    if (blocked === undefined) {
      blocked = this.ridges!.blocked(this.x, this.y, this.z, min, max)
      this.ridgeMemo.set(id,blocked)
    }
    if (blocked) this.terrainHidden++
    return blocked
  }
  private blocked(m: AbstractMesh) {
    const prior = this.memo.get(m)
    if (prior !== undefined) return prior
    const { centerWorld: p, extendSizeWorld: s } = m.getBoundingInfo().boundingBox
    const sx = s.x + 0.25,
      sy = s.y + 0.25,
      sz = s.z + 0.25
    for (const c of this.cones) {
      const dx = p.x - c.x,
        dz = p.z - c.z,
        h = dx * c.nx + dz * c.nz
      const dh = sx * Math.abs(c.nx) + sz * Math.abs(c.nz)
      if (
        h <= dh ||
        p.y + sy > c.hi + h * c.top - dh * Math.abs(c.top) ||
        p.y - sy < c.lo - h * c.bottom + dh * Math.abs(c.bottom)
      )
        continue
      const u = dx * c.tx + dz * c.tz,
        du = sx * Math.abs(c.tx) + sz * Math.abs(c.tz)
      if (u + du > c.w + h * c.r - dh * Math.abs(c.r) || du - u > c.w + h * c.l - dh * Math.abs(c.l)) continue
      this.memo.set(m, true)
      return true
    }
    this.memo.set(m, false)
    return false
  }
  // Mirrors have their own eye and clip plane. Never borrow a camera's PVS
  // when a clipping plane may have cut a hole in one of its occluders.
  reject(m: AbstractMesh, eye: Vector3, clip?: Vector4, secondary = false) {
    if (!this.enabled || !m.isWorldMatrixFrozen || m.alwaysSelectAsActiveMesh || m.metadata?.moving)
      return false
    const reach = m.metadata?.detailReach
    const proxy = m.name === 'Liora · distant block'
    if (!reach && !proxy && m.name !== 'block' && m.name !== 'tarmac') return false
    const { centerWorld: p, extendSizeWorld: s, minimumWorld, maximumWorld } = m.getBoundingInfo().boundingBox
    if (clip) {
      // Use the currently bound plane (the harbour shares the road list).
      const { x, y, z, w } = clip
      if (x * p.x + y * p.y + z * p.z + w + Math.abs(x) * s.x + Math.abs(y) * s.y + Math.abs(z) * s.z < -0.3)
        return true
    }
    const dx = Math.abs(p.x - eye.x),
      dz = Math.abs(p.z - eye.z)
    if (reach && Math.max(0, dx - s.x) ** 2 + Math.max(0, dz - s.z) ** 2 > (reach + 1) ** 2) return true
    if (proxy && (dx + s.x) ** 2 + (dz + s.z) ** 2 < (0.76 * this.range - 1) ** 2) return true
    if (secondary || clip) return false
    if (this.behindRidge(m, minimumWorld, maximumWorld)) return true
    if (!this.blocked(m)) return false
    this.hidden++
    return true
  }
}
