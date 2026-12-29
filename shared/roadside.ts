import { cityBoundary, crossedWall } from './cityBoundary'
import { chevron } from './chevron'
import { lampAt, type StreetLamp } from './streetLamps'
import { pier } from './miragePier'
import { forecourts } from './forecourts'
import { parkingBays } from './gardenParking'
import { edge, facilities, facilityAt, yardAt } from './curbs'
import type { Breakable, Rubble, Structure } from './police/sites'
import { roadCouldBeCloser } from './roadBounds'
import { exits, lanePose, signalApproaches, stops, zebraCentre, zebraHalf } from './roadGraph'
import { angle, areaOf, crossing, ground, mod, northRoadStart, offset, roadRoles, roads, type Pose } from './roads'
import { alleyClearance } from './serviceAlleys'
import { tunnelEnd, tunnelStart } from './shelter'
import { sidewalkPosts } from './sidewalkPosts'
import { atLayBy, furnitureLine, pavementService, pockets, sidewalkLift, sidewalkOffset } from './sidewalks'

export type SignFace =
  | 'chevron'
  | 'crossing'
  | 'limit'
  | 'left'
  | 'right'
  | 'windingLeft'
  | 'windingRight'
  | 'fuel'
  | 'lights'
  | 'tunnel'
  | 'parking'
  | 'repair'
  | 'direction'
export interface StreetSite {
  ri: number
  s: number
  side: number
  // The incoming driver's heading, or the direction of the pavement.
  dir: number
  base: number
  face?: SignFace
  target?: number
  overhead?: boolean
  signal?: { node: number; primary: boolean; head: Pose; height: number; crossing?: boolean }
  lamp?: StreetLamp
  turn?: { node: number; exit: number; arrow: number }
}
type Occupant = { x: number; z: number; radius: number; sign: boolean }
const bucket = (x: number, z: number) => Math.floor(x / 8) * 65536 + Math.floor(z / 8)
const station = (ri: number, s: number) => (roads[ri].loop ? mod(s, roads[ri].length) : s)
const separation = (ri: number, a: number, b: number) => {
  const d = Math.abs(a - b)
  return roads[ri].loop ? Math.min(d, roads[ri].length - d) : d
}

function barePavement(p: Pose, ri: number, radius: number) {
  if (alleyClearance(p) < radius + 0.55) return false
  // Check the asymmetric width of the adjoining street too. At skewed
  // junctions the nominal position can be in the middle of the other lane.
  for (let j = 0; j < roads.length; j++) {
    const r = roads[j]
    if (j === ri || !roadCouldBeCloser(j, p, r.halfWidth + 8.5 + radius + 0.45)) continue
    const q = r.nearest(p)
    if (q.d < Math.abs(edge(j, q.s, Math.sign(q.lane) || 1)) + radius + 0.45) return false
  }
  return true
}

// Immutable city plan. Only the small local neighbourhood is queried when
// placing an item. The mutable pose and fracture state belong to a session.
export function planRoadside(out: Breakable[], structures: readonly Structure[]) {
  cityBoundary()
  const cells = new Map<number, Occupant[]>()
  const plates = roads.map(() => [] as StreetSite[])
  function reserve(x: number, z: number, radius: number, sign = false) {
    const key = bucket(x, z)
    const list = cells.get(key) ?? []
    list.push({ x, z, radius, sign })
    cells.set(key, list)
  }
  for (const [x, , z, w, , d] of sidewalkPosts) reserve(x / 1000, z / 1000, Math.hypot(w, d) / 2000)
  for (const o of out) reserve(o.point.x, o.point.z, o.kind === 'barrier' ? 1.1 : 0.76)
  for (const q of structures) for (const p of q.feet) reserve(p.x, p.z, 1.8)
  function clear(p: Pose, radius: number, sign: boolean) {
    const key = bucket(p.x, p.z)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const list = cells.get(key + i * 65536 + j)
        if (!list) continue
        for (const b of list) {
          const d = b.sign && sign ? 3.3 : b.radius + radius + 0.39
          if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 < d * d) return false
        }
      }
    return true
  }

  function place(
    ri: number,
    raw: number,
    side: number,
    inset: number,
    kind: Rubble,
    face?: SignFace,
    target?: number,
    dir = side,
    turn?: StreetSite['turn'],
    lamp?: StreetLamp,
  ) {
    const r = roads[ri],
      s = station(ri, raw)
    if (s < 1 || s > r.length - 1 || facilityAt(ri, s, side, 27) || yardAt(ri, s, side, 31)) return false
    if (ri === 14 && side < 0 && Math.abs(r.at(s).z - pier.z) < pier.ramp + 1.5) return false
    if (ri === 0 && ((s >= tunnelStart - 6 && s <= tunnelEnd + 6) || (s > 1634 && s < 1798))) return false
    // A second plate directly behind a closer one stays unreadable.
    // Keep the mandatory zebra pair even on adjacent, oblique arms.
    if (
      face &&
      face !== 'crossing' &&
      face !== 'chevron' &&
      plates[ri].some((p) => p.side === side && separation(ri, p.s, s) < (r.speedLimit > 70 ? 24 : 15))
    )
      return false
    // On tight verges only the two sockets need ground support. Reserve
    // the full width of the panel against fixtures on either side.
    const bend = face === 'chevron'
    const radius = lamp ? Math.hypot(lamp.profile.w, lamp.profile.d) : bend ? 0.8 : turn
      ? 1.39
      : face
        ? 0.57
        : kind === 'bollard'
          ? 0.2
          : kind === 'cone'
            ? 0.36
            : kind === 'crate'
              ? 0.86
              : kind === 'board'
                ? 0.57
                : kind === 'tyres'
                  ? 0.44
                  : 0.49
    if (inset < radius + 0.21 || sidewalkOffset(ri, s, side) < inset + radius + 0.18) return false
    if (
      ri === 5 &&
      side < 0 &&
      parkingBays.some((b) => !b.occupied && Math.abs(s - (b.a.station + b.b.station) / 2) < 1.55 + radius)
    )
      return false
    if (ri < 15) {
      const start = Math.floor(s / 4) * 4
      const service = pavementService(ri, side, start)
      if (service) {
        const [x, z, w, d] = service
        const margin = (face ? 0.17 : radius) + 0.12
        if (
          inset > x - margin &&
          inset < x + w + margin &&
          s - start > z - margin &&
          s - start < z + d + margin
        )
          return false
      }
    }
    const p = r.at(s, side * (r.halfWidth + inset))
    if (face !== 'crossing' && crossing(r.at(s), face ? 3 : 7)) return false
    const span = bend ? chevron.halfWidth : radius
    if (!clear(p, span, !!face || !!lamp) || !barePavement(p, ri, span)) return false
    const lift = sidewalkLift(p.x, p.z)
    if (lift === undefined || crossedWall(r.at(s), r.at(s, side * (r.halfWidth + inset + radius))))
      return false
    p.yaw = angle(p.yaw + (dir < 0 ? Math.PI : 0) + (bend ? side * chevron.yaw : kind === 'board' ? 0.43 : 0))
    const site: StreetSite = { ri, s, side, dir, base: ground(p.x, p.z) + lift, face, target, turn, lamp }
    if (face && !bend) plates[ri].push(site)
    out.push({ point: p, kind, site, broken: -1, dir: 1 })
    reserve(p.x, p.z, span, !!face || !!lamp)
    return true
  }
  function sign(
    ri: number,
    s: number,
    dir: number,
    face: SignFace,
    target: number,
    shifts: number[],
    side = dir,
  ) {
    for (const ds of shifts)
      for (const x of [1.12, 1.56, 2.06])
        if (place(ri, s + ds * dir, side, x, 'sign', face, target, dir)) return true
    return false
  }
  // The signal stays over the incoming lane. Set the post back on the
  // shoulder at skewed junctions, reserving its socket before other signs.
  function placeSignal({ ri, s, dir, road, node, primary }: (typeof signalApproaches)[number]) {
    const at = s - 14.6 * dir
    const head = road.at(at, dir * road.halfWidth * 0.608)
    if (dir < 0) head.yaw += Math.PI
    // At bridge and tunnel mouths there is no footpath, but the
    // open junction can provide a socket on either side of the road.
    for (const side of [dir, -dir]) for (let i = 0; i <= 28; i++) {
      const back = i <= 20 ? i : 20 - i
      const pos = station(ri, at - back * dir)
      if (facilityAt(ri, pos, side, 27) || yardAt(ri, pos, side, 31)) continue
      const width = sidewalkOffset(ri, pos, side)
      for (const inset of [0.78 + furnitureLine(ri, pos, side), 0.78, 1.32, 2, 2.66, 3.2, 0.45]) {
        if (inset > Math.max(width, 1.14) - 0.35) continue
        const p = road.at(pos, edge(ri, pos, side) + side * inset)
        if (!clear(p, 0.29, false) || !barePavement(p, ri, 0.29) || crossedWall(road.at(pos), p)) continue
        const lift = sidewalkLift(p.x, p.z) ?? 0
        if (dir < 0) p.yaw += Math.PI
        const base = ground(p.x, p.z) + lift
        const signal: NonNullable<StreetSite['signal']> = { node, primary, head, height: ground(head.x, head.z) + 6.37 - base }
        const site = { ri, s: pos, side, dir, base, target: s, signal }
        out.push({ point: p, kind: 'sign', site, broken: -1, dir: 1 })
        reserve(p.x, p.z, 0.29, true)
        return signal
      }
    }
    throw new Error('No safe pavement at junction ' + [node, ri, s, dir])
  }
  const signals = signalApproaches.map(placeSignal)
  // Put the near sign on the right and the companion at the opposite
  // edge of the zebra. Both panels are legible to oncoming vehicles.
  for (const [i, { ri, s, dir }] of signalApproaches.entries()) {
    const at = s - dir * zebraCentre
    const right = sign(ri, at - dir * (zebraHalf + 0.47), dir, 'crossing', s, [0, -0.75, -1.5, -2.25, -3, -4])
    const left = sign(
      ri,
      at + dir * (zebraHalf + 0.47),
      dir,
      'crossing',
      s,
      [0, -0.75, -1.5, -2.25, -3, -4, -5, -6, -7],
      -dir,
    )
    // No pole can be planted on the bridge parapet or inside a portal.
    // The suspended panel falls with its traffic light and cross arm.
    if (!right && !left) signals[i].crossing = true
  }
  for (const dir of [-1, 1]) {
    const portal = dir > 0 ? tunnelStart : tunnelEnd
    sign(0, portal - 64 * dir, dir, 'tunnel', portal, [0, -6, 6, -12, 12])
  }
  // The garden car park is across the road from the eastern lay-by.
  sign(5, 648, -1, 'parking', 638.2, [0, -3, -6, -9, -12, 3])
  for (const { ri, s, side } of pockets) sign(ri, s - 29 * side, side, 'parking', s, [0, 3, 6, 9, 12, 15, 18])
  for (const [id, { ri, s, side, shop }] of facilities.entries()) {
    const face = shop ? 'repair' : 'fuel'
    const shifts = [0, -5, 5, -10, 10, -15].filter((shift) => {
      const lead = 39 - shift
      return !stops[ri].some((a) => separation(ri, a.s, station(ri, s - (side * lead) / 2)) <= lead / 2 + 3)
    })
    if (sign(ri, s - side * 39, side, face, s, shifts)) continue
    // A short approach immediately after a junction cannot fit a second
    // roadside post. Clamp the plate to the venue's existing entrance pylon.
    const court = forecourts[id],
      p = offset(court.p, 10.135, -9)
    p.yaw = angle(court.p.yaw - Math.PI / 2)
    out.push({
      point: p,
      kind: 'sign',
      broken: -1,
      dir: 1,
      site: {
        ri,
        s: s - 10.135 * side,
        side,
        dir: side,
        face,
        target: s,
        overhead: true,
        base: court.y + 4.97,
      },
    })
  }
  for (const { ri, s, dir, road } of signalApproaches) {
    if (road.speedLimit < 70) continue
    const lead = road.speedLimit * 1.1
    // Never warn about a light beyond another junction.
    if (
      stops[ri].some(
        (a) => a.s !== s && separation(ri, a.s, station(ri, s - (dir * lead) / 2)) < lead / 2 + 21,
      )
    )
      continue
    sign(ri, s - dir * lead, dir, 'lights', s, [0, -6, 6, -12, 12])
  }

  // The destination must have exactly one possible exit at the node.
  // Compare its outward heading with the incoming lane, not the spline
  // station order. A sign never directs a driver past another junction.
  for (const { ri, s, dir, node, road } of signalApproaches) {
    const arms = exits(node)
    if (!arms.some((a) => a.ri === ri && a.dir === dir)) continue
    const candidates = arms.filter((a) => a.ri !== ri && arms.filter((b) => a.ri === b.ri).length === 1)
    const approach = lanePose({ ri, s: s - 12 * dir, dir })
    for (const a of candidates) {
      const yaw = lanePose({ ...a, s: a.s + 12 * a.dir }).yaw
      const diff = angle(yaw - approach.yaw)
      if (Math.abs(diff) < 0.58 || Math.abs(diff) > 2.57) continue
      const lead = road.speedLimit * 0.54 + 18
      const turn = { node, exit: a.ri, arrow: Math.sign(diff) }
      let placed = false
      for (const shift of [0, 4, -4, 8, -8, 12, 16, 20]) {
        const d = lead + shift
        if (
          stops[ri].some(
            (q) => q.node !== node && separation(ri, q.s, station(ri, s - (dir * d) / 2)) < d / 2 + 22,
          )
        )
          continue
        if (place(ri, s - dir * d, dir, 1.92, 'sign', 'direction', s, dir, turn)) {
          placed = true
          break
        }
      }
      if (placed) break
    }
  }
  for (const [ri, r] of roads.entries()) {
    // Work from actual curvature maxima, not road names. Reversing the
    // approach changes both the verge and the arrow on the warning sign.
    const bend = (s: number) => angle(r.at(s + 22).yaw - r.at(s - 22).yaw)
    const turns: number[] = []
    for (let s = 0; s < r.length; s += 4) {
      const k = Math.abs(bend(s))
      if (k < 0.41 || k < Math.abs(bend(s - 4)) || k < Math.abs(bend(s + 4))) continue
      if (turns.some((t) => separation(ri, t, s) < 64) || crossing(r.at(s), 10)) continue
      turns.push(s)
    }
    for (const s of turns) {
      for (const dir of [1, -1]) {
        const lead = 28 + r.speedLimit * 0.54
        const mid = station(ri, s - (dir * lead) / 2)
        if (stops[ri].some((a) => separation(ri, a.s, mid) < lead / 2 + 14)) continue
        // Group a pair of close reverse bends. Otherwise a second
        // warning can point right while the road is still turning left.
        const next = (from: number) =>
          turns.find(
            (t) =>
              t !== s &&
              bend(t) * bend(s) < 0 &&
              separation(ri, t, station(ri, s + from * dir * 50)) < 50 &&
              !stops[ri].some((node) => separation(ri, node.s, station(ri, s + from * dir * 50)) < 50),
          )
        const right = bend(s) * dir > 0
        const previous = next(-1)
        if (
          previous !== undefined &&
          plates[ri].some(
            (p) =>
              p.dir === dir &&
              p.target === previous &&
              (p.face === 'windingLeft' || p.face === 'windingRight'),
          )
        )
          continue
        const face =
          next(1) !== undefined ? (right ? 'windingRight' : 'windingLeft') : right ? 'right' : 'left'
        const shifts = [0, 5, -5, 10, -10, -14, 14, 19].filter((shift) => {
          for (let d = 28; d < lead - shift; d += 4) {
            const u = s - dir * d
            if (angle(r.at(u + 8).yaw - r.at(u - 8).yaw) * Math.sign(bend(s)) < -0.23) return false
          }
          return true
        })
        sign(ri, s - dir * lead, dir, face, s, shifts)
      }
    }
    for (const dir of [1, -1]) {
      // Repeat the enforced road limit after joining the street and on
      // long uninterrupted links. Suppress repeats in close succession.
      const limits: number[] = []
      const joins = stops[ri].map((q) => q.s)
      if (!r.loop) joins.push(dir > 0 ? 0 : r.length)
      if (!joins.length) joins.push(0)
      for (const src of joins) {
        let length = r.loop ? r.length : dir > 0 ? r.length - src : src
        for (const a of stops[ri]) {
          const gap = (a.s - src) * dir
          const d = r.loop ? mod(gap, r.length) : gap
          if (d > 0.1) length = Math.min(length, d)
        }
        for (let d = 29; d + 40 < length; d += 350) {
          const s = station(ri, src + d * dir)
          if (limits.some((n) => separation(ri, n, s) < 75)) continue
          if (sign(ri, s, dir, 'limit', src, [0, 4, -4, 8, 12, 16, 21, 26])) limits.push(s)
        }
      }
    }
  }
  // After the mandatory signs, place paired-post chevrons on the outside
  // of each bend. Use the same breakaway system in free drive and races.
  for (const [ri, r] of roads.entries()) {
    for (let s = 0; s < r.length; s += 16) {
      const curve = angle(r.at(s + 14).yaw - r.at(s).yaw)
      if (Math.abs(curve) <= 0.112) continue
      const side = -Math.sign(curve)
      for (const inset of [1.1, 1.7, 2.35])
        if (place(ri, s, side, inset, 'sign', 'chevron', s + 14, 1)) break
    }
  }
  // Keep lamps on the accessible side of the rail, including on narrow
  // mountain verges. Shift individual sockets rather than losing a whole
  // pool of light when there is a crossing sign at the same station.
  for (const [ri, r] of roads.entries()) {
    for (let s = 0; s < r.length; s += 4) for (const side of [-1, 1]) {
      const lamp = lampAt(ri, s, side)
      if (!lamp) continue
      const width = sidewalkOffset(ri, s, side)
      const outer = Math.min(width - 0.62, ri === 14 ? 4.76 : 4.11)
      let placed = false
      for (const d of [0, 4, -4, 8, -8]) {
        for (const inset of [outer, 1.16, 2.14, 0.73]) {
          if (place(ri, s + d, side, inset, 'sign', undefined, s, 1, undefined, lamp)) {
            placed = true
            break
          }
        }
        if (placed) break
      }
    }
  }
  // Roadworks taper towards scaffold feet. At the workshops leave the
  // whole driveway free, with a short tyre stack outside each approach.
  for (const q of structures)
    if (q.kind !== 'sign')
      for (const side of [-1, 1]) {
        for (let n = 0; n < 3; n++) place(q.ri, q.s - side * (5 + n * 3.3), side, 0.81 + 0.23 * n, 'cone')
      }
  for (const q of facilities)
    if (q.shop)
      for (const dir of [-1, 1])
        for (const d of [29, 32, 35]) if (place(q.ri, q.s + dir * d, q.side, 1.36, 'tyres')) break
  for (const [ri, r] of roads.entries()) {
    const role = roadRoles[ri]
    const industry = role === 'industry' || ri === 4 || ri === 16
    const remote = role === 'country' || (role === 'express' && ri !== 0)
    for (const side of [-1, 1]) {
      for (let s = 8; s < r.length; s += 8) {
        if (atLayBy(ri, s, side)) {
          place(ri, s, side, 3.81, 'bollard')
          continue
        }
        if (!remote && s % 16 === 8 && sidewalkOffset(ri, s, side) > 4.2) place(ri, s, side, 3.81, 'bollard')
      }
      const stride = ri >= northRoadStart ? 512 : industry ? 53 : remote ? 144 : 47
      for (
        let i = 0, s = 31 + ((ri * 17 + (side > 0 ? 23 : 0)) % stride);
        s < r.length - 17;
        i++, s += stride
      ) {
        // The lit runway has no storage or work zones between its edge lights.
        if ((ri === 16 && s >= 1590 && s < 3300) || atLayBy(ri, s, side, 6) || crossing(r.at(s), 12)) continue
        if (industry || remote || areaOf(ri, s) === 2) {
          if (industry && (i + ri + side) % 3 !== 0) {
            if (!place(ri, s, side, 1.31, 'crate')) place(ri, s, side, 1.02, 'tyres')
          } else if (place(ri, s, side, 0.82, 'cone')) {
            place(ri, s + side * 3.2, side, 0.98, 'cone')
            place(ri, s + side * 6.4, side, 1.16, 'cone')
          }
        } else {
          const k = (i + ri * 3 + (side === 1 ? 2 : 0)) % 5
          const kind = k === 0 || k === 3 ? 'board' : 'bin'
          for (const d of [0, 3, -3, 6, -6])
            if (place(ri, s + d, side, kind === 'board' ? 2.31 : 1.42, kind)) break
        }
      }
    }
  }
}
