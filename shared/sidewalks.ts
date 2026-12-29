import { pierLift } from './miragePier'
import { forecourtLift } from './forecourts'
import { onGardenParking } from './gardenParking'
import { curbs, edge } from './curbs'
import { isLumenRoad, lumenBendArcs, lumenWalk, lumenWalkY } from './lumen'
import { areaOf, cityLink, clamp, mix, northRoadStart, offset, roadLayer, roads, type Pose } from './roads'
import { tunnelEnd, tunnelStart } from './shelter'

// The original lay-bys have their own paint, posts and lot reservations.
export const pockets = [
  { ri: 5, s: 556, side: 1 },
  { ri: 9, s: 208, side: 1 },
  { ri: 13, s: 124, side: -1 },
  { ri: 14, s: 100, side: -1 },
  { ri: 24, s: 364, side: -1 },
  { ri: 23, s: 520, side: 1 },
  { ri: 48, s: 172, side: -1 },
  { ri: 49, s: 172, side: 1 },
]
export function atLayBy(ri: number, s: number, side: number, pad = 0) {
  return pockets.some((p) => p.ri === ri && p.side === side && Math.abs(s - p.s) < 32 + pad)
}
export const onBridge = (ri: number, s: number) => ri === 0 && s > 1644 && s < 1792
export const sidewalkDeck = (ri: number) =>
  isLumenRoad(ri) ? lumenWalkY : cityLink(ri) ? roadLayer(ri) + 0.11 : 0.12
export function pavingWidth(ri: number, s: number, side: number) {
  if (isLumenRoad(ri)) return lumenWalk
  const link = cityLink(ri)
  if (link) return link.role === 'industry' ? 2.6 : 4.8
  if (ri === 14) {
    // The fifteen Mirage hotels have paved forecourts right up to their
    // shared facade plane. Intersect in world space on both curved ends.
    if (side > 0 && s > 840 && s < 1860) {
      const road = roads[ri],
        p = road.at(s)
      const reach = (-1100.28 - p.x) / Math.cos(p.yaw)
      const z = p.z - Math.sin(p.yaw) * reach
      return mix(7.2, reach - road.halfWidth, clamp(Math.min(z + 346, 602 - z) / 24))
    }
    return 7.2
  }
  if (ri >= 15) return 2.08
  return areaOf(ri, s) === 2 || onBridge(ri, s) ? 2.4 : 6.8
}
// This is the furnishing line, never a driving limit. Keep existing lamps,
// signal arms, sheltered stops and shop fronts in their authored positions.
export const walkLane = 3.6
export function furnitureLine(ri: number, s: number, side: number) {
  return (ri >= 15 && ri <= 21) || ri >= northRoadStart ? 0 : Math.min(walkLane, sidewalkOffset(ri, s, side))
}

// Width measured from the actual kerb. A service yard already contains the
// recessed part of the sidewalk. At a change of finish taper on the narrow
// side of the transition, so the wide slab never ends in a transverse wall.
export function sidewalkOffset(ri: number, s: number, side: number) {
  let width = pavingWidth(ri, s, side)
  if (ri < 14 && width < 6.8 && !onBridge(ri, s)) {
    for (let d = 4; d < 20; d += 4)
      if (Math.max(pavingWidth(ri, s - d, side), pavingWidth(ri, s + d, side)) >= 6.8) {
        width = 6.8 - d * 0.22
        break
      }
  }
  // The rail continues to the actual portal or bridge parapet. The deck
  // beyond it is inaccessible from the street.
  if (ri === 0) {
    const gap = Math.min(Math.max(tunnelStart - 4 - s, s - tunnelEnd - 4), Math.max(1636 - s, s - 1796))
    width *= clamp(gap / 24)
  }
  return Math.max(0, width - (Math.abs(edge(ri, s, side)) - roads[ri].halfWidth))
}

// Use the exact cuts of the visible strip, including the 1 m junction splits
// and fractional alley mouths. Fill the missing spans across open junctions
// before the polygon union. The rail builder consumes these same vertices.
export function sidewalkRim(ri: number, side: number) {
  const road = roads[ri]
  const samples = new Map<number, Pose>()
  for (const c of curbs[ri]) {
    if (c.side !== side) continue
    samples.set(c.start, c.a)
    samples.set(c.end, c.b)
  }
  for (let s = 0; ; s = Math.min(s + 4, road.length)) {
    if (!samples.has(s)) samples.set(s, road.at(s, edge(ri, s, side)))
    if (s === road.length) break
  }
  return [...samples]
    .sort((a, b) => a[0] - b[0])
    .map(([s, p]) => ({
      ...offset(p, side * sidewalkOffset(ri, s, side)),
      s,
    }))
}
// Cast-iron gully and utility lid on a full four-metre section.
// The layout excludes the same rectangles that the city draws.
const gully = [0.23, 1.19, 0.369, 0.686, 0] as const
const cover = [0.727, 1.33, 0.677, 0.818, 1] as const
export function pavementService(ri: number, side: number, start: number) {
  const slot = (start / 4 + ri * 3 + (side > 0 ? 4 : 0)) % 12
  return slot === 3 || slot === 9 ? gully : slot === 5 ? cover : undefined
}
export function sidewalkRamp(ri: number, s: number, side: number) {
  const weight = clamp(sidewalkOffset(ri, s, side) / 0.85)
  return { x: -0.05 - 0.6 * weight, weight }
}

type Point = Pick<Pose, 'x' | 'z'>
type Span = {
  a: Point
  dx: number
  dz: number
  len: number
  ri: number
  side: number
  left: number
  right: number
}
const cells = new Map<number, Span[]>()
const cell = (n: number) => Math.floor(n / 12)
const key = (x: number, z: number) => 65536 * x + z
function add(a: Point, b: Point, ri: number, side: number, left: number, right: number) {
  if (!left && !right) return
  const dx = b.x - a.x,
    dz = b.z - a.z,
    len = Math.hypot(dx, dz)
  if (len < 1e-6) return
  const span = { a, dx, dz, len, ri, side, left, right }
  const pad = Math.max(left, right) + 2
  for (let x = cell(Math.min(a.x, b.x) - pad); x <= cell(Math.max(a.x, b.x) + pad); x++)
    for (let z = cell(Math.min(a.z, b.z) - pad); z <= cell(Math.max(a.z, b.z) + pad); z++) {
      const k = key(x, z),
        list = cells.get(k) ?? []
      list.push(span)
      cells.set(k, list)
    }
}
for (const [ri, section] of curbs.entries())
  for (const { a, b, start, end, side } of section)
    add(a, b, ri, side, sidewalkOffset(ri, start, side), sidewalkOffset(ri, end, side))
for (const { a, b, bend } of lumenBendArcs)
  add(a, b, bend.road, Math.sign(bend.dx * bend.dz), lumenWalk, lumenWalk)

export function sidewalkReserved(p: Pose, pad = 0) {
  return (
    cells.get(key(cell(p.x), cell(p.z)))?.some((c) => {
      const x = p.x - c.a.x,
        z = p.z - c.a.z
      const along = (x * c.dx + z * c.dz) / c.len
      const d = (c.side * (x * c.dz - z * c.dx)) / c.len
      return (
        along >= -pad &&
        along <= c.len + pad &&
        d >= -pad &&
        d <= mix(c.left, c.right, clamp(along / c.len)) + pad
      )
    }) ?? false
  )
}
export function sidewalkLift(x: number, z: number): number | undefined {
  const pad = pierLift(x, z) ?? forecourtLift(x, z)
  if (pad !== undefined) return pad
  const parking = onGardenParking(x, z) ? 0.11 : undefined
  const spans = cells.get(key(cell(x), cell(z)))
  if (!spans) return parking
  let result = parking
  for (const c of spans) {
    const ax = x - c.a.x,
      az = z - c.a.z,
      raw = (ax * c.dx + az * c.dz) / (c.len * c.len)
    // Endpoint overlap keeps tyre support continuous around convex corners.
    if (raw < -0.5 || raw > 1.5) continue
    const t = clamp(raw)
    const w = mix(c.left, c.right, t)
    const d = (c.side * (ax * c.dz - az * c.dx)) / c.len
    const weight = mix(clamp(c.left / 0.85), clamp(c.right / 0.85), t)
    const ramp = -0.05 - 0.6 * weight
    if (d < ramp || d > w + 0.15 || !weight) continue
    // The mesh follows terrain along both edges. No lateral step where
    // two sloping sidewalks overlap and the nearest kerb changes.
    const deck = sidewalkDeck(c.ri)
    if (result !== undefined && result >= deck) continue
    const h = mix(roadLayer(c.ri), deck, clamp((d - ramp) / (0.19 - ramp)) * weight)
    if (result === undefined || h > result) result = h
  }
  return result
}
