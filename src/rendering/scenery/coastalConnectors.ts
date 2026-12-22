import { roads, type Pose } from '../../../shared/roads'
import { Front } from '../frontage'
import type { Point } from '../geometry'
import { terrainPoint } from '../streetscape'
import { Print } from '../prints'
import { duct, rail, steel, type Landscape } from './kit'

const coast = 0xd1bda4,
  brassDark = 0x8b7159,
  dusk = 0x624853,
  salt = 0x97aaa6,
  cyan = 0x88cab9,
  lamp = 0xffc489
// S is route chainage, lateral is the clearance from the original pavement.
// Front +z faces away from the road. Positions purposely avoid shop pads,
// shoulders, junctions, existing crane feet, and the boarding/wheel plots.
type Use =
  'gate' | 'shuttle' | 'pumphouse' | 'lookout' | 'tides' | 'spillway' | 'news' | 'power' | 'tally' | 'straps'
export const littoralStops: readonly [number, number, -1 | 1, number, Use][] = [
  [14, 68, 1, 16.8, 'gate'],
  [14, 171, -1, 18.7, 'shuttle'],
  [14, 298, -1, 17.9, 'pumphouse'],
  [14, 2106, 1, 17.6, 'lookout'],
  [14, 2253, -1, 16.9, 'tides'],
  [14, 2398, -1, 19.4, 'spillway'],
  [14, 2536, 1, 18.7, 'news'],
  [12, 264, -1, 9.4, 'power'],
  [12, 432, 1, 9.6, 'tally'],
  [12, 504, 1, 9.5, 'straps'],
]
const rib = (a: Front, p: Point, q: Point, r: number, col: number, k = 0) =>
  a.b.beam(a.at(...p), a.at(...q), r, col, k)
function pad(a: Front, w: number, d: number, col = coast) {
  // On roads outside the tessellated pavement the visible floor is the terrain
  // mesh, not the road-height spline. Embed all four footings into the bank.
  const R = (x: number, z: number, top: boolean): Point => {
    const p = a.at(x, 0, z)
    p[1] = top ? a.y + 0.22 : terrainPoint(p[0], p[2]) - 1.7
    return p
  }
  const corners = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ]
  const ring = (j: number, h: boolean) => R(corners[j % 4][0], corners[j % 4][1], h)
  a.b.quad(ring(0, true), ring(1, true), ring(2, true), ring(3, true), col, 10, w, d)
  for (let j = 0; j < 4; j++)
    a.b.quad(ring(j, false), ring(j + 1, false), ring(j + 1, true), ring(j, true), col, 23)
}
function gate(a: Front) {
  pad(a, 8.9, 4.2)
  for (let j = 0; j < 4; j++) {
    const x = -2.9 + j * 0.67,
      h = 8.05 - j * 1.36
    a.box(x, 0.22 + h / 2, 0.31, 0.65, h, 1.48, j % 2 ? dusk : coast)
    a.box(x, h / 2 + 0.41, -0.48, 0.13, h - 0.51, 0.12, j % 2 ? 0xdd9779 : cyan, 2)
  }
  a.box(0.99, 2.96, -0.23, 4.5, 1.68, 0.63, dusk)
  a.label(0.99, 2.96, -0.57, 4.16, 1.34, Print.Pier, 16)
  a.box(2.69, 1.27, -0.12, 0.25, 2.1, 0.42, brassDark)
  for (const s of [-1, 1]) a.box(1.03, 2.96 + s * 0.93, -0.18, 4.84, 0.18, 0.71, brassDark)
}
function bench(a: Front, x: number, z: number) {
  for (const s of [-1, 1]) a.box(x + s * 0.94, 0.51, z, 0.17, 0.6, 0.58, steel)
  for (const v of [-0.19, 0, 0.19]) a.box(x, 0.82, z + v, 2.65, 0.1, 0.167, 0x9f7154)
}
function shuttle(a: Front) {
  pad(a, 9.9, 4.8, 0xaa9d8e)
  for (const x of [-3.55, 3.55]) {
    a.box(x, 1.97, 0.41, 0.2, 3.51, 0.24, brassDark)
    rib(a, [x, 2.97, 0.43], [x, 3.49, -1.74], 0.1, rail)
  }
  a.box(0, 3.71, -0.07, 9.24, 0.33, 4.12, dusk)
  a.panel(0, 3.71, -2.16, 8.64, 0.088, 0xf4aa97, 2)
  a.box(-1.23, 1.86, 0.92, 4.34, 2.37, 0.15, 0x558079, 20)
  for (let i = 0; i < 6; i++) a.box(-3.27 + i * 0.81, 1.89, 0.79, 0.076, 2.33, 0.12, brassDark)
  bench(a, -1.38, 0.13)
  a.box(3.17, 1.93, 0.82, 0.81, 2.77, 0.32, steel)
  a.panel(3.17, 2.16, 0.637, 0.61, 1.27, 0xd1ba99)
  for (let i = 0; i < 6; i++) a.panel(3.17, 1.78 + i * 0.13, 0.619, i % 2 ? 0.4 : 0.48, 0.032, 0x556963)
  a.box(0, 3.51, 0.01, 5.77, 0.072, 0.17, lamp, 2)
}
function louver(a: Front, x: number, y: number, z: number, w: number, h: number) {
  a.box(x, y, z, w, h, 0.24, 0x3a4445)
  for (let i = 0; i < 7; i++) a.box(x, y + (h * (i - 3)) / 8, z - 0.18, w - 0.19, 0.1, 0.2, 0x78817a)
}
function pump(a: Front) {
  pad(a, 9.8, 5.6, 0x8b8982)
  a.box(-1.4, 1.94, 0.17, 5.6, 3.44, 3.85, 0xaf9285, 23)
  a.box(-1.4, 3.82, 0.11, 5.96, 0.35, 4.38, dusk)
  louver(a, -1.34, 1.91, -1.81, 3.59, 2.18)
  for (let j = 0; j < 2; j++) {
    const z = -0.21 + j * 1.04,
      x = 2.9 + j * 0.57
    duct(a.b, a.at(1.43, 2.16, z), a.at(x, 2.16, z), 0.23, 0x688178, 9)
    duct(a.b, a.at(x, 2.15, z), a.at(x, 0.22, z), 0.23, 0x688178, 9)
    duct(a.b, a.at(2.22, 2.16, z), a.at(2.39, 2.16, z), 0.32, 0xadaa8c, 9)
  }
}
function lookout(a: Front) {
  pad(a, 14.2, 5.2, 0xa59d89)
  for (let j = -3; j <= 3; j++) a.box(2.12 * j, 0.93, 2.18, 0.14, 1.42, 0.17, brassDark)
  a.box(0, 1.55, 2.18, 12.9, 0.15, 0.13, rail)
  for (let j = -3; j <= 3; j++) a.box(2.12 * j, 0.82, 2.18, 1.94, 0.89, 0.087, 0x54706f, 20)
  bench(a, -4.12, -0.32)
  for (const x of [1.49, 4.04]) {
    a.box(x, 1.02, 0.62, 0.31, 1.61, 0.34, brassDark)
    duct(a.b, a.at(x, 1.66, 0.14), a.at(x, 1.84, 1.34), 0.19, salt, 9)
    duct(a.b, a.at(x, 1.83, 1.27), a.at(x, 1.86, 1.48), 0.25, steel, 9)
  }
}
function tides(a: Front) {
  pad(a, 7.3, 3.7)
  a.box(0, 1.31, 0.36, 5.56, 2.18, 0.48, 0xbda08d, 23)
  a.box(0, 2.49, 0.29, 5.83, 0.21, 0.76, brassDark)
  a.panel(0.7, 1.37, 0.096, 3.2, 1.61, 0x3e615e)
  // Four original tide curves, not a map waypoint or interactive mission sign.
  for (let j = 0; j < 3; j++)
    for (let n = 0; n < 10; n++) {
      const p = (v: number): Point => [
        -0.66 + v * 0.27,
        1.03 + j * 0.3 + 0.12 * Math.sin(v * 0.68 + j),
        0.072,
      ]
      rib(a, p(n), p(n + 1), 0.023, j === 1 ? 0xe2b579 : 0xaac9b6)
    }
  for (let j = 0; j < 4; j++) a.panel(-1.71, 1.11 + j * 0.18, 0.082, 1.0 - j * 0.12, 0.072, brassDark)
  a.box(-1.14, 2.02, -0.14, 1.26, 0.13, 0.25, lamp, 2)
}
function spillway(a: Front) {
  pad(a, 15.9, 5.4, 0x8d897f)
  // Stepped headwall with two culvert openings in relief and vertical trash
  // screens; the driving surface and real rain response remain continuous.
  a.box(0, 1.57, 0.65, 9.6, 2.7, 2.1, 0xa69e90, 23)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      a.box(s * (5.1 + j * 0.79), 1.36 - j * 0.22, 0.97, 0.82, 2.27 - j * 0.44, 2.68, 0x969a91, 23)
    a.panel(s * 2.28, 1.43, -0.43, 3.62, 1.81, 0x414b48)
    for (let j = -4; j <= 4; j++) a.box(s * 2.28 + j * 0.36, 1.46, -0.55, 0.082, 1.81, 0.16, rail)
  }
  a.box(0, 2.99, 0.53, 9.83, 0.19, 2.52, 0xc3b4a2)
}
function news(a: Front) {
  pad(a, 8.2, 4.83, 0xaca18f)
  a.box(0, 1.71, 0.18, 5.1, 2.95, 3.24, 0xa27568, 23)
  a.box(0, 3.37, 0.02, 5.64, 0.39, 4.0, 0x4e6666)
  a.panel(0, 1.86, -1.47, 3.82, 1.55, 0x3d5356, 20)
  a.box(0, 1.15, -1.64, 4.24, 0.17, 0.65, brassDark)
  a.box(0, 2.88, -1.93, 4.88, 0.17, 1.18, coast)
  a.panel(0, 2.82, -2.54, 4.53, 0.069, cyan, 2)
  for (let j = -2; j <= 2; j++) {
    a.box(j * 0.64, 1.41, -1.67, 0.49, 0.38, 0.18, j % 2 ? 0xb6a27f : 0x899e96)
    a.panel(j * 0.64, 1.45, -1.772, 0.34, 0.059, 0x525b58)
  }
}
function yard(a: Front, kind: 'power' | 'tally' | 'straps') {
  pad(a, kind === 'tally' ? 4.8 : 4.2, 2.93, 0x877f73)
  if (kind === 'power') {
    a.box(0, 1.19, 0.2, 3.31, 1.91, 1.43, 0x6b8580, 11)
    a.box(0, 2.21, 0.13, 3.69, 0.19, 1.68, 0x949082)
    for (let i = -1; i <= 1; i++) {
      a.box(i * 0.94, 1.27, -0.56, 0.65, 1.05, 0.19, steel)
      duct(a.b, a.at(i * 0.94, 0.98, -0.68), a.at(i * 0.94, 0.95, -0.95), 0.14, i ? 0xca9b62 : 0x9e685a, 8)
      rib(a, [i * 0.94, 0.95, -0.88], [i * 0.94 + 0.19, 0.35, -1.05], 0.058, 0x4d514e)
    }
  } else if (kind === 'tally') {
    a.box(0, 1.6, 0.23, 3.37, 2.74, 1.75, 0xa49579, 11)
    a.box(0, 3.03, -0.04, 3.77, 0.19, 2.61, steel)
    a.panel(0, 1.92, -0.677, 2.55, 1.03, 0x83aa9f, 20)
    a.box(0.45, 1.93, -0.72, 0.079, 1.0, 0.08, steel)
    a.box(0, 1.36, -0.81, 2.86, 0.1, 0.34, rail)
    a.panel(-1.06, 2.66, -0.679, 0.47, 0.18, lamp, 2)
  } else {
    for (const x of [-1.6, 1.6]) a.box(x, 0.95, 0.23, 0.21, 1.49, 0.73, oxide)
    for (let k = 0; k < 3; k++) {
      const x = -1.04 + k * 1.03
      duct(a.b, a.at(x - 0.34, 1.08, 0.24), a.at(x + 0.34, 1.08, 0.24), 0.41, 0x81735b, 9)
      for (const side of [-1, 1])
        duct(a.b, a.at(x + side * 0.34, 1.08, 0.24), a.at(x + side * 0.4, 1.08, 0.24), 0.58, rail, 9)
    }
    duct(a.b, a.at(-1.61, 1.08, 0.24), a.at(1.61, 1.08, 0.24), 0.082, steel, 7)
  }
}
const oxide = 0x88664e
export function registerLittoralStops(ctx: Pick<Landscape, 'detail'>) {
  for (const [ri, s, side, lateral, use] of littoralStops) {
    const road = roads[ri],
      p: Pose = road.at(s, side * (road.halfWidth + lateral))
    p.yaw += (side * Math.PI) / 2
    ctx.detail({
      id: 'coast-link-' + ri + '-' + s + '-' + use,
      x: p.x,
      z: p.z,
      radius: 10,
      minTier: 1,
      reach: 145,
      build(b) {
        const a = new Front(b, p, terrainPoint(p.x, p.z))
        switch (use) {
          case 'gate':
            gate(a)
            break
          case 'shuttle':
            shuttle(a)
            break
          case 'pumphouse':
            pump(a)
            break
          case 'lookout':
            lookout(a)
            break
          case 'tides':
            tides(a)
            break
          case 'spillway':
            spillway(a)
            break
          case 'news':
            news(a)
            break
          default:
            yard(a, use)
        }
      },
    })
  }
}
