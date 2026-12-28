import { models } from '../../shared/catalog'
import profiles from '../../shared/bodyProfiles.json'
import { panelKeys } from '../../shared/graphics'
import { printSpaces, projectX, projectY, sheetSize, type Chart } from '../../shared/printSpace'
import type { ExteriorBuffers } from './exteriorData'
import type { Batch } from './geometry'

// Graphics are sampled in the existing vehicle pass. Only the vertices on
// chart boundaries need splitting. In particular there is no overlay mesh
// to fight the curved glass, disappear in reflections or hide the cockpit.
const left = 1,
  right = 2,
  hood = 3,
  roof = 4,
  front = 5,
  rear = 6,
  windshield = 7,
  backglass = 8,
  leftGlass = 9,
  rightGlass = 10,
  skip = 11
const charts = [
  'left',
  'right',
  'hood',
  'roof',
  'front',
  'rear',
  'windshield',
  'backglass',
  'leftGlass',
  'rightGlass',
] as const
export const printTag = 4
type Buffer = number[] | Float32Array
type Index = number[] | Uint16Array | Uint32Array
const clamp = (v: number) => Math.min(0.5, Math.max(-0.5, v))
function project(id: number, v: Buffer, n: Buffer, c: Buffer, uv: Buffer, ix: Index) {
  const p = profiles[models[id].shape]
  const count = v.length / 3,
    labels = new Uint8Array(count)
  const repeats: number[] = [],
    split: number[] = [],
    lookup = new Map<number, number>()
  const space = printSpaces[id]
  const remap = (offset: number, dest: number) => {
    // Remember every reference to a seam vertex beyond the 16-bit range.
    if (ix instanceof Uint16Array && dest >= 65536) split.push(offset, dest)
    else ix[offset] = dest
  }
  const stamp = (i: number, tag: number, offset: number) => {
    if (labels[i] === tag) return
    let dest = i
    if (labels[i] === 0) labels[i] = tag
    else {
      const key = i * 16 + tag
      const found = lookup.get(key)
      if (found !== undefined) {
        remap(offset, found)
        return
      }
      dest = count + repeats.length
      lookup.set(key, dest)
      repeats.push(i)
      remap(offset, dest)
    }
    if (tag === skip) {
      if (dest >= count) extraUV.push(0, 0)
      return
    }
    const zone = space[charts[tag - 1]]
    const x = projectX(zone, v[i * 3], v[i * 3 + 2]),
      y = projectY(zone, v[i * 3 + 1], v[i * 3 + 2])
    const u = printTag + (zone.left + (0.5 + clamp(x)) * zone.width) / sheetSize
    const t = printTag + 1 - (zone.top + (0.5 - clamp(y)) * zone.height) / sheetSize
    if (dest < count) {
      uv[dest * 2] = u
      uv[dest * 2 + 1] = t
    } else extraUV.push(u, t)
  }
  const extraUV: number[] = []
  for (let k = 0; k < ix.length; k += 3) {
    const i = ix[k],
      j = ix[k + 1],
      l = ix[k + 2]
    const kind = c[4 * i + 3] % 32
    if (kind !== 1 && kind !== 2 && kind !== 14) continue
    const a = 3 * i,
      b = 3 * j,
      d = 3 * l
    const x = (v[a] + v[b] + v[d]) / 3,
      y = (v[a + 1] + v[b + 1] + v[d + 1]) / 3,
      z = (v[a + 2] + v[b + 2] + v[d + 2]) / 3
    const nx = Math.abs(n[a] + n[b] + n[d]) / 3,
      ny = Math.abs(n[a + 1] + n[b + 1] + n[d + 1]) / 3,
      nz = Math.abs(n[a + 2] + n[b + 2] + n[d + 2]) / 3
    let tag = skip
    if (kind === 2) {
      // A raked screen normal can be almost vertical on a fastback.
      // Side windows and fixed quarter lights face across the car.
      tag =
        nx > nz && Math.abs(x) > 0.45
          ? x < 0
            ? leftGlass
            : rightGlass
          : z > (p.crown + p.sail) * 0.5
            ? windshield
            : backglass
    } else if (kind === 14) {
      if (z > p.screen - 0.08 && ny > 0.6 && y > p.nose - 0.08) tag = hood
    } else if (nx > 0.48 && nx >= nz && Math.abs(x) > 0.54 && y < p.belt + 0.1) tag = x < 0 ? left : right
    else if (nz > 0.46 && z > p.front_end - 0.46) tag = front
    else if (nz > 0.46 && z < -p.rear_end + 0.46) tag = rear
    else if (ny > 0.53 && z >= p.screen - 0.04 && y > p.nose - 0.12) tag = hood
    else if (ny > 0.55 && y > p.height - 0.19 && z >= p.sail - 0.09 && z < p.crown + 0.09) tag = roof
    for (let m = k; m < k + 3; m++) stamp(ix[m], tag, m)
  }
  return { repeats, extraUV, split }
}
export function wrapExterior(data: ExteriorBuffers, id: number, copies?: number[]): ExteriorBuffers {
  const { positions, colors, normals, uvs, indices } = data
  const { repeats, extraUV, split } = project(id, positions, normals, colors, uvs, indices)
  if (!repeats.length) return data
  if (copies) for (const source of repeats) copies.push(source)
  const extend = (source: Float32Array, n: number) => {
    const r = new Float32Array(source.length + repeats.length * n)
    r.set(source)
    let cursor = source.length
    for (const j of repeats) for (let k = 0; k < n; k++) r[cursor++] = source[n * j + k]
    return r
  }
  const mapped = new Float32Array(uvs.length + extraUV.length)
  mapped.set(uvs)
  mapped.set(extraUV, uvs.length)
  const output = split.length ? Uint32Array.from(indices) : indices
  for (let i = 0; i < split.length; i += 2) output[split[i]] = split[i + 1]
  return {
    positions: extend(positions, 3),
    colors: extend(colors, 4),
    normals: extend(normals, 3),
    uvs: mapped,
    indices: output,
  }
}
export function wrapProxy(batch: Batch, id: number) {
  const { pos, norm, col, uv, idx } = batch
  const { repeats, extraUV } = project(id, pos, norm, col, uv, idx)
  for (const i of repeats) {
    pos.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2])
    norm.push(norm[3 * i], norm[3 * i + 1], norm[3 * i + 2])
    col.push(col[4 * i], col[4 * i + 1], col[4 * i + 2], col[4 * i + 3])
  }
  for (const v of extraUV) uv.push(v)
}
export function printLocation(id: number, u: number, v: number) {
  const x = (u - printTag) * sheetSize,
    y = (printTag + 1 - v) * sheetSize
  for (const panel of panelKeys) {
    const c = printSpaces[id][panel]
    const s = (x - c.left) / c.width - 0.5,
      t = 0.5 - (y - c.top) / c.height
    if (Math.abs(s) <= 0.501 && Math.abs(t) <= 0.501) return { panel, x: s * 1000, y: t * 1000 }
  }
}

// The grille, badge and licence plate can sit over printable metal.
// For the two end views the editor needs the frontmost triangle at a
// pixel, not the union of paint triangles. Never run this in the race.
export function bumperMask(mesh: ExteriorBuffers, c: Chart, width: number, height: number) {
  const { positions: v, indices: ix, uvs: uv } = mesh
  const depth = new Float32Array(width * height)
  const visible = new Uint8ClampedArray(width * height * 4)
  const u = (i: number) => width * (0.5 + projectX(c, v[i], v[i + 2]))
  const t = (i: number) => height * (0.5 - projectY(c, v[i + 1], v[i + 2]))
  const z = (i: number) => -c.ux * v[i + 2]
  for (let k = 0; k < ix.length; k += 3) {
    const a = 3 * ix[k],
      b = 3 * ix[k + 1],
      d = 3 * ix[k + 2]
    const za = z(a),
      zb = z(b),
      zd = z(d)
    if (Math.max(za, zb, zd) < 1) continue
    const x0 = u(a),
      y0 = t(a),
      x1 = u(b),
      y1 = t(b),
      x2 = u(d),
      y2 = t(d)
    const dx = x1 - x0,
      dy = y1 - y0,
      ex = x2 - x0,
      ey = y2 - y0
    const area = dx * ey - dy * ex
    if (Math.abs(area) < 1e-6) continue
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))),
      maxX = Math.min(width, Math.ceil(Math.max(x0, x1, x2)))
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))),
      maxY = Math.min(height, Math.ceil(Math.max(y0, y1, y2)))
    const i = ix[k] * 2,
      px = (uv[i] - printTag) * sheetSize,
      py = (printTag + 1 - uv[i + 1]) * sheetSize
    const paint = px >= c.left && px <= c.left + c.width && py >= c.top && py <= c.top + c.height
    for (let row = minY; row < maxY; row++)
      for (let col = minX; col < maxX; col++) {
        const x = col + 0.5 - x0,
          y = row + 0.5 - y0
        const m = (x * ey - y * ex) / area,
          n = (y * dx - x * dy) / area
        if (m < 0 || n < 0 || m + n > 1) continue
        const at = row * width + col,
          dist = za + (zb - za) * m + (zd - za) * n
        if (dist <= depth[at]) continue
        depth[at] = dist
        visible[4 * at + 3] = paint ? 255 : 0
      }
  }
  return visible
}
