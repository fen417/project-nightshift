import { curbs, facilityAt, yardAt } from '../../../shared/curbs'
import { sidewalkOffset } from '../../../shared/sidewalks'
import { ground, roads } from '../../../shared/roads'
import { pt, type Batch, type Point } from '../geometry'
import type { Landscape } from './kit'

type Span = (typeof curbs)[number][number]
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

export function cityRail(b: Batch, ri: number, c: Span) {
  const { a, b: end, side, start } = c
  const left = sidewalkOffset(ri, start, side),
    right = sidewalkOffset(ri, c.end, side)
  const y = ground(a.x, a.z),
    finish = ground(end.x, end.z)
  const A: Edge = (x, h) => pt(a, y + h, (left + x) * side)
  const B: Edge = (x, h) => pt(end, finish + h, (right + x) * side)
  rolledRail(b, A, B, 0.557, c.end - start)
  if (start % 4 === 0) b.box(A(0.091, 0.343), 0.138, 0.71, 0.139, 0x475966, steel, a.yaw)
  if (start % 8 === 0) marker(b, A, 0.557, a.yaw, side > 0 ? 0xff5532 : 0xffce65)
}

function railFace(b: Batch, ri: number, c: Span) {
  if (c.start % 4 !== 0) return
  const { a, side } = c
  const left = sidewalkOffset(ri, c.start, side),
    base = ground(a.x, a.z)
  const A = (x: number, y: number, z = 0) => pt(a, base + y, (left + x) * side, z)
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
export function concreteBarrier(b: Batch, A: Edge, B: Edge, works: boolean, s: number) {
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
    const road = roads[ri],
      groups = new Map<number, Span[]>()
    for (const c of curbs[ri]) {
      if (facilityAt(ri, c.start, c.side) || yardAt(ri, c.start, c.side)) continue
      const key = Math.floor(c.start / 128) * 128
      let spans = groups.get(key)
      if (!spans) groups.set(key, (spans = []))
      spans.push(c)
    }
    for (const [start, spans] of groups) {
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
          for (const c of spans) railFace(b, ri, c)
        },
      })
    }
  }
}
