import { facilityAt, hideouts, yardAt } from '../curbs'
import { planRoadside, type StreetSite } from '../roadside'
import { dimensions, wheelSites } from '../catalog'
import type { Car } from '../physics'
import { boxContact } from './contact'
import { bridges, tunnelStart, tunnelEnd } from '../shelter'
import { angle, clamp, crossing, ground, offset, roads, type Pose } from '../roads'
import type { Address } from '../roadGraph'

export type StructureKind = 'truss' | 'freight' | 'sign'
export const structureNames = { truss: 'Строительные леса', freight: 'Грузовая рама', sign: 'Рекламный щит' }
const plans: [number, number, StructureKind][] = [
  [0, 288, 'sign'],
  [0, 912, 'truss'],
  [0, 1536, 'freight'],
  [1, 144, 'truss'],
  [3, 183, 'sign'],
  [3, 1080, 'truss'],
  [4, 240, 'freight'],
  [4, 672, 'sign'],
  [5, 528, 'truss'],
  [10, 144, 'sign'],
  [10, 576, 'truss'],
  [10, 1176, 'sign'],
  [10, 1584, 'truss'],
  [11, 240, 'freight'],
  [12, 240, 'freight'],
  [14, 736, 'sign'],
  [14, 2560, 'truss'],
  [15, 1032, 'truss'],
  [15, 3152, 'sign'],
  [16, 768, 'truss'],
  [16, 4500, 'freight'],
  [17, 616, 'freight'],
  [17, 2344, 'sign'],
  [18, 576, 'sign'],
  [19, 310, 'truss'],
  [20, 560, 'freight'],
  [21, 408, 'freight'],
]
export const structures = plans.map(([ri, s, kind], id) => {
  const road = roads[ri],
    point = road.at(s),
    span = road.halfWidth - 1.53
  return { id, ri, s, kind, point, span, feet: [offset(point, -span), offset(point, span)] }
})
export type Structure = (typeof structures)[number]
export type Rubble = 'drums' | 'crate' | 'barrier' | 'sign' | 'bollard' | 'cone' | 'tyres' | 'board' | 'bin'
export interface Breakable {
  point: Pose
  kind: Rubble
  site?: StreetSite
  // Temporarily hidden by a course gate during the race phase of a hot run.
  closed?: boolean
  vx?: number
  vz?: number
  broken: number
  dir: number
}
export interface Collapse {
  site: Structure
  at: number
  side: number
  dir: number
}
export interface Block extends Address {
  point: Pose
  dir: number
  gap: number
  width: number
  traps: Breakable[]
  at: number
  spikes?: { point: Pose; width: number }
}

export const sideOf = (p: Pose, q: Pose) => (q.x - p.x) * Math.cos(p.yaw) - (q.z - p.z) * Math.sin(p.yaw)
export const ahead = (p: Pose, q: Pose) => (q.x - p.x) * Math.sin(p.yaw) + (q.z - p.z) * Math.cos(p.yaw)
export function inYard(car: Car) {
  return hideouts.find(
    (y) =>
      Math.abs(y.point.x - car.x) < 15 &&
      Math.abs(y.point.z - car.z) < 15 &&
      Math.abs(sideOf(y.point, car)) < 3.55 &&
      Math.abs(ahead(y.point, car)) < 9,
  )
}
export function reserved(ri: number, s: number, margin = 22) {
  return (
    (ri === 0 &&
      ((s > tunnelStart - margin && s < tunnelEnd + margin) ||
        bridges.some((d) => Math.abs(d - s) < margin))) ||
    [1, -1].some((side) => yardAt(ri, s, side, margin + 8) || facilityAt(ri, s, side, margin + 4)) ||
    structures.some((q) => q.ri === ri && Math.abs(q.s - s) < margin)
  )
}
let template: readonly Breakable[] | undefined
export function streetPlan() {
  return (template ??= buildStreet())
}
export function streetItems() {
  return streetPlan().map((o) => ({ ...o, point: { ...o.point } }))
}
function buildStreet() {
  const out: Breakable[] = []
  for (const [ri, r] of roads.entries()) {
    for (let s = 39 + (ri % 3) * 17; s < r.length - 32; s += 79) {
      const p = r.at(s)
      if (reserved(ri, s, 17) || crossing(p, 12) || Math.abs(angle(r.at(s + 4).yaw - r.at(s - 4).yaw)) > 0.29)
        continue
      const side = (ri + s) % 2 === 0 ? 1 : -1
      const kind: Rubble =
        ri === 4 || ri === 12 || ri === 11
          ? 'crate'
          : (['drums', 'crate', 'barrier', 'drums'] as const)[out.length % 4]
      out.push({ point: r.at(s, side * (r.halfWidth - 0.96)), kind, broken: -1, dir: 1 })
    }
  }
  planRoadside(out, structures)
  return out
}

export function hits(c: Car, p: Pose, w: number, d: number) {
  return !!boxContact(c, p, w, d)
}

export function puncture(c: Car, strip: NonNullable<Block['spikes']>) {
  const [sx, sz] = dimensions[c.spec.shape]
  const before = c.flats,
    v = c.body.linvel(),
    yaw = c.body.angvel().y
  const co = Math.cos(strip.point.yaw),
    si = Math.sin(strip.point.yaw)
  for (let i = 0; i < 4; i++) {
    if (c.flats & (1 << i)) continue
    const [x, z] = wheelSites[i],
      p = offset(c, x * sx, z * sz)
    const vx = v.x + (p.z - c.z) * yaw,
      vz = v.z - (p.x - c.x) * yaw
    // Clip the wheel centre's last 10 ms of travel to the footprint of the
    // strip plus half the tread. Both axes must intersect at the SAME time.
    let lo = 0,
      hi = 0.01
    const clip = (end: number, speed: number, extent: number) => {
      if (Math.abs(speed) < 1e-6) return Math.abs(end) <= extent
      const a = (end - extent) / speed,
        b = (end + extent) / speed
      lo = Math.max(lo, Math.min(a, b))
      hi = Math.min(hi, Math.max(a, b))
      return lo <= hi
    }
    if (
      !clip(ahead(strip.point, p), vx * si + vz * co, 0.215) ||
      !clip(sideOf(strip.point, p), vx * co - vz * si, strip.width / 2 + 0.075)
    )
      continue
    const t = (lo + hi) * 0.5
    const separation = c.y + c.wheels[i] - v.y * t - ground(p.x - vx * t, p.z - vz * t)
    if (separation <= 0.29 && separation >= -0.18) c.flats |= 1 << i
  }
  return before !== c.flats
}

// Single animation clock for the mesh and the local collision envelope.
export function beamPose(q: Structure, age: number, side: number, dir: number) {
  const t = clamp(age / 0.79),
    k = t * t,
    shock = Math.max(0, age - 0.79)
  const settle = clamp((age - 5.61) / 0.89)
  const bounce = Math.abs(Math.sin(shock * 11)) * Math.exp(-shock * 4)
  return {
    x: -side * 0.47 * k,
    y: 5.9 - (5.9 - (q.kind === 'freight' ? 0.76 : 0.66)) * k + bounce * 0.91 - settle * 4.65,
    z: -dir * (1.49 * t + 1.73 * k),
    pitch: -dir * (0.18 * k + 0.24 * bounce),
    yaw: side * 0.1 * k,
    roll: side * (-0.124 * Math.sin(t * Math.PI) + 0.041 * bounce),
    settle,
  }
}

export function beamContact(c: Car, fall: Collapse, age: number) {
  const q = fall.site
  if (Math.abs(c.x - q.point.x) > q.span + 9 || Math.abs(c.z - q.point.z) > q.span + 9) return
  const b = beamPose(q, age, fall.side, fall.dir)
  const p = offset(q.point, b.x, b.z)
  p.yaw += b.yaw
  const side = clamp(sideOf(p, c), -q.span, q.span)
  const floor = ground(q.point.x, q.point.z) + b.y + side * Math.sin(b.roll) - 0.62
  const depth = q.kind === 'freight' ? 1.22 : q.kind === 'truss' ? 0.88 : 0.7
  return boxContact(
    c,
    p,
    q.span + 0.32,
    depth,
    q.kind === 'freight' ? 3.88 : q.kind === 'sign' ? 3.15 : 2.55,
    floor,
    0.01,
  )
}
