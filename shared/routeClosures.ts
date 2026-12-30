// Temporary street-race closures. Work from junction arms and actual driven
// centre-lines, not from the next checkpoint (which may be on another street).
import { exits, lanePose, type Lane } from './roadGraph'
import { crossedWall } from './cityBoundary'
import { finishStation, measureGate, timingStations } from './raceGates'
import { sidewalkOffset } from './sidewalks'
import { edge, facilityAt, yardAt } from './curbs'
import { angle, clamp, distance, ground, junctions, mix, mod, offset, ring, roads, type Pose } from './roads'
import type { Event } from './race'
export interface RouteClosure extends Pose {
  readonly node: number
  readonly ri: number
  readonly dir: number
  readonly s: number
  readonly left: number
  readonly right: number
  readonly turn: -1 | 0 | 1
  /** Adjacent closed streets can share a single arc, with one traffic stop per arm. */
  readonly arc?: { points: Pose[]; joinLeft: boolean; joinRight: boolean }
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
const smooth = (u: number) => u * u * (3 - 2 * u)

// Follow the outside of the two live arms into their actual wall, even at
// oblique junctions. The ends are buried behind the wall, not on the road.
function approach(arm: Lane, side: number, radius: number, cut: number) {
  const road = roads[arm.ri]
  const curb = (t: number) => {
    const s = arm.s + arm.dir * t,
      sign = side * arm.dir
    return Math.abs(edge(arm.ri, s, sign)) + sidewalkOffset(arm.ri, s, sign)
  }
  for (let t = cut + 16; t <= 66; t += 2) {
    const s = arm.s + arm.dir * t
    if (!road.loop && (s < 1 || s > road.length - 1)) break
    const p = at(arm, t)
    if (!crossedWall(p, offset(p, side * (curb(t) + 0.35)))) continue
    const points: Pose[] = []
    for (let j = cut; j <= t; j++) {
      const w = mix(radius, curb(j) + 0.35, smooth((j - cut) / (t - cut)))
      points.push(offset(at(arm, j), side * w))
    }
    return points
  }
}

// Resample in metres so the panels have matching widths and the same
// vertices, tangents and ground heights in the renderer and the collider.
function panels(path: Pose[], span: number) {
  const lengths = [0]
  for (let j = 1; j < path.length; j++) lengths.push(lengths[j - 1] + distance(path[j - 1], path[j]))
  const total = lengths.at(-1)!
  // Keep the existing chevrons (1.78 m wide) inside each panel.
  const n = Math.floor(total / span),
    pitch = total / n
  const points: Pose[] = []
  for (let i = 0, j = 1; i <= n; i++) {
    const d = i * pitch
    while (j < path.length - 1 && lengths[j] < d) j++
    const a = path[j - 1],
      b = path[j]
    const t = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1])
    points.push({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: 0 })
  }
  // Smooth the change in curvature between the taper and the round part,
  // retaining the exact endpoints behind the city boundary.
  let previous = points[0]
  for (let i = 1; i < n; i++) {
    const p = points[i],
      next = points[i + 1]
    points[i] = { x: (previous.x + 2 * p.x + next.x) / 4, z: (previous.z + 2 * p.z + next.z) / 4, yaw: 0 }
    previous = p
  }
  for (let i = 0; i <= n; i++) {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(i + 1, n)]
    points[i].yaw = Math.atan2(a.z - b.z, b.x - a.x)
  }
  return { points, pitch }
}

// Each run of closed arms lies between two live ones in clockwise order.
// Trim the corner before the junction and follow the racing line, which has
// already turned several metres before the mathematical road intersection.
function roundTurn(a: Lane, b: Lane, closed: RouteClosure[], width: number, blocked: (p: Pose) => boolean) {
  const sweep = angle(at(b, 0).yaw - at(a, 0).yaw - Math.PI)
  const k = Math.tan(sweep / 4)
  // Preserve the full lane on both sides of a crossing street even when
  // a hairpin brings its outer radius close to the node.
  const cut = k > 0 ? clamp(Math.floor((width - 5.8) / k), 2, 8)
    : Math.ceil(8 - width * Math.tan(sweep / 2))
  const start = approach(a, 1, width, cut),
    end = approach(b, -1, width, cut)
  if (!start || !end) return
  // Cubic approximation of a tangent fillet. The half-angle form remains
  // finite on straight-through and nearly parallel streets.
  const reach = 4 / 3 * (width * k + cut * (1 - k * k) / 2)
  const p = start[0], q = end[0]
  const c = offset(p, 0, -reach), d = offset(q, 0, -reach)
  const path = start.reverse()
  for (let j = 1; j < 24; j++) {
    const t = j / 24, u = 1 - t
    const cubic = (axis: 'x' | 'z') =>
      u ** 3 * p[axis] + 3 * t * u * u * c[axis] + 3 * t * t * u * d[axis] + t ** 3 * q[axis]
    path.push({ x: cubic('x'), z: cubic('z'), yaw: 0 })
  }
  path.push(...end)
  const { points, pitch } = panels(path, Math.abs(sweep) < 0.5 ? 2.85 : 2.25)
  if (points.some(blocked)) return
  const cuts: { gate: RouteClosure; s: number; at: number }[] = []
  for (const gate of closed) {
    const road = roads[gate.ri]
    const arm = exits(gate.node).find((u) => u.ri === gate.ri && u.dir === gate.dir)!
    // Intersect each closed road's axis with the new arc. Traffic uses the
    // exact station of that crossing instead of the old straight barrier.
    let prev = road.nearest(points[0]),
      hit = false
    for (let i = 1; i < points.length; i++) {
      const q = road.nearest(points[i])
      if ((prev.lane <= 0 && q.lane > 0) || (prev.lane >= 0 && q.lane < 0)) {
        const u = prev.lane / (prev.lane - q.lane)
        const p = points[i - 1],
          next = points[i]
        const s = road.nearest({ x: mix(p.x, next.x, u), z: mix(p.z, next.z, u), yaw: 0 }).s
        const d = (s - arm.s) * arm.dir
        const advance = road.loop ? mod(d, road.length) : d
        if (advance > 1 && advance < 60) {
          cuts.push({ gate, s, at: i - 1 + u })
          hit = true
          break
        }
      }
      prev = q
    }
    if (!hit) return
  }
  cuts.sort((p, q) => p.at - q.at)
  const split = (i: number) => Math.round((cuts[i - 1].at + cuts[i].at) / 2)
  return cuts.map(({ gate, s, at }, i) => {
    const lo = i ? split(i) : 0,
      hi = i + 1 < cuts.length ? split(i + 1) : points.length - 1
    return {
      ...gate,
      ...lanePose({ ...gate, s }),
      s,
      left: (lo - at) * pitch,
      right: (hi - at) * pitch,
      arc: { points: points.slice(lo, hi + 1), joinLeft: lo > 0, joinRight: hi < points.length - 1 },
    }
  })
}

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
  const laps = e.laps ?? 1
  const stations =
    e.kind === 'checkpoint'
      ? timingStations(e.length, laps)
      : Array.from({ length: laps }, (_, i) => (e.length * (i + 1)) / laps)
  const paths = [e.route ?? ring]
  if (includeFork && e.fork) paths.push(e.fork.bypass)
  const gates = paths.flatMap((route) =>
    stations.map((s) => {
      const g = measureGate(route, e.start, s, finishStation(s, e.length, laps))
      return { ...g, sin: Math.sin(g.yaw), cos: Math.cos(g.yaw) }
    }),
  )
  const nearTiming = (p: Pose, clearance = 4.6) =>
    gates.some((g) => {
      const x = p.x - g.x,
        z = p.z - g.z
      if (Math.abs(x) + Math.abs(z) > 60) return false
      const along = x * g.sin + z * g.cos,
        side = x * g.cos - z * g.sin
      return along * along + Math.max(0, g.left - side, side - g.right) ** 2 < clearance ** 2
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
    const first = out.length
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
        const rawLeft = edge(arm.ri, s, -1) - sidewalkOffset(arm.ri, s, -1) - 0.35,
          rawRight = edge(arm.ri, s, 1) + sidewalkOffset(arm.ri, s, 1) + 0.35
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
    if (out.length === first) continue
    const live = arms.filter((_, i) => used[i]).sort((a, b) => at(a, 0).yaw - at(b, 0).yaw)
    const closed = out.splice(first)
    for (const [i, a] of live.entries()) {
      const b = live[(i + 1) % live.length]
      const yaw = at(a, 0).yaw
      const sweep = mod(at(b, 0).yaw - yaw, 2 * Math.PI)
      const group = closed.filter(g => {
        const arm = arms.find(u => u.ri === g.ri && u.dir === g.dir)!
        return mod(at(arm, 0).yaw - yaw, 2 * Math.PI) < sweep
      })
      if (!group.length) continue
      const width = clamp(Math.min(roads[a.ri].halfWidth, roads[b.ri].halfWidth) - 1.2, 7.4, 8.7)
      let curved
      for (let w = width; w < 18; w += 1.35) {
        curved = roundTurn(a, b, group, w, p => !!near(p, 6.5) || nearTiming(p, 1.4))
        if (curved) break
      }
      out.push(...(curved ?? group))
    }
  }
  cached.set(includeFork, Object.freeze(out))
  return out
}

// Weld adjacent sections on the same ground line. Decorative markings and
// the solid use the same piecewise-linear footing, including on cambered hills.
export function sectionCount(g: RouteClosure) {
  return g.arc ? g.arc.points.length - 1 : Math.ceil((g.right - g.left) / 4)
}
export function closureVertex(g: RouteClosure, x: number, height: number, z = 0): [number, number, number] {
  const n = sectionCount(g),
    d = (g.right - g.left) / n,
    k = Math.min(n - 1, Math.floor(clamp((x - g.left) / d, 0, n)))
  const start = g.left + k * d,
    a = g.arc ? offset(g.arc.points[k], 0, z) : offset(g, start, z),
    b = g.arc ? offset(g.arc.points[k + 1], 0, z) : offset(g, start + d, z),
    u = (x - start) / d
  return [mix(a.x, b.x, u), mix(ground(a.x, a.z), ground(b.x, b.z), u) + height, mix(a.z, b.z, u)]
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
      if (j === 1 && (i < n - 1 || g.arc?.joinRight)) return
      if (j === 3 && (i > 0 || g.arc?.joinLeft)) return
      face(v[a], v[b], v[c], v[d], j)
    })
  }
}
