import { curbs, edge } from './curbs'
import { isLumenRoad, lumenBendArcs, lumenWalk, lumenWalkY } from './lumen'
import { areaOf, cityLink, clamp, ground, mix, roadLayer, roads, type Pose } from './roads'
import { tunnelEnd, tunnelStart } from './shelter'

// The original lay-bys have their own paint, posts and lot reservations.
const pockets = [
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
export const sidewalkDeck = (ri: number) => (isLumenRoad(ri) ? lumenWalkY : 0.12)
export function pavingWidth(ri: number, s: number) {
  if (isLumenRoad(ri)) return lumenWalk
  const link = cityLink(ri)
  if (link) return link.role === 'industry' ? 2.6 : 4.8
  if (ri === 14) return 7.2
  if (ri >= 15) return 2.08
  return areaOf(ri, s) === 2 || onBridge(ri, s) ? 2.4 : 6.8
}
export const walkLane = 3.6
// Keep a clear band for furniture and the building line. The narrow mountain
// and motorway shoulders behind continuous crash barriers are not sidewalks.
export function sidewalkOffset(ri: number, s: number, side: number) {
  if (ri >= 15 && ri <= 21) return 0
  let width = Math.min(walkLane, pavingWidth(ri, s) - 0.1)
  // Ease into narrow shoulders before a district line instead of leaving a
  // 1.3 m step across the path of a car travelling along the pavement.
  if (ri < 14 && width > 2.3) {
    for (const d of [4, 8, 12]) {
      if (Math.min(pavingWidth(ri, s - d), pavingWidth(ri, s + d)) < walkLane) {
        width = Math.min(width, 2.3 + 0.1 * d)
        break
      }
    }
  }
  if (ri === 0) {
    const gap = Math.min(Math.max(tunnelStart - 4 - s, s - tunnelEnd - 4), Math.max(1636 - s, s - 1796))
    width *= clamp(gap / 12)
  }
  // Station stairs sit just behind the kerb along Meridian.
  if (ri === 2)
    for (const [station, dir] of [
      [64, 1],
      [352, -1],
      [544, 1],
    ])
      if (dir === side) width = Math.min(width, 2.3 + Math.max(0, Math.abs(s - station) - 19) * 0.12)
  // Recessed yards and garages already include the depth of the walk.
  return Math.max(0, width - (Math.abs(edge(ri, s, side)) - roads[ri].halfWidth))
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
  y: number
  dy: number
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
  const y = ground(a.x, a.z)
  const span = { a, dx, dz, len, ri, side, left, right, y, dy: ground(b.x, b.z) - y }
  const pad = walkLane + 2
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
  add(a, b, bend.road, Math.sign(bend.dx * bend.dz), walkLane, walkLane)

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
  const spans = cells.get(key(cell(x), cell(z)))
  if (!spans) return
  let result: number | undefined,
    nearest = Infinity
  for (const c of spans) {
    const ax = x - c.a.x,
      az = z - c.a.z,
      raw = (ax * c.dx + az * c.dz) / (c.len * c.len)
    // Endpoint overlap keeps tyre support continuous around convex corners.
    if (raw < -0.5 || raw > 1.5) continue
    const t = clamp(raw)
    const dist = (ax - t * c.dx) ** 2 + (az - t * c.dz) ** 2
    if (dist >= nearest) continue
    const w = mix(c.left, c.right, t)
    const d = (c.side * (ax * c.dz - az * c.dx)) / c.len
    const weight = mix(clamp(c.left / 0.85), clamp(c.right / 0.85), t)
    const ramp = -0.05 - 0.6 * weight
    if (d < ramp || d > w + 0.15 || !weight) continue
    const deck = c.y + c.dy * t + sidewalkDeck(c.ri) - ground(x, z)
    result = mix(roadLayer(c.ri), deck, clamp((d - ramp) / (0.19 - ramp)) * weight)
    nearest = dist
  }
  return result
}
