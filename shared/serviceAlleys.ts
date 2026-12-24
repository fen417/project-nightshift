import { clamp, offset, roadLayer, roads, type Pose } from './roads'

/** Back-of-house connections, deliberately outside the public spline/traffic/GPS
 * graph. The stable address IDs, race gate sequence and map do not change. */
const plan = [
  ['print', 0, 264, 50, 72, 3.8, 'brick'],
  ['copper', 5, 144, 6, 48, 3.8, 'market'],
  ['aura', 10, 696, 11, 336, 3.7, 'brick'],
  ['quay', 14, 648, 45, 48, 3.8, 'dock'],
  ['warehouse', 52, 528, 53, 48, 4, 'industry'],
  ['brass', 23, 336, 28, 144, 3.8, 'lumen'],
  ['south', 33, 696, 41, 168, 3.8, 'lumen'],
] as const
export const serviceAlleys = plan.map(([id, ar, as, br, bs, width, style]) => {
  const a = roads[ar].at(as), b = roads[br].at(bs)
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const origin = { ...a, yaw: Math.atan2(b.x - a.x, b.z - a.z) }
  return {
    id, width, style, length, origin, end: b,
    mouths: [{ ri: ar, s: as }, { ri: br, s: bs }] as const,
  }
})
export type ServiceAlley = (typeof serviceAlleys)[number]
type XZ = Pick<Pose, 'x' | 'z'>
export const alleyAt = (a: ServiceAlley, s: number, lane = 0) => offset(a.origin, lane, s)
export function alleyLocal(a: ServiceAlley, p: XZ) {
  const x = p.x - a.origin.x, z = p.z - a.origin.z
  const sin = Math.sin(a.origin.yaw), cos = Math.cos(a.origin.yaw)
  return { side: x * cos - z * sin, s: x * sin + z * cos }
}
export function alleyClearance(p: XZ): number {
  let d = Infinity
  for (const a of serviceAlleys) {
    const q = alleyLocal(a, p)
    const x = Math.abs(q.side) - a.width, z = Math.max(-q.s, q.s - a.length)
    d = Math.min(d, Math.hypot(Math.max(x, 0), Math.max(z, 0)) + Math.min(Math.max(x, z), 0))
  }
  return d
}
export function alleyMouth(ri: number, s: number, side?: number, pad = 4) {
  return serviceAlleys.some((a) => a.mouths.some((m, i) => {
    if (m.ri !== ri || Math.abs(m.s - s) > 30 + pad) return false
    const p = roads[ri].at(s, (side ?? 0) * (roads[ri].halfWidth + 1))
    if (side !== undefined) return alleyClearance(p) < pad
    const m0 = roads[ri].at(m.s)
    const target = i ? a.origin : a.end
    const cos = Math.cos(m0.yaw), sin = Math.sin(m0.yaw)
    const projection = Math.abs((target.x - m0.x) * cos - (target.z - m0.z) * sin) / a.length
    return Math.abs(m.s - s) < (roads[ri].halfWidth + a.width) / Math.max(.45, projection) + pad
  }))
}

/** Exact line/rectangle clipping; parameter interval where an existing curb
 * chord is inside the unmarked connection. Render and physics share the cut. */
export function clipAlley(a: ServiceAlley, p: XZ, q: XZ, pad = 0): [number, number] | undefined {
  const u = alleyLocal(a, p), v = alleyLocal(a, q)
  let lo = 0, hi = 1
  for (const [start, end, min, max] of [
    [u.side, v.side, -a.width - pad, a.width + pad],
    [u.s, v.s, -pad, a.length + pad],
  ]) {
    const dir = end - start
    if (Math.abs(dir) < 1e-10) {
      if (start < min || start > max) return
    } else {
      const t0 = (min - start) / dir, t1 = (max - start) / dir
      lo = Math.max(lo, Math.min(t0, t1))
      hi = Math.min(hi, Math.max(t0, t1))
      if (hi - lo < 1e-9) return
    }
  }
  return [lo, hi]
}

/** Reserve a drivable corridor and its narrow service verge before placing lots.
 * Frontage space +Z points into the property. SAT on the two oriented rectangles
 * avoids erasing other buildings merely because they share a bounding box. */
export function alleyHitsRect(front: Pose, width: number, depth: number, pad = 2.8) {
  const c = offset(front, 0, depth / 2)
  const sx = Math.cos(front.yaw), sz = -Math.sin(front.yaw)
  const fx = -sz, fz = sx
  return serviceAlleys.some((a) => {
    const middle = alleyAt(a, a.length / 2)
    const ax = Math.cos(a.origin.yaw), az = -Math.sin(a.origin.yaw)
    const bx = -az, bz = ax
    const dx = middle.x - c.x, dz = middle.z - c.z
    for (const [x, z] of [[sx, sz], [fx, fz], [ax, az], [bx, bz]]) {
      const r = Math.abs(x * sx + z * sz) * width / 2 + Math.abs(x * fx + z * fz) * depth / 2
      const t = Math.abs(x * ax + z * az) * (a.width + pad) + Math.abs(x * bx + z * bz) * a.length / 2
      if (Math.abs(dx * x + dz * z) > r + t) return false
    }
    return true
  })
}

/** Continuous asphalt ramp off the public street. Only the small local
 * corridor is sampled in the hot wheel path; no extra road ID or surface layer. */
export function alleyLift(a: ServiceAlley, p: XZ) {
  const q = alleyLocal(a, p)
  const m = a.mouths[q.s > a.length / 2 ? 1 : 0]
  const r = roads[m.ri]
  const d = r.nearest({ ...p, yaw: 0 }).d - r.halfWidth
  const f = clamp((d + .12) / 3)
  return roadLayer(m.ri) - .009 + (.235 - roadLayer(m.ri) + .009) * f * f * (3 - 2 * f)
}
export function serviceAlleyLift(x: number, z: number) {
  let top = 0
  for (const a of serviceAlleys) {
    const p = { x, z }, q = alleyLocal(a, p)
    if (q.s < 0 || q.s > a.length || Math.abs(q.side) > a.width + .25) continue
    top = Math.max(top, alleyLift(a, p))
  }
  return top
}
