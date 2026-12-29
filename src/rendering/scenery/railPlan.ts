import { cityBoundary, type Wall } from '../../../shared/cityBoundary'
import { pier } from '../../../shared/miragePier'
import { facilityAt, yardAt } from '../../../shared/curbs'
import { ground, roads, northRoadStart, type Pose, crossing } from '../../../shared/roads'
import { alleyMouth } from '../../../shared/serviceAlleys'
import { sidewalkRim } from '../../../shared/sidewalks'

type XY = Wall['a']
type Source = { a: XY; b: XY; ri: number; station: number; side: number }
export type Joint = Pose & { y: number; scale: number }
export type Rail = {
  ri: number
  station: number
  side: number
  a: Joint
  b: Joint
  length: number
  post: boolean
  reflector: boolean
  start: boolean
  end: boolean
  concrete: boolean
  bridge: boolean
}
const key = (p: XY) => Math.floor(p.x / 12) * 65536 + Math.floor(p.z / 12)
const cache = new Map<number, Rail[]>()

// Match exposed edges of the same millimetre union used by Rapier to the
// authored rail roads. The asphalt kerb line is further in than the playable
// sidewalk. At T and X junctions its endpoints cannot locate a guardrail.
function plan() {
  const bins = new Map<number, Source[]>()
  const forest = roads.slice(northRoadStart).map((_, i) => northRoadStart + i)
  for (const ri of [0, 1, 2, 3, 4, 14, 15, 16, 17, 18, 19, 20, 21, ...forest]) {
    const road = roads[ri]
    for (const side of [-1, 1]) {
      const line = sidewalkRim(ri, side)
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1],
          b = line[i],
          s = a.s
        // Keep Mirage's hotel entrances and the existing stone promenade
        // open. Cover only the exposed seaward ends of the boulevard.
        if (ri === 14 && (side > 0 || (s >= pier.first && s < pier.last))) continue
        const span = { a, b, ri, station: s, side }
        if (facilityAt(ri, s, side, ri < 5 ? 24 : 37) || yardAt(ri, s, side, ri < 5 ? 30 : 37)) continue
        if (
          ri >= 15 &&
          (s < 34 ||
            s > road.length - 34 ||
            alleyMouth(ri, s, side, 3) ||
            crossing(road.at(s), 4) ||
            (ri === 16 && s >= 1600 && s < 3288))
        )
          continue
        const id = key(span.a)
        const list = bins.get(id) ?? []
        list.push(span)
        bins.set(id, list)
      }
    }
  }
  const bars: Rail[] = []
  const slivers = new Map<string, XY>()
  const ends = new Map<string, Rail>()
  const id = (p: XY) => p.x + ',' + p.z
  for (const { a, b } of cityBoundary()) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz)
    if (len < 0.035) {
      slivers.set(id(b), a)
      continue
    }
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2
    let best: Source | undefined,
      score = 0.004
    const home = key({ x, z })
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const list = bins.get(home + i * 65536 + j)
        if (!list) continue
        for (const road of list) {
          const ax = road.a.x,
            az = road.a.z,
            ux = road.b.x - ax,
            uz = road.b.z - az,
            d = Math.hypot(ux, uz)
          if (d < 0.001) continue
          const t = ((x - ax) * ux + (z - az) * uz) / d
          if (t < -0.002 || t > d + 0.002) continue
          const err = (Math.abs((x - ax) * uz - (z - az) * ux) + Math.abs(dx * uz - dz * ux) * 0.5) / d
          if (err < score) {
            score = err
            best = road
          }
        }
      }
    if (!best) continue
    const { ri, station, side } = best
    // Positive winding puts the street on the left. Local X points out.
    const yaw = Math.atan2(dx, dz)
    const joint = (p: XY): Joint => ({ ...p, y: ground(p.x, p.z), yaw, scale: 1 })
    const rail: Rail = {
      ri,
      station,
      side,
      a: joint(a),
      b: joint(b),
      length: len,
      post: true,
      reflector: false,
      start: true,
      end: true,
      concrete: [15, 17, 20, 21].includes(ri),
      bridge: ri === 0 && station >= 1640 && station < 1792,
    }
    bars.push(rail)
    ends.set(id(b), rail)
  }
  // At a street corner a millimetre-scale remainder can sit between
  // two full runs. Extend the outgoing sheet to the preceding endpoint
  // so neither run gets a separate end cap at the same corner.
  for (const r of bars) {
    const a = slivers.get(id(r.a))
    if (!a || !ends.has(id(a))) continue
    const dx = r.b.x - a.x,
      dz = r.b.z - a.z
    r.length = Math.hypot(dx, dz)
    r.a = { ...a, y: ground(a.x, a.z), yaw: Math.atan2(dx, dz), scale: 1 }
    r.b.yaw = r.a.yaw
  }
  // Clipping a four-metre span at a junction sometimes leaves a few
  // centimetres. Absorb that sliver before cutting the corner profile.
  for (const r of bars) {
    if (!r.length) continue
    const prev = ends.get(id(r.a))
    if (!prev || prev.ri !== r.ri || prev.bridge !== r.bridge || Math.min(prev.length, r.length) >= 0.64)
      continue
    const dx = r.b.x - prev.a.x,
      dz = r.b.z - prev.a.z,
      len = Math.hypot(dx, dz)
    if (Math.abs((r.a.x - prev.a.x) * dz - (r.a.z - prev.a.z) * dx) > 0.066 * len) continue
    ends.delete(id(r.a))
    ends.set(id(r.b), prev)
    prev.b = r.b
    prev.a.yaw = prev.b.yaw = Math.atan2(dx, dz)
    prev.length = len
    r.length = 0
  }
  // Weld both sections to one miter, including the rear folds and the
  // vertical datum. Cap acute ends instead of extruding a long spike.
  for (const r of bars) {
    const prev = ends.get(id(r.a))
    if (!r.length || !prev || prev.concrete !== r.concrete) continue
    const angle = r.a.yaw - prev.b.yaw
    const half = Math.atan2(Math.sin(angle), Math.cos(angle)) * 0.5
    const reach = r.concrete ? 1.09 : 0.159 // Includes the Mirage coping.
    if (Math.abs(Math.tan(half)) * reach > 0.6 * Math.min(r.length, prev.length)) continue
    const join = { ...r.a, yaw: prev.b.yaw + half, scale: 1 / Math.cos(half) }
    r.a = prev.b = join
    prev.end = r.start = false
  }
  for (const r of bars) {
    const prev = ends.get(id(r.a))
    if (!r.length) continue
    r.post = r.start || !prev || Math.min(prev.length, r.length) > 0.44
    r.reflector = r.post && r.length > 1.1 && r.station % 8 === 0
    const bucket = r.ri * 10000 + Math.floor(r.station / 128)
    const list = cache.get(bucket) ?? []
    list.push(r)
    cache.set(bucket, list)
  }
}
export function railSpans(ri: number, chunk: number): readonly Rail[] {
  if (!cache.size) plan()
  return cache.get(ri * 10000 + Math.floor(chunk / 128)) ?? []
}
