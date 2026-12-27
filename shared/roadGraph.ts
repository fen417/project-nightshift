import { roadCouldBeCloser } from './roadBounds'
import { angle, clamp, connections, distance, mod, type Pose, Road, roads } from './roads'

export interface Address {
  ri: number
  s: number
}
export interface Lane extends Address {
  dir: number
  node: number
  primary: boolean
}
interface Segment {
  ri: number
  start: number
  end: number
  a: number
  b: number
  length: number
}
export const stops = roads.map((_, ri) =>
  connections
    .flat()
    .filter((p) => p.ri === ri)
    .sort((a, b) => a.s - b.s),
)
export function closest(p: Pose, prefer = -1) {
  let ri = 0,
    best = Infinity
  let loc = roads[0].nearest(p)
  for (let i = 0; i < roads.length; i++) {
    // Original scoring/order is preserved, including the 2.5 m preference for the current road.
    if (i && !roadCouldBeCloser(i,p,best + (i===prefer ? 2.5 : 0))) continue
    const r = roads[i],
      q = i === 0 ? loc : r.nearest(p)
    const cost = q.d - (i === prefer ? 2.5 : 0) + (0.8 - 0.8 * Math.abs(Math.cos(r.at(q.s).yaw - p.yaw)))
    if (cost < best) {
      loc = q
      best = cost
      ri = i
    }
  }
  return { ri, ...loc }
}
export function upcoming({ ri, s, dir }: Address & { dir: number }) {
  const r = roads[ri]
  let ahead = Infinity,
    stop = undefined as (typeof stops)[number][number] | undefined
  for (const v of stops[ri]) {
    const diff = (v.s - s) * dir
    const next = r.loop ? mod(diff, r.length) : diff
    if (next >= -1e-6 && next < ahead) {
      ahead = Math.max(0, next)
      stop = v
    }
  }
  return stop ? { ...stop, ahead } : null
}
export function exits(node: number) {
  const options: Lane[] = []
  for (const { ri, s, road, primary } of connections[node]) {
    for (const dir of [-1, 1]) {
      if (!road.loop && (dir === -1 ? s < 0.1 : s > road.length - 0.1)) continue
      options.push({ ri, s, dir, primary, node })
    }
  }
  return options
}
// Two-arm outer bends have no competing movement and no artificial red light.
export const signalized = connections.map((_, i) => exits(i).length > 2)
// One directed approach per actual zebra. The asphalt shader, tactile
// paving, lamps and breakaway signs must agree even at a road terminus.
export const zebraCentre = 14.37
export const zebraHalf = 1.65
export const signalApproaches = connections.flatMap((arms, node) =>
  !signalized[node]
    ? []
    : arms.flatMap((arm) =>
        [-1, 1].flatMap((dir) =>
          !arm.road.loop && (dir > 0 ? arm.s < 1 : arm.s > arm.road.length - 1) ? [] : [{ ...arm, dir }],
        ),
      ),
)
export function lanePose(p: Address & { dir: number }, lane = 0) {
  const q = roads[p.ri].at(p.s, lane * p.dir)
  if (p.dir < 0) q.yaw = angle(q.yaw + Math.PI)
  return q
}
export function routeSegments(origin: Address, dest: Address) {
  const a = connections.length,
    b = a + 1
  const graph: Segment[][] = Array.from({ length: b + 1 }, () => [])
  function link(id: number, start: number, end: number, x: number, y: number) {
    const length = Math.abs(end - start)
    graph[x].push({ ri: id, start, end, a: x, b: y, length })
    graph[y].push({ ri: id, start: end, end: start, a: y, b: x, length })
  }
  for (const [id, r] of roads.entries()) {
    const all = stops[id].map(({ s, node }) => ({ s, node }))
    if (origin.ri === id) all.push({ s: origin.s, node: a })
    if (dest.ri === id) all.push({ s: dest.s, node: b })
    all.sort((x, y) => x.s - y.s)
    for (let j = 1; j < all.length; j++) link(id, all[j - 1].s, all[j].s, all[j - 1].node, all[j].node)
    if (r.loop) link(id, all.at(-1)!.s, r.length + all[0].s, all.at(-1)!.node, all[0].node)
  }
  const cost = graph.map(() => Infinity),
    prev: (Segment | undefined)[] = graph.map(() => undefined),
    seen = new Set<number>()
  cost[a] = 0
  while (seen.size < graph.length) {
    let n = -1
    for (let i = 0; i < graph.length; i++) if (!seen.has(i) && cost[i] < (n < 0 ? Infinity : cost[n])) n = i
    if (n === b || n < 0) break
    seen.add(n)
    for (const edge of graph[n]) {
      if (cost[n] + edge.length < cost[edge.b]) {
        cost[edge.b] = cost[n] + edge.length
        prev[edge.b] = edge
      }
    }
  }
  const route: Segment[] = []
  for (let i = b; i !== a;) {
    const edge = prev[i]
    if (!edge) throw new Error('No road to destination')
    if (edge.length > 0.002) route.unshift(edge)
    i = edge.a
  }
  return route
}
export function directions(origin: Address, dest: Address) {
  const route = routeSegments(origin, dest)
  const points: [number, number][] = []
  const turns: { p: Pose; dir: number; street: number }[] = []
  const put = (q: Pick<Pose, 'x' | 'z'>) => {
    const previous = points.at(-1)
    if (!previous || Math.hypot(previous[0] - q.x, previous[1] - q.z) > 0.08) points.push([q.x, q.z])
  }
  const first = roads[origin.ri].at(origin.s)
  put(first)
  // Round the guidance through a turn. A point at the intersection
  // centre makes the path double back on tight right-hand turns.
  const trim = (leg: Segment) => Math.min(18.5, leg.length * 0.4)
  let previous: Pose | undefined
  for (const [i, leg] of route.entries()) {
    const dir = Math.sign(leg.end - leg.start)
    const at = (n: number) => lanePose({ ri: leg.ri, s: leg.start + dir * n, dir })
    const corner = i > 0 && leg.ri !== route[i - 1].ri
    const next = i + 1 < route.length && route[i + 1].ri !== leg.ri
    if (corner && previous) {
      const delta = angle(at(0).yaw - previous.yaw)
      if (Math.abs(delta) > 0.43) turns.push({ p: at(0), dir: Math.sign(delta), street: leg.ri })
      const [x, z] = points.at(-1)!
      const exit = at(trim(leg))
      for (let j = 1; j < 4; j++) {
        const t = j / 4,
          u = 1 - t
        put({
          x: u * u * x + 2 * u * t * previous.x + t * t * exit.x,
          z: u * u * z + 2 * u * t * previous.z + t * t * exit.z,
        })
      }
    }
    const start = corner ? trim(leg) : 0
    const end = leg.length - (next ? trim(leg) : 0)
    const steps = Math.ceil((end - start) / 12)
    for (let j = 0; j <= steps; j++) put(at(start + ((end - start) * j) / Math.max(1, steps)))
    previous = at(leg.length)
  }
  if (points.length < 2) {
    const segment = roads[origin.ri]
    put(segment.at(origin.s + (origin.s > 1 ? -0.25 : 0.25)))
  }
  const path = new Road(points, false, 6)
  return { path, turns: turns.map((t) => ({ ...t, s: path.nearest(t.p).s })), route }
}

export function openEdge(p: Pose, own: Road) {
  // T-junctions must keep the guard on the uninterrupted side of the through road.
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i]
    // A cut can only touch ribbons inside their original half width. Reject
    // using the bounds of every sampled point before projecting to its spline.
    if (r === own || !roadCouldBeCloser(i, p, r.halfWidth + 0.55)) continue
    const loc = r.nearest(p)
    if (loc.d > r.halfWidth + 0.55) continue
    if (!r.loop && (loc.s < 0.001 || loc.s > r.length - 0.001)) {
      const anchor = r.at(loc.s)
      const along = (p.x - anchor.x) * Math.sin(anchor.yaw) + (p.z - anchor.z) * Math.cos(anchor.yaw)
      if ((loc.s < 0.001 ? -along : along) > 1) continue
    }
    return true
  }
  return false
}
export interface Guidance extends ReturnType<typeof directions> {
  progress: number
  remaining: number
}
export class GPS {
  guide?: Guidance
  address?: Address
  private last = -Infinity
  private road = -1
  target(at?: Address) {
    this.address = at
    this.guide = undefined
    this.last = -Infinity
    this.road = -1
  }
  update(p: Pose, now: number) {
    if (!this.address) return
    const target = roads[this.address.ri].at(this.address.s)
    const route = this.guide
    if (route) {
      const loc = route.path.nearest(p)
      route.progress = clamp(loc.s, 0, route.path.length)
      route.remaining = route.path.length - route.progress
      if (distance(p, target) < 12 || now - this.last < 0.6) return
      if (loc.d < 12 && !(loc.s < 3 && loc.d > 7)) return
    }
    const origin = closest(p, this.road)
    this.road = origin.ri
    const planned = directions(origin, this.address)
    this.guide = { ...planned, progress: 0, remaining: planned.path.length }
    this.last = now
  }
}
