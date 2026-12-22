import { facilityAt, hideouts, yardAt } from '../curbs'
import { dimensions, wheelSites } from '../catalog'
import type { Car } from '../physics'
import { bridges, tunnelStart, tunnelEnd } from '../shelter'
import { angle, crossing, offset, roads, type Pose } from '../roads'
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
export type Rubble = 'drums' | 'crate' | 'barrier'
export interface Breakable {
  point: Pose
  kind: Rubble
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
export function streetItems() {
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
  return out
}
// Collision box in the car frame, with the prop projected onto its axes.
export function hits(c: Car, p: Pose, w: number, d: number) {
  if (Math.abs(p.x - c.x) > 5 || Math.abs(p.z - c.z) > 5) return false
  const [sx, sz] = dimensions[c.spec.shape],
    co = Math.abs(Math.cos(p.yaw - c.yaw)),
    si = Math.abs(Math.sin(p.yaw - c.yaw))
  return (
    Math.abs(sideOf(c, p)) < sx * 0.94 + co * w + si * d &&
    Math.abs(ahead(c, p)) < sz * 2.16 + co * d + si * w
  )
}
export function puncture(c: Car, strip: NonNullable<Block['spikes']>) {
  const [sx, sz] = dimensions[c.spec.shape]
  const before = c.flats
  for (let i = 0; i < 4; i++) {
    const [x, z] = wheelSites[i],
      p = offset(c, x * sx, z * sz)
    // The swept 1.2 m band covers a full step even in a tuned supercar.
    if (Math.abs(ahead(strip.point, p)) < 0.61 && Math.abs(sideOf(strip.point, p)) < strip.width / 2 + 0.075)
      c.flats |= 1 << i
  }
  return before !== c.flats
}
