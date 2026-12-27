import { roads } from '../../../shared/roads'
import { pt, type Batch, type Point } from '../geometry'
import { railSpans, type Rail, type Joint } from './railPlan'
import type { Landscape } from './kit'

const steel = 88

type Edge = (x: number, y: number) => Point

// Open galvanized sheet. The two ribs, shadow trough and folded lips
// run continuously through every corner, even on the Low base mesh.
const corrugation = [
  [0.055, 0.162, 0],
  [-0.016, 0.159, 0xbecbd1],
  [-0.101, 0.096, 0x99a7b0],
  [-0.096, 0.066, 0x748392],
  [-0.016, 0.004, 0x475260],
  [-0.097, -0.062, 0x8799a6],
  [-0.101, -0.099, 0x637281],
  [-0.019, -0.158, 0x485764],
  [0.056, -0.158, 0x313d4b],
]
export function rolledRail(b: Batch, A: Edge, B: Edge, h: number, length: number) {
  for (let i = 1; i < corrugation.length; i++) {
    const [x, y] = corrugation[i - 1],
      [u, v, c] = corrugation[i]
    b.quad(A(x, h + y), B(x, h + y), B(u, h + v), A(u, h + v), c, steel, length, Math.hypot(x - u, y - v))
  }
}

export function marker(b: Batch, A: Edge, h: number, yaw: number, color: number) {
  b.box(A(-0.111, h), 0.036, 0.135, 0.327, 0x24303b, steel, yaw)
  // Two individual prismatic lenses recessed into a dark bezel.
  const m = A(-0.133, h)
  for (const d of [-1, 1]) {
    const p = (u: number, v: number): Point => [m[0] + Math.sin(yaw) * u, m[1] + v, m[2] + Math.cos(yaw) * u]
    b.quad(p(d * 0.014, -0.044), p(d * 0.136, -0.044), p(d * 0.136, 0.044), p(d * 0.014, 0.044), color, 2)
  }
}

const profile =
  (p: Joint) =>
  (x: number, y: number, z = 0) =>
    pt(p, p.y + y, x * p.scale, z)

// Low limestone plinth and satin brass rail along the open part of Mirage.
// Its inner face sits on the collision line. Keeping the entire profile
// below the palm boxes lets the stonework meet their sides at each tree.
function mirageRail(b: Batch, r: Rail, A: Edge, B: Edge) {
  const strip = (x: number, y: number, z: number, h: number, rgb: number, metal = 0) =>
    b.quad(A(x, y), B(x, y), B(z, h), A(z, h), rgb, metal, r.length, Math.hypot(z - x, h - y))
  strip(0, -0.05, 0, 0.275, 0x957866)
  strip(0, 0.275, 0.018, 0.304, 0xe0bda1)
  strip(0.018, 0.304, 0.148, 0.304, 0xc4a494)
  strip(0.148, 0.304, 0.148, -0.05, 0x70574e)
  strip(0.035, 0.654, 0.035, 0.725, 0xb99357, steel)
  strip(0.035, 0.725, 0.119, 0.725, 0xffda8c, steel)
  strip(0.119, 0.725, 0.119, 0.654, 0x7f5e3d, steel)
  strip(0.119, 0.654, 0.035, 0.654, 0x544034, steel)
  b.beam(A(0.077, 0.47), B(0.077, 0.47), 0.036, 0x625856, steel)
  function post(j: Joint, cap: boolean, light: boolean) {
    const f = profile(j)
    b.box(f(0.077, 0.514), 0.119, 0.439, 0.123, 0x493d39, steel, j.yaw)
    if (light) b.box(f(0.012, 0.588), 0.018, 0.104, 0.077, 0xffb453, 2, j.yaw)
    if (cap) b.quad(f(0, -0.05), f(0, 0.304), f(0.148, 0.304), f(0.148, -0.05), 0x957866)
  }
  if (r.post) post(r.a, r.start, r.start || r.reflector)
  if (r.end) post(r.b, true, true)
}

export function cityRail(b: Batch, r: Rail) {
  const A = profile(r.a),
    B = profile(r.b)
  if (r.ri === 14) return mirageRail(b, r, A, B)
  if (r.concrete) {
    const toe = (f: Edge) => (x: number, h: number) => f(x + 0.62, h)
    const works = r.ri !== 15
    concreteBarrier(b, toe(A), toe(B), works, r.station, r.start, r.end)
    if (r.station % 12 === 0 && r.length > 1.1) {
      b.box(A(0.472, 0.917), 0.166, 0.106, 0.381, 0x343a43, 0, r.a.yaw)
      b.box(A(0.386, 0.926), 0.012, 0.066, 0.307, works ? 0xffb023 : 0xffad52, 2, r.a.yaw)
    }
    return
  }
  const h = r.ri < 5 ? 0.557 : 0.77
  rolledRail(b, A, B, h, r.length)
  function leg(p: Joint, terminal: boolean) {
    const f = profile(p)
    b.box(f(0.091, (h + 0.124) * 0.5), 0.138, h + 0.15, 0.139, 0x475966, steel, p.yaw)
    if (terminal) {
      b.box(f(-0.015, h), 0.225, 0.353, 0.19, 0x455367, steel, p.yaw)
      b.box(f(-0.134, h), 0.018, 0.234, 0.148, 0xffcb65, 2, p.yaw)
    }
  }
  if (r.post) leg(r.a, r.start)
  if (r.end) leg(r.b, true)
  if (r.reflector && !r.start) marker(b, A, h, r.a.yaw, r.side > 0 ? 0xff5532 : 0xffce65)
  if (r.bridge) {
    b.box(A(0.124, 0.649), 0.218, 1.26, 0.234, 0x434d59, steel, r.a.yaw)
    b.beam(A(0.124, 1.177), B(0.124, 1.177), 0.169, 0x34464b, steel)
    b.beam(A(0.124, 1.303), B(0.124, 1.303), 0.081, 0x2bcada, 2)
    b.beam(A(0.124, 0.34), B(0.124, 1.157), 0.046, 0x697781, steel)
    b.beam(A(0.124, 1.157), B(0.124, 0.34), 0.046, 0x697781, steel)
  }
}

function railFace(b: Batch, r: Rail) {
  if (!r.post || r.start) return
  const a = r.a,
    A = profile(a)
  b.box(A(0.097, 0.159), 0.26, 0.073, 0.285, 0x333f47, steel, a.yaw)
  b.box(A(0.091, 0.364), 0.181, 0.327, 0.062, 0x76848e, steel, a.yaw)
  for (const s of [-1, 1]) {
    const y = 0.557 + s * 0.088
    b.quad(
      A(-0.108, y - 0.033, -0.124),
      A(-0.108, y - 0.033, 0.124),
      A(-0.108, y + 0.033, 0.124),
      A(-0.108, y + 0.033, -0.124),
      0x54626c,
      steel,
    )
    for (const z of [-0.077, 0.077]) {
      b.quad(
        A(-0.114, y - 0.017, z - 0.018),
        A(-0.114, y - 0.017, z + 0.018),
        A(-0.114, y + 0.017, z + 0.018),
        A(-0.114, y + 0.017, z - 0.018),
        0xbac5ca,
        steel,
      )
    }
  }
}

// Cast segments, low sloped toe, vertical upper wall and distinct shoulders.
// The contours and inlaid hazard bands use the same cross-section on bends.
export function concreteBarrier(
  b: Batch,
  A: Edge,
  B: Edge,
  works: boolean,
  s: number,
  start: boolean,
  end: boolean,
) {
  const yellow = works && s % 12 === 0
  const face = yellow ? 0xdaa647 : works ? 0x777572 : s % 8 === 0 ? 0x49515b : 0xb3b0a6
  const shape = [
    [-0.62, -0.19, 0],
    [-0.62, 0.21, 0x4a4d52],
    [-0.43, 0.415, 0x908f89],
    [-0.31, 0.816, face],
    [-0.267, 0.875, 0xb4b4af],
    [0.11, 0.875, 0x989c99],
    [0.16, 0.817, 0x71797d],
    [0.46, -0.19, 0x55595c],
  ]
  for (let i = 1; i < shape.length; i++) {
    const [x, y] = shape[i - 1],
      [u, v, color] = shape[i]
    b.quad(A(x, y), B(x, y), B(u, v), A(u, v), color, 88, 4, Math.hypot(u - x, v - y))
  }
  // Close exposed ends at driveways. Inset hardware stays within the span.
  for (const F of [A, B]) {
    if (F === A ? !start : !end) continue
    b.quad(F(-0.62, -0.19), F(-0.62, 0.21), F(-0.43, 0.415), F(0.46, -0.19), 0x46484a)
    b.quad(F(-0.43, 0.415), F(-0.31, 0.816), F(0.16, 0.817), F(0.46, -0.19), 0x5e6265)
    b.quad(F(-0.31, 0.816), F(-0.267, 0.875), F(0.11, 0.875), F(0.16, 0.817), 0x767b80)
  }
  function faceAt(t: number, y: number) {
    const x = -0.441 + ((y - 0.415) * 0.12) / 0.401
    const a = A(x, y),
      b = B(x, y)
    return a.map((p, i) => p + (b[i] - p) * t) as Point
  }
  const stripe = (u: number, v: number, r: number, l: number, color: number, h = 0.424, k = 0.806) =>
    b.quad(faceAt(u, h), faceAt(v, h), faceAt(r, k), faceAt(l, k), color)
  stripe(0, 0.009, 0.009, 0, 0x353a40)
  if (yellow)
    for (let i = 0; i < 6; i++)
      stripe((i + 0.032) / 6, (i + 0.49) / 6, (i + 0.93) / 6, (i + 0.472) / 6, 0x242b30)
  else for (const u of [0.174, 0.797]) stripe(u, u + 0.031, u + 0.031, u, 0x343b43, 0.667, 0.72)
}

/** Same exact stock eligibility as city.ts. Group by original 128m chunks;
 * the bounded streamer never builds/uploads these groups on Low. */
export function registerRoadsideHardware(ctx: Pick<Landscape, 'detail'>) {
  for (let ri = 0; ri < 5; ri++) {
    const road = roads[ri]
    for (let start = 0; start < road.length; start += 128) {
      const spans = railSpans(ri, start).filter((r) => r.post && !r.start)
      if (!spans.length) continue
      const p = road.at(Math.min(start + 64, road.length))
      let radius = 0
      for (const c of spans)
        for (const end of [c.a, c.b]) radius = Math.max(radius, Math.hypot(end.x - p.x, end.z - p.z) + 5.1)
      ctx.detail({
        id: 'road-metal-rail-' + ri + '-' + start,
        x: p.x,
        z: p.z,
        radius,
        minTier: 1,
        reach: 108,
        build(b) {
          for (const c of spans) railFace(b, c)
        },
      })
    }
  }
}
