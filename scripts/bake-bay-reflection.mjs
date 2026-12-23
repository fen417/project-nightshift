// Rebuild the shipped 256x128 IBL data from the author's static garage mesh.
// No game, camera, screenshots, web access or third-party textures are involved.
// Usage: node --import tsx scripts/bake-bay-reflection.mjs
import { workshopGeometry } from '../src/rendering/workshop.ts'
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
const room = workshopGeometry(),
  W = 256,
  H = 128
const origin = [0, 1.12, 0]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const minus = (a, b) => a.map((v, i) => v - b[i])
const faces = []
for (let i = 0; i < room.idx.length; i += 3) {
  const vertices = room.idx.slice(i, i + 3).map((x) => room.pos.slice(3 * x, 3 * x + 3))
  const [a, b, c] = vertices
  const e = minus(b, a),
    f = minus(c, a),
    n = cross(e, f),
    size = Math.hypot(...n)
  if (size < 0.00001) continue
  const t = minus(origin, a),
    q = cross(t, e),
    mat = room.col.slice(4 * room.idx[i], 4 * room.idx[i] + 4)
  faces.push({
    a,
    e,
    f,
    t,
    q,
    detT: dot(f, q),
    n: n.map((x) => x / size),
    mat,
    lo: a.map((_, d) => Math.min(...vertices.map((v) => v[d]))),
    hi: a.map((_, d) => Math.max(...vertices.map((v) => v[d]))),
  })
}
function build(seq) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]
  for (const q of seq)
    for (let d = 0; d < 3; d++) {
      lo[d] = Math.min(lo[d], q.lo[d])
      hi[d] = Math.max(hi[d], q.hi[d])
    }
  if (seq.length <= 8) return { lo, hi, faces: seq }
  const widths = minus(hi, lo),
    axis = widths.indexOf(Math.max(...widths)),
    mid = seq.length >> 1
  seq.sort((a, b) => a.lo[axis] + a.hi[axis] - (b.lo[axis] + b.hi[axis]))
  return { lo, hi, l: build(seq.slice(0, mid)), r: build(seq.slice(mid)) }
}
const tree = build(faces)
function trace(ray) {
  const inv = ray.map((c) => 1 / (Math.abs(c) < 1e-9 ? 1e-9 : c))
  let best = Infinity,
    hit
  function visit(n) {
    let low = 0.0001,
      high = best
    for (let d = 0; d < 3; d++) {
      let a = (n.lo[d] - origin[d]) * inv[d],
        b = (n.hi[d] - origin[d]) * inv[d]
      low = Math.max(low, Math.min(a, b))
      high = Math.min(high, Math.max(a, b))
    }
    if (low > high + 1e-6) return
    if (!n.faces) {
      visit(n.l)
      visit(n.r)
      return
    }
    for (const f of n.faces) {
      const p = cross(ray, f.f),
        det = dot(f.e, p)
      if (Math.abs(det) < 1e-8) continue
      const u = dot(f.t, p) / det,
        v = dot(ray, f.q) / det,
        r = f.detT / det
      if (u >= 0 && v >= 0 && u + v <= 1 && r > 0.001 && r < best) {
        best = r
        hit = f
      }
    }
  }
  visit(tree)
  if (!hit || origin[1] + best * ray[1] < 0) return [0.063, 0.077, 0.09]
  const [a, b, c, k] = hit.mat
  if (k === 2) return [a, b, c].map((v) => Math.min(1, v * 1.24))
  const x = best * ray[0],
    z = best * ray[2],
    h = best * ray[1] + origin[1]
  const lit = 0.29 + 0.36 * (1 - Math.exp(-Math.max(0, h) * 1.6)) + 0.13 * Math.max(0, -hit.n[1])
  const light = [0.032, 0.043, 0.057]
  if (k === 3) return [0.22, 0.34, 0.35] // average technical label, no synthetic lettering in IBL
  if (k === 4) return [0.16, 0.23, 0.31]
  const side = Math.exp(-((Math.abs(z) - 9.8) ** 2) * 0.12) * Math.exp(-((h - 2.2) ** 2) * 0.54)
  return [a, b, c].map((v, i) =>
    Math.min(1, v * lit + light[i] + side * [0.038, 0.085, 0.093][i] + 0.016 * Math.sin(x * 0.24) * v),
  )
}
const data = Buffer.alloc((W * 3 + 1) * H)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const rgb = [0, 0, 0]
    for (let k = 0; k < 4; k++) {
      const t = ((x + ((k % 2) + 0.5) / 2) / W - 0.5) * Math.PI * 2,
        h = (0.5 - (y + ((k >> 1) + 0.5) / 2) / H) * Math.PI
      const pixel = trace([Math.cos(t) * Math.cos(h), Math.sin(h), Math.sin(t) * Math.cos(h)])
      for (let c = 0; c < 3; c++) rgb[c] += pixel[c] * pixel[c]
    }
    for (let c = 0; c < 3; c++)
      data[y * (W * 3 + 1) + 1 + x * 3 + c] = Math.round(Math.sqrt(rgb[c] * 0.25) * 255)
  }
const crc = (b) => {
  let c = 0xffffffff
  for (const n of b) {
    c ^= n
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
  }
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, buf) {
  const b = Buffer.alloc(buf.length + 12)
  b.writeUInt32BE(buf.length)
  b.write(type, 4)
  buf.copy(b, 8)
  b.writeUInt32BE(crc(b.subarray(4, -4)), b.length - 4)
  return b
}
const hdr = Buffer.alloc(13)
hdr.writeUInt32BE(W)
hdr.writeUInt32BE(H, 4)
hdr[8] = 8
hdr[9] = 2
const out = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', hdr),
  chunk('IDAT', deflateSync(data)),
  chunk('IEND', Buffer.alloc(0)),
])
writeFileSync(new URL('../src/rendering/bay07-ibl.png', import.meta.url), out)
console.log({ triangles: faces.length, width: W, height: H, bytes: out.length })
