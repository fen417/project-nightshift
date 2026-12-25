import type { Batch, Point } from './geometry'
import { TrimBatch } from './keycaps'

const tau = Math.PI * 2
export const curve = (v: number, sharp: number) => Math.sign(v) * Math.abs(v) ** sharp
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const unit = (p: Point): Point => {
  const d = Math.hypot(...p) || 1
  return [p[0] / d, p[1] / d, p[2] / d]
}
const perpendicular = (a: Point, b: Point): Point =>
  unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])

// Share edge vertices within a piece of trim. Use separate patches for a sharp
// seam. Closed loops take their tangents from both sides of the last segment.
export function surface(
  m: Batch,
  nx: number,
  ny: number,
  at: (u: number, v: number) => Point,
  color: number,
  kind = 23,
  wrapX = false,
  wrapY = false,
) {
  const cols = nx + Number(!wrapX),
    rows = ny + Number(!wrapY)
  const start = m.pos.length / 3
  const red = ((color >> 16) & 255) / 255,
    green = ((color >> 8) & 255) / 255,
    blue = (color & 255) / 255
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const p = at(i / nx, j / ny)
      m.pos.push(...p)
      m.col.push(red, green, blue, kind)
      m.uv.push(i / nx, j / ny)
    }
  const id = (i: number, j: number) => start + ((j + rows) % rows) * cols + ((i + cols) % cols)
  const diff = (a: number, b: number): Point => [
    m.pos[3 * a] - m.pos[3 * b],
    m.pos[3 * a + 1] - m.pos[3 * b + 1],
    m.pos[3 * a + 2] - m.pos[3 * b + 2],
  ]
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = id(i, j),
        b = id(i + 1, j),
        d = id(i, j + 1)
      const dx = diff(!wrapX && i === nx ? a : b, !wrapX && i === 0 ? a : id(i - 1, j))
      const dy = diff(!wrapY && j === ny ? a : d, !wrapY && j === 0 ? a : id(i, j - 1))
      m.norm.push(...perpendicular(dx, dy))
      if (i < nx && j < ny) {
        const c = id(i + 1, j + 1)
        m.idx.push(a, b, c, a, c, d)
      }
    }
  return start
}

export type Joint = [number, number, number, number, number?]
// Parallel transport keeps the broad face of a strap or finger aligned as it
// turns through an arc. The radii can change at each joint.
export function sweep(
  m: Batch,
  path: Joint[],
  color: number,
  kind = 23,
  sides = 8,
  across: Point = [0, 1, 0],
  sharp = 1,
) {
  const centers = path.map(([x, y, z]): Point => [x, y, z])
  const frames = centers.map((_, i) => {
    const tangent = unit(minus(centers[Math.min(i + 1, centers.length - 1)], centers[Math.max(0, i - 1)]))
    let y = perpendicular(tangent, across)
    if (!Math.hypot(...y)) y = perpendicular(tangent, [1, 0, 0])
    across = perpendicular(y, tangent)
    return [across, y]
  })
  surface(
    m,
    sides,
    path.length - 1,
    (u, v) => {
      const i = Math.round(v * (path.length - 1)),
        [x, y, z, r, h = r] = path[i]
      const a = r * curve(Math.cos(tau * u), sharp),
        b = h * curve(Math.sin(tau * u), sharp)
      const [p, q] = frames[i]
      return [x + p[0] * a + q[0] * b, y + p[1] * a + q[1] * b, z + p[2] * a + q[2] * b]
    },
    color,
    kind,
    true,
  )
}

// Rounded ends with finite last parallels avoid collapsed pole triangles.
export function padded(
  m: Batch,
  center: Point,
  radii: Point,
  color: number,
  kind = 23,
  sharp = 0.58,
  deform?: (point: Point, u: number, v: number, w: number) => Point,
  detail = 16,
) {
  const [x, y, z] = center,
    [a, b, c] = radii
  // Road-cabins preserve the original shape, materials, stitching and controls,
  // but rounded interior trim behind tinted glass cannot resolve every tiny
  // facet. Keep the large spans and cardinal samples; never change the full
  // inspection/cockpit mesh or other users of this tessellator.
  let rows = detail === 12 ? 6 : 10
  if (m instanceof TrimBatch && m.roadLod) {
    const span = Math.max(a, b, c)
    if (detail >= 12) {
      detail =
        span > 0.36
          ? Math.max(16, Math.round((detail * 2) / 3 / 4) * 4)
          : Math.max(8, Math.round((detail * 2) / 3 / 4) * 4)
      rows = Math.min(rows, span > 0.36 ? 8 : detail >= 16 ? 8 : detail >= 12 ? 6 : 4)
    }
  }
  const first = surface(
    m,
    detail,
    rows,
    (t, s) => {
      const angle = Math.PI * (s - 0.5) * 0.999,
        r = curve(Math.cos(angle), sharp)
      const u = r * curve(Math.cos(t * tau), sharp),
        v = curve(Math.sin(angle), sharp),
        w = r * curve(Math.sin(t * tau), sharp)
      const p: Point = [x + u * a, y + v * b, z + w * c]
      return deform ? deform(p, u, v, w) : p
    },
    color,
    kind,
    true,
  )
  for (const edge of [first, first + rows * detail])
    for (let i = 1; i < detail - 1; i++) m.idx.push(edge, edge + i, edge + i + 1)
}

// Rounded rectangle on the face of a switch or a radio. Both the recess and
// the bezel share the same contour with four intervals per corner.
export function outline(t: number, w: number, h: number, r: number): [number, number] {
  const i = Math.round(t * 20) % 20,
    quarter = Math.floor(i / 5),
    a = (quarter + (i % 5) * 0.25) * Math.PI * 0.5
  const sx = quarter === 0 || quarter === 3 ? 1 : -1,
    sy = quarter < 2 ? 1 : -1
  return [sx * (w * 0.5 - r) + r * Math.cos(a), sy * (h * 0.5 - r) + r * Math.sin(a)]
}
export function panel(
  m: Batch,
  center: Point,
  w: number,
  h: number,
  depth: number,
  r: number,
  color: number,
  kind = 23,
) {
  const [x, y, z] = center
  r = Math.min(r, w * 0.49, h * 0.49)
  const bevel = Math.min(r * 0.6, depth * 0.4, 0.005)
  const row = [
    [bevel, 0],
    [0.22 * bevel, 0.32 * bevel],
    [0, bevel],
    [0, depth],
  ]
  const n = 20
  const first = surface(
    m,
    n,
    3,
    (t, v) => {
      const [inset, d] = row[Math.round(v * 3)]
      const [dx, dy] = outline(t, w - 2 * inset, h - 2 * inset, r - inset)
      return [x + dx, y + dy, z + d]
    },
    color,
    kind,
    true,
  )
  // Flat centre independent of the highlight on the rolled edge.
  const points = Array.from(
    { length: n },
    (_, i): Point => m.pos.slice((first + i) * 3, (first + i) * 3 + 3) as Point,
  )
  for (let i = 0; i < n; i += 2) m.quad(center, points[i], points[i + 1], points[(i + 2) % n], color, kind)
}
