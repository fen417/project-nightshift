// A checkpoint is the contiguous cut through its own drivable ribbon, not a
// radius around the racing line or the union of all asphalt at a crossroads.
import { edge } from './curbs'
import { onGardenParking } from './gardenParking'
import { sidewalkOffset } from './sidewalks'
import { angle, clamp, mod, offset, Road, roads, type Pose } from './roads'
import { closest } from './roadGraph'

export interface CourseGate extends Pose {
  at: number
  ri: number
  /** Signed opening limits relative to the original course axis; often asymmetric. */
  left: number
  right: number
  halfWidth: number
}
const sources = new WeakMap<Road, { ids: number[]; resolution: number }>()
export function bindCourse(road: Road, ids: number[], resolution: number) {
  sources.set(road, { ids, resolution })
  return road
}
function sourceArms(route: Road, station: number) {
  const source = sources.get(route)
  if (!source) return undefined
  // Bypass timing distances can be remapped after construction. Look up the
  // canonical sample, never an original/unscaled control-knot distance.
  const s = route.loop ? mod(station, route.length) : clamp(station, 0, route.length)
  let lo = 0,
    hi = route.samples.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (route.samples[m].s <= s) lo = m
    else hi = m
  }
  const k = Math.floor(lo / source.resolution),
    ids = source.ids
  const get = (j: number) => ids[route.loop ? mod(j, ids.length) : clamp(j, 0, ids.length - 1)]
  return [...new Set([get(k), get(k - 1), get(k + 1)])]
}
function carrier(route: Road, station: number, p: Pose) {
  const direct = roads.indexOf(route)
  if (direct >= 0)
    return { ri: direct, s: route.loop ? mod(station, route.length) : clamp(station, 0, route.length) }
  const arms = sourceArms(route, station)
  if (!arms) return undefined // standalone training/simulation ribbon
  let best = Infinity,
    found = { ri: arms[0], s: 0 }
  for (const ri of arms) {
    const road = roads[ri],
      q = road.nearest(p)
    const cost = q.d + 1.5 * (1 - Math.abs(Math.cos(angle(road.at(q.s).yaw - p.yaw))))
    if (cost < best) {
      best = cost
      found = { ri, s: q.s }
    }
  }
  return found
}
function physicalRow(ri: number, road: Road, s: number, finish: boolean) {
  const walk = (side: number) => finish ? side * sidewalkOffset(ri, s, side) : 0
  return [road.at(s, edge(ri, s, -1) + walk(-1)), road.at(s, edge(ri, s, 1) + walk(1))] as const
}
function ribbonCut(p: Pose, ri: number, at: number, finish: boolean) {
  const road = roads[ri],
    n = Math.ceil(road.length / (ri >= 22 && ri <= 30 ? 4 : 2)),
    pitch = road.length / n
  const sn = Math.sin(p.yaw),
    cs = Math.cos(p.yaw)
  const section = (q: Pose): [number, number] => [
    (q.x - p.x) * cs - (q.z - p.z) * sn,
    (q.x - p.x) * sn + (q.z - p.z) * cs,
  ]
  const rows = (k: number) => physicalRow(ri, road, k * pitch, finish).map(section)
  // Intersect the cross-section with the road ribbon (outer walkway on a
  // finish line). Never merge the whole crossroads into the timing line.
  const first = Math.floor(at / pitch) - Math.ceil(42 / pitch),
    last = Math.ceil(at / pitch) + Math.ceil(42 / pitch)
  const intervals: [number, number][] = []
  const begin = road.loop ? first : Math.max(0, first),
    end = road.loop ? last : Math.min(n, last)
  let a = rows(begin)
  for (let k = begin; k < end; k++) {
    const b = rows(k + 1)
    if (
      Math.min(a[0][1], a[1][1], b[0][1], b[1][1]) <= 1e-7 &&
      Math.max(a[0][1], a[1][1], b[0][1], b[1][1]) >= -1e-7
    ) {
      const vertices = [a[0], a[1], b[1], b[0]],
        crossings: number[] = []
      for (let j = 0; j < 4; j++) {
        const u = vertices[j],
          v = vertices[(j + 1) % 4]
        if (Math.abs(u[1]) < 1e-7) crossings.push(u[0])
        if (u[1] < 0 !== v[1] < 0) crossings.push(u[0] + (v[0] - u[0]) * (u[1] / (u[1] - v[1])))
      }
      if (crossings.length >= 2) intervals.push([Math.min(...crossings), Math.max(...crossings)])
    }
    a = b
  }
  intervals.sort((a, b) => a[0] - b[0])
  let lo = Infinity,
    hi = -Infinity
  for (const [l, r] of intervals) {
    if (l > hi + 1e-5) {
      if (lo <= 1e-6 && hi >= -1e-6) break
      lo = l
      hi = r
    } else hi = Math.max(hi, r)
  }
  if (lo <= 1e-6 && hi >= -1e-6 && hi - lo >= 1) return [lo, hi] as const
  // Endpoint of an open ribbon: use the exact terminal cross section rather
  // than extending a road through an intersection.
  const pts = physicalRow(ri, road, at, finish).map((q) => section(q)[0])
  return [Math.min(...pts), Math.max(...pts)] as const
}
const sections = new WeakMap<Road, Map<number, Omit<CourseGate, 'at'>>>()
// The start/finish gantry spans the same physical street on every lap.
// Store it separately: an intermediate checkpoint in another event can
// legitimately share the very same road station and have a narrower opening.
const finishes = new WeakMap<Road, Map<number, Omit<CourseGate, 'at'>>>()
export function finishStation(at: number, length: number, laps = 1) {
  const lap = length / laps
  return at > 0 && Math.abs(at - Math.round(at / lap) * lap) < 1e-6
}
export function measureGate(route: Road, start: number, at: number, finish = false): CourseGate {
  const station = start + at, store = finish ? finishes : sections
  let cache = store.get(route)
  if (!cache) store.set(route, (cache = new Map()))
  let gate = cache.get(station)
  if (!gate) {
    const p = route.at(station),
      owner = carrier(route, station, p)
    // Standalone custom routes specify their own half-width. Shipped courses
    // and alternate branches all carry authored world road identities.
    const ri = owner?.ri ?? closest(p).ri
    const [left, right] = owner ? ribbonCut(p, ri, owner.s, finish) : [-route.halfWidth, route.halfWidth]
    gate = { ...p, ri, left, right, halfWidth: (right - left) / 2 }
    cache.set(station, gate)
  }
  return { ...gate, at }
}
export function onCoursePavement(route: Road, s: number, p: Pose, distance: number) {
  if (distance < 5) return true
  const center = route.at(s),
    owner = carrier(route, s, center)
  if (!owner) return distance <= route.halfWidth + 0.04
  // A driver can ride the verge for longer than the projection window. Use
  // the same outer rim as cityBoundary for continuous progress. A real
  // timing line still requires a swept crossing inside its rendered opening.
  const within = (ri: number) => {
    const q = roads[ri].nearest(p)
    const side = q.lane < 0 ? -1 : 1
    const rim = Math.abs(edge(ri, q.s, side)) + sidewalkOffset(ri, q.s, side)
    if (q.d <= rim + 0.08) return true
    // The access lane alongside the Garden parking bays shares this road.
    return ri === 5 && q.d <= rim + 3.5 && onGardenParking(p.x, p.z)
  }
  if (within(owner.ri)) return true
  // A rounded course can switch source roads midway through a junction.
  // Only accept the adjoining arm used by this course, never a side street.
  return sourceArms(route, s)?.some(ri => ri !== owner.ri && within(ri)) ?? false
}
export const gateInside = (g: CourseGate, side: number) => side >= g.left - 1e-5 && side <= g.right + 1e-5
export const gateMid = (g: CourseGate) => offset(g, (g.left + g.right) * 0.5)

export function timingStations(length: number, laps = 1) {
  const n = laps * Math.ceil(length / (82 * laps))
  return Array.from({ length: n }, (_, i) => (length * (i + 1)) / n)
}
