import { ToHalfFloat } from '@babylonjs/core/Misc/halfFloat'
export type Point = [number, number, number]
export const plus = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const palette = Uint16Array.from({ length: 256 }, (_, i) => ToHalfFloat(i / 255))
const tags = Uint16Array.from({ length: 256 }, (_, i) => ToHalfFloat(i))

// Pack only world meshes. UVs also carry metre coordinates, so keep their
// precision at the outer edge of the city. Road stations and detail tags can exceed 2048 and
// must not be rounded to a half float.
export function packedNormals(normals: number[]) {
  const buf = new Int8Array((normals.length / 3) * 4)
  for (let i = 0, j = 0; i < normals.length; i += 3, j += 4) {
    buf[j] = Math.round(normals[i] * 127)
    buf[j + 1] = Math.round(normals[i + 1] * 127)
    buf[j + 2] = Math.round(normals[i + 2] * 127)
  }
  return buf
}
export function packedPalette(colors: number[]) {
  const buf = new Uint16Array(colors.length)
  for (let i = 0; i < colors.length; i += 4) {
    const tag = colors[i + 3]
    for (let j = i; j < i + 3; j++) {
      const value = colors[j]
      buf[j] = palette[Math.round(value * 255)] ?? ToHalfFloat(value)
    }
    buf[i + 3] = tags[tag] ?? ToHalfFloat(tag)
  }
  return buf
}
// Pure vertex builder shared with scenery workers. The worker never
// imports Babylon's scene, mesh, engine or the city/road graph.
export class SurfaceBatch {
  pos: number[] = []
  col: number[] = []
  norm: number[] = []
  uv: number[] = []
  idx: number[] = []
  quad(a: Point, b: Point, c: Point, d: Point, color: number, k = 0, w = 1, h = 1, u = 0, v = 0) {
    const i = this.pos.length / 3
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      l = d[0] - a[0],
      m = d[1] - a[1],
      n = d[2] - a[2]
    const nx = y * n - z * m,
      ny = z * l - x * n,
      nz = x * m - y * l,
      len = Math.hypot(nx, ny, nz) || 1
    // Emit the very same four vertices in authored order. Avoid a temporary
    // point array, spread calls and repeating the identical normal/colour
    // calculation for every corner of millions of static world vertices.
    const r = ((color >> 16) & 255) / 255,
      g = ((color >> 8) & 255) / 255,
      blue = (color & 255) / 255
    const px = nx / len,
      py = ny / len,
      pz = nz / len
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2])
    this.norm.push(px, py, pz, px, py, pz, px, py, pz, px, py, pz)
    this.col.push(r, g, blue, k, r, g, blue, k, r, g, blue, k, r, g, blue, k)
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
    this.uv.push(u, v, u + w, v, u + w, v + h, u, v + h)
  }
  beam(a: Point, b: Point, r: number, color: number, k = 0) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      l = Math.hypot(x, y, z) || 1,
      n = Math.hypot(x, z)
    const p: Point = n > 0 ? [(r * z) / n, 0, (-r * x) / n] : [r, 0, 0],
      q: Point = [(y * p[2]) / l, (z * p[0] - x * p[2]) / l, (-y * p[0]) / l]
    const t = [p, q, p.map((v) => -v) as Point, q.map((v) => -v) as Point]
    for (let i = 0; i < 4; i++) {
      const u = t[i],
        v = t[(i + 1) % 4]
      this.quad(plus(a, u), plus(b, u), plus(b, v), plus(a, v), color, k)
    }
  }
}
