// Temporary street-race closures. Work from junction arms and actual driven
// centre-lines, not from the next checkpoint (which may be on another street).
import { exits, lanePose, type Lane } from './roadGraph'
import { measureGate, timingStations } from './raceGates'
import { sidewalkOffset } from './sidewalks'
import { edge, facilityAt, yardAt } from './curbs'
import { clamp, ground, junctions, mod, offset, ring, roads, type Pose } from './roads'
import type { Event } from './race'
export interface RouteClosure extends Pose {
  readonly node: number
  readonly ri: number
  readonly dir: number
  readonly s: number
  readonly left: number
  readonly right: number
  readonly turn: -1 | 0 | 1
}
export const closureDepth = 0.46,
  closureHeight = 1.56
const cell = 24
// Clip at this event's start/finish. A lap visits a tile only once even when
// the event has several laps. Neighbour queries never scan the entire city.
function occupied(e: Event, includeFork: boolean) {
  const grid = new Map<number, Pose[]>()
  const key = (x: number, z: number) => x * 8192 + z
  const routes = [e.route ?? ring]
  if (includeFork && e.fork) routes.push(e.fork.bypass)
  for (const r of routes) {
    const from = r.loop ? e.start - 18 : Math.max(0, e.start - 18)
    const length = Math.min(e.length + 40, r.loop ? r.length : r.length - from)
    const n = Math.ceil(length / 2.5)
    for (let i = 0; i <= n; i++) {
      const p = r.at(from + (length * i) / n),
        k = key(Math.floor(p.x / cell), Math.floor(p.z / cell))
      const b = grid.get(k)
      if (b) b.push(p)
      else grid.set(k, [p])
    }
  }
  return (p: Pose, range: number, aligned = false) => {
    const x = Math.floor(p.x / cell),
      z = Math.floor(p.z / cell)
    let best: Pose | undefined,
      dist = range * range
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++)
        for (const q of grid.get(key(i, j)) ?? []) {
          const d = (p.x - q.x) ** 2 + (p.z - q.z) ** 2
          if (d < dist && (!aligned || Math.abs(Math.cos(q.yaw - p.yaw)) > 0.82)) {
            dist = d
            best = q
          }
        }
    return best
  }
}
const plans = new WeakMap<Event, Map<boolean, readonly RouteClosure[]>>()
const at = (arm: Lane, t: number) => lanePose({ ...arm, s: arm.s + arm.dir * t })
export function raceClosures(e: Event, includeFork = true): readonly RouteClosure[] {
  let cached = plans.get(e)
  if (!cached) plans.set(e, (cached = new Map()))
  const old = cached.get(includeFork)
  if (old) return old
  const near = occupied(e, includeFork),
    out: RouteClosure[] = []
  // A diagonal timing plane or service bay can reach farther than the
  // nominal lane envelope. Keep barriers and their supports clear of both
  // posts and every point in the opening, not just the routed centre line.
  const stations = timingStations(e.length, e.laps)
  const paths = [e.route ?? ring]
  if (includeFork && e.fork) paths.push(e.fork.bypass)
  const gates = paths.flatMap((route) =>
    stations.map((s) => {
      const g = measureGate(route, e.start, s)
      return { ...g, sin: Math.sin(g.yaw), cos: Math.cos(g.yaw) }
    }),
  )
  const nearTiming = (p: Pose) =>
    gates.some((g) => {
      const x = p.x - g.x,
        z = p.z - g.z
      if (Math.abs(x) + Math.abs(z) > 60) return false
      const along = x * g.sin + z * g.cos,
        side = x * g.cos - z * g.sin
      return along * along + Math.max(0, g.left - side, side - g.right) ** 2 < 4.6 ** 2
    })
  // Common intersections can be approached twice on a circuit or by different
  // valid branches: keep the union of ALL legal arms, not just the current turn.
  for (const [node, centre] of junctions.entries()) {
    if (!near(centre, 14)) continue
    const arms = exits(node)
    const used = arms.map((arm) => [17, 28, 39].some((t) => !!near(at(arm, t), 4.2, true)))
    if (used.filter(Boolean).length < 2) continue // start/finish, not a through junction
    // Signs describe the permitted *outgoing* street, not the direction
    // the driver arrived from. Conflicting exits get crosshatching instead.
    const headings = arms.flatMap((arm, i) => {
      if (!used[i]) return []
      const probe = at(arm, 28),
        q = near(probe, 4.2, true)
      return q && Math.cos(q.yaw - probe.yaw) > 0.82 ? [probe.yaw] : []
    })
    for (let j = 0; j < arms.length; j++) {
      if (used[j]) continue
      const arm = arms[j],
        road = roads[arm.ri]
      // Step just beyond the open curb; shallow Y junctions need longer than
      // square T-junctions. Leave a usable lane, shoulders, and the recovery
      // approach to every legal gate on both the main and optional route.
      for (let t = 14; t <= 90; t += 2) {
        const raw = arm.s + t * arm.dir
        if (!road.loop && (raw < 1 || raw > road.length - 1)) break
        const s = road.loop ? mod(raw, road.length) : raw,
          p = at(arm, t)
        if ([-1, 1].some((side) => facilityAt(arm.ri, s, side, 27) || yardAt(arm.ri, s, side, 31))) continue
        // Wrong arms can lie close to the next junction. Do not gate an unrelated crossing.
        if (junctions.some((q, k) => k !== node && (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 14 ** 2)) break
        const rawLeft = edge(arm.ri, s, -1) - sidewalkOffset(arm.ri,s,-1) - 0.35,
          rawRight = edge(arm.ri, s, 1) + sidewalkOffset(arm.ri,s,1) + 0.35
        const left = arm.dir > 0 ? rawLeft : -rawRight,
          right = arm.dir > 0 ? rawRight : -rawLeft
        // Conservative envelope: the widest *actual* race road plus hull
        // overhang and trace sampling tolerance. Never block an outside/apex line.
        let clear = true
        const count = Math.ceil((right - left) / 1.4)
        for (let n = 0; n <= count && clear; n++) {
          const bit = offset(p, left + ((right - left) * n) / count)
          if (near(bit, 15.5) || nearTiming(bit)) clear = false
        }
        if (!clear) continue
        const signs = headings.map((yaw) => Math.sin(yaw - p.yaw)),
          side =
            signs.length && signs.every((v) => v > 0.35)
              ? 1
              : signs.length && signs.every((v) => v < -0.35)
                ? -1
                : 0
        out.push({ ...p, node, ri: arm.ri, dir: arm.dir, s, left, right, turn: side })
        break
      }
    }
  }
  cached.set(includeFork, Object.freeze(out))
  return out
}

// Weld adjacent sections on the same ground line. Decorative markings and
// the solid use the same piecewise-linear footing, including on cambered hills.
export function sectionCount(g: RouteClosure) {
  return Math.ceil((g.right - g.left) / 4)
}
export function closureVertex(g: RouteClosure, x: number, height: number, z = 0): [number, number, number] {
  const n = sectionCount(g),
    d = (g.right - g.left) / n,
    k = Math.min(n - 1, Math.floor(clamp((x - g.left) / d, 0, n)))
  const start = g.left + k * d,
    p = offset(g, x, z),
    a = offset(g, start, z),
    b = offset(g, start + d, z),
    u = (x - start) / d
  return [p.x, ground(a.x, a.z) * (1 - u) + ground(b.x, b.z) * u + height, p.z]
}
export function closureCorners(g: RouteClosure, lo = g.left, hi = g.right) {
  const f = closureDepth / 2
  return [-0.1, closureHeight].flatMap((h) =>
    [
      [lo, -f],
      [hi, -f],
      [hi, f],
      [lo, f],
    ].map(([x, z]) => closureVertex(g, x, h, z)),
  )
}
export const closureFaces = [
  [0, 4, 5, 1],
  [1, 5, 6, 2],
  [2, 6, 7, 3],
  [3, 7, 4, 0],
  [4, 7, 6, 5],
  [3, 0, 1, 2],
] as const
type Point = [number, number, number]
export function closureShell(
  g: RouteClosure,
  face: (a: Point, b: Point, c: Point, d: Point, side: number) => void,
) {
  const n = sectionCount(g),
    w = (g.right - g.left) / n
  for (let i = 0; i < n; i++) {
    const v = closureCorners(g, g.left + w * i, g.left + w * (i + 1))
    closureFaces.forEach(([a, b, c, d], j) => {
      if ((j === 1 && i < n - 1) || (j === 3 && i > 0)) return // No interior faces or snagging edges.
      face(v[a], v[b], v[c], v[d], j)
    })
  }
}
