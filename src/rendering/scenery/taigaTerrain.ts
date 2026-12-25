import { type Pose, offset, random, roads } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'
import { terrainPoint } from '../streetscape'
import type { Landscape } from './kit'
import { terrainRock } from './terrainFinish'

// The rendered ground uses a regular 16 m mesh with the SW–NE diagonal.
// Sample the exact triangles, not the analytical field (or the vehicle road surface).
export function terrainBed(x: number, z: number) {
  const i = Math.floor(x / 16) * 16,
    j = Math.floor(z / 16) * 16
  const u = (x - i) / 16,
    v = (z - j) / 16
  const a = terrainPoint(i, j),
    c = terrainPoint(i + 16, j + 16)
  return u > v
    ? a * (1 - u) + terrainPoint(i + 16, j) * (u - v) + c * v
    : a * (1 - v) + terrainPoint(i, j + 16) * (v - u) + c * u
}

// The high edge runs parallel to each bend. Preserve the gaps that frame the
// three observatories, wind farm and city. Individual tops are not a ring wall.
const walls = [
  // road, station, side, distance to kerb, length, exposed height
  [3, 190, -1, 89, 70, 26],
  [3, 450, -1, 99, 82, 48],
  [7, 190, -1, 79, 56, 21],
  [15, 320, 1, 117, 76, 34],
  [15, 500, 1, 94, 63, 54],
  [15, 710, -1, 91, 54, 28],
  [15, 1750, -1, 104, 78, 46],
  [15, 2010, -1, 96, 84, 36],
  [15, 2400, -1, 110, 91, 58],
  [15, 3570, -1, 126, 75, 63],
  [15, 3830, -1, 95, 93, 42],
  [19, 62, 1, 98, 63, 27],
  [19, 320, 1, 109, 80, 29],
]

const slate = [0x414948, 0x545e61, 0x606d70, 0x515e60, 0x3f4e4f]
const silvery = [0x687775, 0x84908a, 0x829299, 0x606d74, 0x495455]
const moss = [0x445448, 0x546552, 0x65735d, 0x414f43]
const onGround = (centre: Pose, x: number, z: number, y: number): Point => {
  const p = offset(centre, x, z)
  return [p.x, terrainBed(p.x, p.z) + y, p.z]
}
type Face = Point[]
function trace(centre: Pose, width: number, tall: number, seed: number) {
  const r = random(seed)
  const row: Face[] = []
  for (let i = 0; i <= 8; i++) {
    const end = i === 0 || i === 8
    const x = ((i - 4) * width) / 8 + (end ? 0 : (r() - 0.5) * 2)
    const z = (r() - 0.5) * 7
    const h = end
      ? 1.8
      : tall * (0.42 + 0.28 * r() + 0.32 * Math.sin((i * Math.PI) / 8) + 0.14 * Math.sin(seed + i * 2.44))
    row.push([
      onGround(centre, x, z - 14, -1.12),
      onGround(centre, x, z - 7, 0.21 * h),
      onGround(centre, x, z - 5, 0.66 * h),
      onGround(centre, x, z + 1, h),
      onGround(centre, x, z + 9, h * 0.68),
      onGround(centre, x, z + 18, -1.56),
    ])
  }
  return row
}
function basalt(b: Batch, row: Face[]) {
  for (let i = 0; i < row.length - 1; i++) {
    const p = row[i],
      q = row[i + 1]
    for (let j = 0; j < 5; j++) {
      const palette = j === 0 || j === 4 ? moss : j === 2 ? silvery : slate
      b.quad(p[j], q[j], q[j + 1], p[j + 1], palette[(i * 3 + j) % palette.length], terrainRock)
    }
  }
  for (const face of [row[0], row[row.length - 1]])
    for (let j = 1; j < face.length - 1; j++) b.quad(face[0], face[j], face[j + 1], face[j + 1], slate[j], terrainRock)
}

// Narrow projecting spurs break the long planar faces. Each endpoint lies
// exactly on the same diagonal triangles as its parent cap in the far mesh.
function joints(b: Batch, row: Face[], centre: Pose, seed: number) {
  const r = random(seed + 831)
  const sn = Math.sin(centre.yaw),
    cs = Math.cos(centre.yaw)
  for (let i = 0; i < row.length - 1; i++) {
    const p = row[i],
      q = row[i + 1]
    const point = (s: number, t: number, lip: number): Point => {
      const j = Math.min(2, Math.floor(t)),
        y = t - j
      const axis = (k: number) =>
        y < s
          ? p[j][k] * (1 - s) + q[j][k] * (s - y) + q[j + 1][k] * y
          : p[j][k] * (1 - y) + p[j + 1][k] * (y - s) + q[j + 1][k] * s
      return [axis(0) - sn * lip, axis(1), axis(2) - cs * lip]
    }
    const n = 3 + Math.floor(r() * 3)
    for (let c = 0; c < n; c++) {
      const end = 2.26 + 0.69 * r(),
        depth = 0.69 + r() * 1.86
      const base = 0.31 + 0.38 * r()
      const skew = 0.39 + r() * 0.26
      const cross = (t: number, lip: number) => {
        const k = 0.085 + 0.08 * Math.sin(t * 3)
        return [
          point((c + k) / n, t, -0.14),
          point((c + skew - 0.16) / n, t, lip),
          point((c + skew + 0.09) / n, t, 0.84 * lip),
          point((c + 0.98) / n, t, -0.17),
        ]
      }
      const levels = [
        cross(base, -0.07),
        cross(1, depth * 0.56),
        cross(1.67, depth),
        cross(2, depth * 0.79),
        cross(end, -0.15),
      ]
      for (let k = 0; k < levels.length - 1; k++) {
        const lo = levels[k],
          hi = levels[k + 1]
        for (let d = 0; d < 3; d++)
          b.quad(lo[d], lo[d + 1], hi[d + 1], hi[d], (d === 1 ? silvery : slate)[(k + i + c + d) % 5], terrainRock)
      }
    }
  }
}
export function ridgeSilhouettes(ctx: Pick<Landscape, 'far' | 'detail'>) {
  // Keep only the large closed silhouettes on Low, merged in small local clusters.
  const chunks = new Map<number, Batch>()
  for (const [ri, s, side, d, width, h] of walls) {
    const centre = roads[ri].at(s, side * (roads[ri].halfWidth + d))
    centre.yaw += (side * Math.PI) / 2
    const key = Math.floor(centre.x / 420) * 16 + Math.floor(centre.z / 420)
    let b = chunks.get(key)
    if (!b) {
      b = new Batch()
      chunks.set(key, b)
    }
    const seed = ri * 37 + s,
      row = trace(centre, width, h, seed)
    basalt(b, row)
    ctx.detail({
      id: 'uplands-basalt-' + ri + '-' + s,
      x: centre.x,
      z: centre.z,
      radius: Math.ceil(Math.hypot(width * 0.5, 22)),
      minTier: 2,
      reach: 272,
      build: (solid) => joints(solid, row, centre, seed),
    })
  }
  for (const b of chunks.values()) ctx.far(b, 'Pine ridge · columnar basalt', false, 648)
}
