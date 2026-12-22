import { ground, offset } from '../../../shared/roads'
import { Front } from '../frontage'
import { parkedCar } from '../trafficShell'
import { Print } from '../prints'
import type { Batch, Point } from '../geometry'
import type { CityPlot } from './urbanDetail'

const iron = 0x293d42,
  pewter = 0xa1a4a0,
  amber = 0xe2b075
const edge = (a: Front, from: Point, to: Point, r: number, c: number) =>
  a.b.beam(a.at(...from), a.at(...to), r, c)
function tag(b: Batch, first: number, x: number, y: number) {
  for (let i = first; i < b.uv.length; i += 2) {
    b.uv[i] = x
    b.uv[i + 1] = y
    b.col[i * 2 + 3] = 70
  }
}
// Polygonal surfaces of revolution; one muted silhouette, not a billboard facing a driver.
function oval(a: Front, cx: number, h: number, cz: number, rx: number, ry: number, rz: number, c: number) {
  const pos = (t: number, k: number): Point =>
    a.at(
      cx + rx * Math.sin((t * Math.PI) / 4) * Math.cos((k * Math.PI) / 4),
      h + ry * Math.cos((t * Math.PI) / 4),
      cz + rz * Math.sin((t * Math.PI) / 4) * Math.sin((k * Math.PI) / 4),
    )
  // Do not emit completely degenerate quads at the poles; cap each pole with triangles in a four-vertex face.
  for (let t = 1; t <= 2; t++)
    for (let k = 0; k < 8; k++) a.b.quad(pos(t, k), pos(t, k + 1), pos(t + 1, k + 1), pos(t + 1, k), c)
  for (const t of [1, 3])
    for (let k = 0; k < 8; k += 2)
      a.b.quad(pos(t, k), pos(t, k + 1), pos(t, k + 2), a.at(cx, h + (t === 1 ? ry : -ry), cz), c)
}
function guest(a: Front, x: number, z: number, coat: number, sit = false) {
  const shift = sit ? -0.46 : 0,
    side = coat % 2 ? 1 : -1
  oval(a, x, 1.64 + shift, z, 0.123, 0.157, 0.13, 0x94745c)
  oval(a, x, 1.74 + shift, z + 0.026, 0.133, 0.081, 0.132, 0x333631)
  oval(a, x, 1.16 + shift, z, 0.232, 0.355, 0.144, coat)
  for (const d of [-1, 1]) {
    const leg = x + d * 0.105
    const knee = [leg, 0.53, sit ? z - 0.34 : z - 0.03] as Point
    edge(a, [leg, 0.91 + shift, z], knee, 0.086, 0x363944)
    edge(a, knee, [leg, 0.15, sit ? z - 0.35 : z + d * 0.073], 0.068, 0x363944)
    a.box(leg, 0.083, sit ? z - 0.4 : z - 0.05 + d * 0.073, 0.15, 0.13, 0.24, 0x272927)
    const elbow = [x + d * 0.253, 1.07 + shift, z - 0.034] as Point
    edge(a, [x + d * 0.17, 1.38 + shift, z], elbow, 0.077, coat)
    const hand = [x + d * 0.2, 0.96 + shift, z - (side === d ? 0.2 : 0.06)] as Point
    edge(a, elbow, hand, 0.066, coat)
    oval(a, hand[0], hand[1] - 0.04, hand[2], 0.052, 0.077, 0.047, 0x92785d)
  }
}
function bicycle(a: Front, x: number, z: number, stepThrough: boolean) {
  const y = 0.32,
    r = 0.311,
    roadY = 0.156,
    red = stepThrough ? 0x9a6853 : 0x438379
  const point = (cx: number, t: number, rad: number, depth: number): Point =>
    a.at(x + cx + rad * Math.cos((t * Math.PI) / 8), y + roadY + rad * Math.sin((t * Math.PI) / 8), z + depth)
  for (const cx of [-0.58, 0.58]) {
    for (let i = 0; i < 16; i++) {
      const from = point(cx, i, r, 0),
        to = point(cx, i + 1, r, 0)
      a.b.beam(from, to, 0.031, 0x272c31)
      if (i % 2 === 0) a.b.beam(a.at(x + cx, y + roadY, z), point(cx, i, r - 0.02, 0), 0.009, pewter)
    }
    a.box(x + cx, y + roadY, z, 0.072, 0.072, 0.14, iron)
  }
  // Trapezoid/step-through frames share the grounded wheels but differ at the top tube.
  const nodes: Point[] = [
    [x - 0.58, y + roadY, z],
    [x - 0.19, 0.99, z],
    [x - 0.02, 0.58, z],
    [x + 0.29, stepThrough ? 0.76 : 1.07, z],
    [x + 0.58, y + roadY, z],
  ]
  for (const [a0, a1] of [
    [0, 1],
    [0, 2],
    [1, 2],
    [1, 3],
    [2, 3],
    [3, 4],
  ])
    edge(a, nodes[a0], nodes[a1], 0.029, red)
  a.box(x - 0.2, 1.07, z, 0.23, 0.074, 0.145, iron)
  edge(a, nodes[3], [x + 0.32, 1.17, z], 0.024, zincColor)
  a.box(x + 0.32, 1.18, z, 0.06, 0.054, 0.4, zincColor)
  edge(a, [x - 0.11, 0.61, z + 0.05], [x - 0.15, 0.22, z + 0.17], 0.018, iron)
}
const zincColor = 0x85949a
function cycleRack(a: Front, p: CityPlot) {
  const x = -p.side * p.width * (p.kind === 'arcade' ? 0.201 : 0.4),
    z = p.kind === 'arcade' ? -1.42 : -1.82
  for (let j = 0; j < 2; j++) {
    const bx = x + (j - 0.5) * 0.5
    for (const d of [-0.19, 0.19]) a.box(bx, 0.49, z + d, 0.075, 0.71, 0.075, zincColor)
    a.box(bx, 0.84, z, 0.075, 0.084, 0.45, zincColor)
  }
  bicycle(a, x, z + 0.16, p.station % 48 === 0)
}
function deliveryCart(a: Front, p: CityPlot) {
  const x = -p.side * p.width * 0.39,
    z = -1.42
  a.box(x, 0.31, z, 0.94, 0.12, 0.63, 0x4b5352)
  for (const dx of [-0.31, 0.31])
    for (const dz of [-0.2, 0.2]) a.box(x + dx, 0.21, z + dz, 0.12, 0.16, 0.14, iron)
  for (const dx of [-0.34, 0.34])
    edge(a, [x + dx, 0.38, z + 0.24], [x + dx, 1.09, z + 0.34], 0.036, zincColor)
  a.box(x, 1.1, z + 0.34, 0.75, 0.063, 0.071, zincColor)
  for (let j = 0; j < 2; j++) {
    a.box(x - 0.048, 0.52 + j * 0.28, z, 0.69, 0.26, 0.47, j ? 0x8f7553 : 0x96725b)
    a.box(x - 0.056, 0.652 + j * 0.28, z, 0.1, 0.012, 0.48, 0xcbba92)
    a.panel(x - 0.22, 0.52 + j * 0.28, z - 0.243, 0.13, 0.073, 0xbeb69e)
  }
}
function lift(a: Front, p: CityPlot) {
  const x = p.width * 0.371,
    z = -1.01,
    base = 18.37
  // The opaque shaft back, screen-printed floor arrows and spaced steel frame are static.
  a.panel(x, base + 4.41, -0.33, 2.95, 9.04, 0x203745, 22)
  for (const d of [-1, 1]) {
    a.box(x + d * 1.52, base + 4.45, z, 0.13, 9.22, 1.5, 0x46585e)
    a.box(x + d * 1.31, base + 4.35, z + 0.51, 0.058, 9.08, 0.081, pewter)
  }
  for (const h of [0, 3.24, 6.48, 9.02]) a.box(x, base + h, z - 0.42, 3.04, 0.103, 0.32, 0x526065)
  const ph = (p.road * 19 + p.station * 0.11) % 6
  const first = a.b.uv.length
  a.box(x, base + 0.11, z, 2.72, 0.18, 0.96, iron)
  a.box(x, base + 2.18, z, 2.73, 0.13, 0.96, iron)
  for (const d of [-1, 1]) a.box(x + d * 1.29, base + 1.16, z - 0.39, 0.064, 2.05, 0.11, bronzeColor)
  tag(a.b, first, ph, 16384)
  const light = a.b.uv.length
  a.box(x, base + 2.08, z - 0.26, 2.38, 0.061, 0.35, 0xedce98)
  tag(a.b, light, ph, 16386)
}
const bronzeColor = 0x92784f
function ventilator(a: Front, p: CityPlot) {
  const x = p.kind === 'frontage' ? p.width * 0.36 : -p.width * 0.255
  const top = p.kind === 'loft' ? 17.11 : p.height + 0.425,
    z = p.kind === 'loft' ? 21.61 : 11.6
  // Beside the existing machinery, entirely supported on its own plinth.
  const fx = p.kind === 'loft' ? x + 2.24 : x,
    fz = p.kind === 'loft' ? z : z + 4.17,
    r = 0.67
  a.box(fx, top + 0.32, fz, 1.63, 0.64, 1.63, 0x61716d)
  a.box(fx, top + 0.662, fz, 1.47, 0.066, 1.47, 0x253537)
  const center = a.at(fx, top + 0.75, fz),
    first = a.b.uv.length
  for (let i = 0; i < 5; i++) {
    const vx = (t: number, rad: number) => a.at(fx + Math.cos(t) * rad, top + 0.735, fz + Math.sin(t) * rad)
    const t = (i * 2 * Math.PI) / 5
    a.b.quad(vx(t, 0.12), vx(t + 0.22, r), vx(t + 0.85, r - 0.082), vx(t + 0.51, 0.115), 0x899391)
  }
  tag(a.b, first, center[0], center[2] - 16384)
  a.box(fx, top + 0.759, fz, 0.24, 0.09, 0.24, 0x504f4b)
  for (const dx of [-0.44, -0.22, 0, 0.22, 0.44])
    a.box(fx + dx, top + 0.86, fz, 0.031, 0.035, 1.36, zincColor)
}
function ticketBoard(a: Front, p: CityPlot) {
  const x = p.side * p.width * 0.3,
    h = 4.75,
    z = -0.71
  a.box(x, h, z, 2.36, 0.91, 0.17, 0x273b40)
  a.label(x, h + 0.25, z - 0.098, 2.12, 0.21, Print.North, 16)
  for (let i = 0; i < 3; i++) {
    const first = a.b.uv.length
    a.panel(x - 0.72 + i * 0.69, h - 0.1, z - 0.118, 0.43, 0.13, i === 1 ? 0xa9c8b9 : amber, 2)
    tag(a.b, first, (p.station % 119) * 0.027, 8192 + i)
  }
}
function parkedDeck(a: Front, p: CityPlot) {
  // Place on the near edge of the existing garage deck, in its marked bays and behind its guard-wall.
  const pose = offset(a.p, -p.side * p.width * 0.225, 4.78)
  pose.yaw += (Math.PI / 2) * p.side
  const first = a.b.pos.length
  const models = [3, 1, 8, 9],
    paint = [0x826a66, 0x526b79, 0x697e75, 0xa19b8c]
  const id = (p.road + p.station / 24 + (p.side > 0 ? 1 : 0)) % 4
  parkedCar(a.b, pose, models[id], paint[id])
  const deck = 0.32 + 3.41 + 0.47 / 2,
    dy = a.y + deck - ground(pose.x, pose.z) - 0.122
  for (let i = first + 1; i < a.b.pos.length; i += 3) a.b.pos[i] += dy
}
// Side-on courier bike. The stand and both wheels rest on the same slab,
// even on parking entrances that follow the slope of a cross street.
function courier(a: Front, p: CityPlot) {
  const x = p.side * p.width * 0.14,
    z = -1.937
  const paint = (p.station / 24 + p.road) % 2 === 0 ? 0xa74630 : 0x285975
  const b = new Front(a.b, offset(a.p, x, z), a.y + 0.291)
  b.box(0, -0.582, 0, 3.69, 1.164, 1.37, 0x5d6769)
  for (const d of [-1, 1]) {
    b.box(1.708 * d, 0.014, 0, 0.078, 0.023, 1.14, 0xf2b060)
    const at = (j: number, r: number, side: number): Point =>
      b.at(0.716 * d + r * Math.cos((j * Math.PI) / 8), 0.315 + r * Math.sin((j * Math.PI) / 8), side)
    const center = b.at(0.716 * d, 0.315, 0)
    for (let j = 0; j < 16; j++) {
      b.b.quad(
        at(j, 0.317, -0.092),
        at(j + 1, 0.317, -0.092),
        at(j + 1, 0.317, 0.092),
        at(j, 0.317, 0.092),
        0x23252b,
      )
      for (const h of [-0.092, 0.092])
        b.b.quad(at(j, 0.317, h), at(j + 1, 0.317, h), at(j + 1, 0.219, h), at(j, 0.219, h), 0x292b30)
      if (j % 2 === 0) b.b.beam(center, at(j, 0.231, -0.034), 0.023, pewter, 88)
    }
    for (const dz of [-0.117, 0.117])
      edge(b, [d * 0.716, 0.315, dz], [d > 0 ? 0.41 : 0.059, d > 0 ? 1.011 : 0.362, dz], 0.036, pewter)
    b.box(d * 0.716, 0.315, 0, 0.15, 0.15, 0.33, steelHub, 88)
  }
  edge(b, [-0.651, 0.583, 0], [0.31, 0.68, 0], 0.097, iron)
  edge(b, [-0.074, 0.413, 0], [-0.176, 0, 0.308], 0.026, iron)
  b.box(-0.059, 0.441, 0, 0.472, 0.334, 0.357, 0x59564e, 88)
  for (let j = 0; j < 4; j++) b.box(-0.058, 0.359 + 0.052 * j, 0, 0.486, 0.026, 0.397, pewter, 88)
  oval(b, 0.174, 0.786, 0, 0.313, 0.196, 0.214, paint)
  b.box(-0.292, 0.744, 0, 0.549, 0.138, 0.361, 0x322f30)
  b.box(-0.636, 0.787, 0, 0.223, 0.161, 0.332, paint)
  b.box(-0.747, 0.81, 0, 0.033, 0.074, 0.261, 0xb34834, 2)
  b.box(-0.71, 1.043, 0, 0.416, 0.363, 0.387, 0x363f45)
  b.box(-0.71, 1.153, 0, 0.422, 0.048, 0.398, amber)
  edge(b, [0.402, 1.029, -0.343], [0.402, 1.029, 0.343], 0.032, iron)
  b.box(0.531, 0.89, 0, 0.195, 0.215, 0.207, paint)
  b.box(0.631, 0.89, 0, 0.037, 0.167, 0.155, 0xa59f84)
  edge(b, [-0.62, 0.41, -0.19], [0.096, 0.23, -0.19], 0.072, pewter)
  // Pay-and-display head and receipt slot clear the handlebars.
  b.box(1.419, 0.714, 0, 0.094, 1.428, 0.113, steelHub, 88)
  b.box(1.419, 1.312, 0, 0.344, 0.676, 0.239, 0x607a84, 88)
  b.panel(1.419, 1.461, -0.129, 0.246, 0.157, 0x778f8a, 2)
  b.panel(1.419, 1.164, -0.132, 0.194, 0.041, iron)
  b.box(1.419, 1.641, 0, 0.37, 0.093, 0.331, iron, 88)
}
const steelHub = 0x728185
export function cityLife(a: Front, p: CityPlot, tier: 1 | 2 | 3) {
  if (tier === 2) {
    if (p.kind === 'parkade') parkedDeck(a, p)
    if (p.kind === 'terminal') {
      ticketBoard(a, p)
      guest(new Front(a.b, a.p, a.y + 0.328), -p.side * p.width * 0.25, -1.12, 0x5d6259, true)
    }
    if (p.kind === 'hotel') lift(a, p)
  }
  if (tier === 3) {
    const j = p.station / 24
    if (p.kind === 'parkade') courier(a, p)
    if (p.kind === 'studio' || p.kind === 'arcade') {
      const z = p.kind === 'arcade' ? -1.42 : -1.82
      const u = -p.side * p.width * (p.kind === 'arcade' ? 0.201 : 0.4)
      const h = p.kind === 'arcade' ? 0.322 : 0.22
      if (p.kind === 'studio') a.box(u, -0.21, z, 2.17, 0.86, 0.71, 0x535759)
      cycleRack(new Front(a.b, a.p, a.y + h - 0.134), p)
    }
    if (p.kind === 'loft') {
      deliveryCart(a, p)
      ventilator(a, p)
    }
    if (p.kind === 'bazaar' && j % 2 === 0) deliveryCart(a, { ...p, width: 0 })
    if (p.kind === 'hotel') guest(a, p.side * 3.95, -1.63, 0x3e4a56)
    if (p.kind === 'frontage' && j % 2 === 0) ventilator(a, p)
    if (p.kind === 'frontage' && (j + p.road + (p.side > 0 ? 1 : 0)) % 3 === 1)
      guest(new Front(a.b, a.p, a.y + 0.57), p.width * (p.side > 0 ? 0.245 : -0.245), -0.5, 0x65544a)
  }
}
