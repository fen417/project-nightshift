import { closest, exits, lanePose, routeSegments, stops, type Address } from '../roadGraph'
import { laneCentre } from '../traffic/paths'
import { clamp, distance, mod, roads, type Pose } from '../roads'
import type { Unit } from './unit'

const roadDistance = (a: Address, b: Address) =>
  routeSegments(a, b).reduce((total, leg) => total + leg.length, 0)

export function heading(pose: Pose, speed: number) {
  const { ri, s } = closest(pose)
  const forward = Math.cos(pose.yaw - roads[ri].at(s).yaw) >= 0
  return { ri, s, dir: forward !== speed < 0 ? 1 : -1 }
}

// Approach a reported position via a junction when the same road is too
// short or curls back into view. Work only from the report, never the hidden
// player's current heading. Try the best-aligned continuation first.
export function connectingApproaches(origin: Pose, speed: number): Pose[] {
  const { ri, s, dir } = heading(origin, speed)
  const road = roads[ri]
  const approaches: Pose[] = []
  const nodes = stops[ri].map(q => {
    const delta = (q.s - s) * dir
    const along = road.loop ? mod(delta + road.length / 2, road.length) - road.length / 2 : delta
    return { node: q.node, along, cost: Math.abs(along) + (along < 0 ? 95 : 0) }
  }).filter(q => Math.abs(q.along) < 210).sort((a, b) => a.cost - b.cost)
  for (const { node, along } of nodes.slice(0, 3)) {
    const alignment = (q: Pose) => Math.cos(q.yaw - origin.yaw) * (speed < 0 ? -1 : 1)
    const choices = exits(node).filter(q => q.ri !== ri)
      .sort((a, b) => alignment(lanePose(b)) - alignment(lanePose(a)))
    for (const branch of choices) {
      const r = roads[branch.ri]
      for (const reach of [164, 190, 216, 245, 278]) {
        const length = reach - Math.abs(along)
        if (length < 23) continue
        const at = branch.s + branch.dir * length
        if (!r.loop && (at < 12 || at > r.length - 12)) continue
        const p = lanePose({ ri: branch.ri, dir: -branch.dir, s: mod(at, r.length) }, laneCentre(branch.ri))
        if (distance(origin, p) >= 153) approaches.push(p)
      }
    }
  }
  return approaches
}

// Build a bounded list once on loss of sight. Check the last direction of
// travel, the exits at nearby junctions, then the opposite approach. The
// patrols share only the report and their own progress through the sweep.
export function searchPoints(lastSeen: Pose, speed: number) {
  const origin = heading(lastSeen, speed)
  const track = roads[origin.ri]
  const points: Pose[] = []
  const add = ({ ri, s, dir }: Address & { dir: number }, metres: number) => {
    const r = roads[ri]
    const along = s + dir * metres
    const at = r.loop ? mod(along, r.length) : clamp(along, 10, r.length - 10)
    const point = lanePose({ ri, s: at, dir })
    const radius = distance(point, lastSeen)
    if (radius <= 35 || radius >= 550 || points.some((q) => distance(q, point) <= 45)) return
    // A street on the opposite bank can be close on the map but a kilometre
    // away by road. Don't spend a short sweep driving toward an unreachable exit.
    if (roadDistance(origin, { ri, s: at }) <= 550) points.push(point)
  }
  const junctions = stops[origin.ri]
    .map(({ s, node }) => {
      const delta = (s - origin.s) * origin.dir
      const along = track.loop ? mod(delta + track.length / 2, track.length) - track.length / 2 : delta
      return { node, cost: Math.abs(along) + (along < 0 ? 65 : 0) }
    })
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 3)
  const branches = junctions.flatMap(({ node }) => exits(node).filter((q) => q.ri !== origin.ri))
  const reverse = { ...origin, dir: -origin.dir }
  const lead = clamp(Math.abs(speed) * 5.2, 98, 216)
  add(origin, lead)
  for (const branch of branches) add(branch, 84)
  add(reverse, 125)
  add(origin, lead + 130)
  for (const branch of branches) add(branch, 212)
  add(reverse, 258)
  // On a long expressway the next junction can be kilometres away.
  // Cover the reachable stretches first, including a possible U-turn.
  for (const length of [375, 486]) {
    add(origin, length)
    add(reverse, length)
  }
  return points
}

export class Search {
  private readonly points: Pose[]
  private readonly addresses = new Map<Pose, Address>()
  private readonly assignments = new Map<Unit, { point: Pose; until: number }>()
  private next = 0
  constructor(lastSeen: Pose, speed: number) {
    this.points = searchPoints(lastSeen, speed)
    for (const point of this.points) this.addresses.set(point, closest(point))
  }

  target(u: Unit, now: number) {
    const current = this.assignments.get(u)
    if (current && now < current.until && distance(current.point, u.car) > 17) return current.point
    // Reassign on arrival or timeout. Never send two crews to the same
    // exit, and avoid repeatedly cycling a stuck car through a nearby goal.
    const busy = new Set<Pose>()
    for (const [crew, task] of this.assignments) {
      if (crew.duty === 'chase') busy.add(task.point)
      else this.assignments.delete(crew)
    }
    for (let i = 0; i < this.points.length; i++) {
      const point = this.points[this.next++ % this.points.length]
      if (busy.has(point) || distance(u.car, point) < 40) continue
      const travel = roadDistance(closest(u.car), this.addresses.get(point)!)
      const until = now + clamp(5 + travel / 14, 8, 35)
      this.assignments.set(u, { point, until })
      return point
    }
    return current?.point ?? this.points[0]
  }
}
