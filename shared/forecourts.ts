import { edge, facilities, facilityModel } from './curbs'
import { ground, offset, roads, type Pose } from './roads'

// The shared apron starts at the dropped kerb. On a hill the covered
// forecourt is level, while each driveway triangle has its own gradient.
type Vertex = Pose & { y: number }
function faceHeight(a: Vertex, b: Vertex, c: Vertex, x: number, z: number) {
  const dx = x - a.x,
    dz = z - a.z,
    bx = b.x - a.x,
    bz = b.z - a.z,
    cx = c.x - a.x,
    cz = c.z - a.z
  const det = bx * cz - bz * cx
  const u = (dx * cz - dz * cx) / det,
    v = (dz * bx - dx * bz) / det
  if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) return
  return a.y + u * (b.y - a.y) + v * (c.y - a.y)
}
export const forecourts = facilities.map(({ ri, s, side, shop }, id) => {
  const p = facilityModel(ri, s, side)
  const threshold = offset(p, 0, -12)
  const y = ground(threshold.x, threshold.z)
  const edgeZ = -9.2,
    end = shop ? 2.36 : 2.16
  const samples = Array.from({ length: 13 }, (_, i) => {
    const x = 2 * i - 12,
      t = s - x * side
    const lip = roads[ri].at(t, edge(ri, t, side) + side * 0.09)
    return {
      lip: { ...lip, y: ground(lip.x, lip.z) + 0.13 },
      deck: { ...offset(p, x * 0.957, edgeZ), y: y + 0.167 },
    }
  })
  // Include the two outer corners of the ramp before returning to the
  // road. Joining the narrower deck straight to the inner overlap would
  // slice across the wedge of paving at either side of an entrance.
  const contour = [
    offset(p, -11.48, end),
    offset(p, 11.48, end),
    samples[12].deck,
    samples[12].lip,
    ...samples.map((_, i) => roads[ri].at(s - (12 - 2 * i) * side, (roads[ri].halfWidth + 2) * side)),
    samples[0].lip,
    samples[0].deck,
  ]
  return { id, p, y, samples, contour, end, edgeZ }
})
type Court = (typeof forecourts)[number]
const cells = new Map<number, Court[]>()
const cell = (n: number) => Math.floor(n / 32)
for (const court of forecourts) {
  const { x, z } = court.p
  for (let i = cell(x - 28); i <= cell(x + 28); i++)
    for (let j = cell(z - 28); j <= cell(z + 28); j++) {
      const k = i * 65536 + j,
        list = cells.get(k) ?? []
      list.push(court)
      cells.set(k, list)
    }
}
export function insideForecourt({ p, edgeZ, end }: Court, x: number, z: number) {
  const dx = x - p.x,
    dz = z - p.z,
    sin = Math.sin(p.yaw),
    cos = Math.cos(p.yaw)
  const along = dx * sin + dz * cos
  return along >= edgeZ && along <= end && Math.abs(dx * cos - dz * sin) <= 11.48
}
export function forecourtLift(x: number, z: number) {
  const nearby = cells.get(cell(x) * 65536 + cell(z))
  if (!nearby) return
  for (const c of nearby) {
    if (insideForecourt(c, x, z)) return c.y + 0.16 - ground(x, z)
    const points = c.samples
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      const height = faceHeight(a.lip, b.lip, b.deck, x, z) ?? faceHeight(a.lip, b.deck, a.deck, x, z)
      if (height !== undefined) return height - ground(x, z)
    }
  }
}
