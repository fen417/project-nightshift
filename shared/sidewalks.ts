// Selected drive-up aprons, not extra traffic lanes. Canonical road edges,
// minimap, route graph and traffic lanes stay untouched.
import { curbs, edge } from './curbs'
import { isLumenRoad, lumenWalkY } from './lumen'
import { clamp, ground, offset, roadLayer, roads, type Pose } from './roads'

export const sidewalkPockets = [
  { ri: 5, s: 556, side: 1 },
  { ri: 9, s: 208, side: 1 },
  { ri: 13, s: 124, side: -1 },
  { ri: 14, s: 100, side: -1 },
  { ri: 24, s: 364, side: -1 },
  { ri: 23, s: 520, side: 1 },
  { ri: 48, s: 172, side: -1 },
  { ri: 49, s: 172, side: 1 },
] as const
const half = 32, taper = 12, width = 3.6
export function sidewalkAccessAt(ri: number, s: number, side: number, pad = 0) {
  return sidewalkPockets.some((p) => p.ri === ri && p.side === side && Math.abs(s - p.s) < half + pad)
}
export function sidewalkOffset(ri: number, s: number, side: number) {
  const p = sidewalkPockets.find((p) => p.ri === ri && p.side === side && Math.abs(s - p.s) < half)
  if (!p) return 0
  const u = clamp((half - Math.abs(s - p.s)) / taper)
  return width * u * u * (3 - 2 * u)
}
export function sidewalkReserved(p: Pose, pad = 0) {
  return sidewalkPockets.some(({ ri, s, side }) => {
    const road = roads[ri]
    const centre = road.at(s)
    if (Math.hypot(p.x - centre.x, p.z - centre.z) > half + road.halfWidth + width + pad + 6) return false
    const n = road.nearest(p)
    if (!sidewalkAccessAt(ri, n.s, side, pad)) return false
    const q = road.at(n.s, edge(ri, n.s, side))
    const d = side * ((p.x - q.x) * Math.cos(q.yaw) - (p.z - q.z) * Math.sin(q.yaw))
    return d >= -pad && d <= sidewalkOffset(ri, n.s, side) + pad
  })
}
export const sidewalkDeck = (ri: number) => isLumenRoad(ri) ? lumenWalkY : 0.12
// Same curb profile for the tire support and the rendered wedge.
export function sidewalkRamp(ri: number, s: number, side: number) {
  const weight = clamp(sidewalkOffset(ri, s, side) / .85)
  return { x: -.05 - .60 * weight, weight }
}
export function sidewalkBoundary() {
  return curbs.map((section, ri) => section.map(c => {
    const a = sidewalkOffset(ri, c.start, c.side), b = sidewalkOffset(ri, c.end, c.side)
    return a || b ? { ...c, a: offset(c.a, c.side*a), b: offset(c.b, c.side*b) } : c
  }))
}
type Span = { ri: number; a: Pose; b: Pose; start: number; end: number; side: number; dx: number; dz: number; len: number }
const cells = new Map<number, Span[]>()
const cell = (n: number) => Math.floor(n / 16)
const key = (x: number, z: number) => 65536*x + z
for (const { ri, side, s } of sidewalkPockets) {
  for (const c of curbs[ri]) {
    if (c.side !== side || c.end <= s-half || c.start >= s+half) continue
    const dx = c.b.x-c.a.x, dz = c.b.z-c.a.z, len = Math.hypot(dx,dz)
    const span = { ...c, ri, dx,dz,len }
    for (let x = cell(Math.min(c.a.x,c.b.x)-5); x <= cell(Math.max(c.a.x,c.b.x)+5); x++)
      for (let z = cell(Math.min(c.a.z,c.b.z)-5); z <= cell(Math.max(c.a.z,c.b.z)+5); z++) {
        const k = key(x,z), list = cells.get(k) ?? []
        list.push(span); cells.set(k,list)
      }
  }
}
export function sidewalkLift(x: number,z: number): number | undefined {
  let result: number | undefined, nearest = Infinity
  for (const c of cells.get(key(cell(x),cell(z))) ?? []) {
    const ax = x-c.a.x, az = z-c.a.z, raw = (ax*c.dx+az*c.dz)/(c.len*c.len)
    // Adjacent chord normals fan apart on the outside of a bend. Permit a
    // tiny clipped endpoint overlap, choosing the nearest actual curb span.
    if (raw < -.16 || raw > 1.16) continue
    const t = clamp(raw)
    const dist = (ax-t*c.dx)**2+(az-t*c.dz)**2
    if (dist >= nearest) continue
    const s = c.start+t*(c.end-c.start)
    const w = sidewalkOffset(c.ri,s,c.side)
    if (w <= 0) continue
    const d = c.side*(ax*c.dz-az*c.dx)/c.len
    const { x: ramp, weight } = sidewalkRamp(c.ri,s,c.side)
    if (d < ramp || d > w+.15) continue
    const gy = ground(x,z), curbY = ground(c.a.x,c.a.z)*(1-t)+ground(c.b.x,c.b.z)*t
    const deck = curbY + sidewalkDeck(c.ri)
    const f = clamp((d-ramp)/(.19-ramp))
    result = (gy+roadLayer(c.ri))*(1-f*weight)+deck*f*weight-gy
    nearest = dist
  }
  return result
}
