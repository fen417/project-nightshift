import { orbitMotionBase } from './scenery/orbitMotion'
import { walkLane } from '../../shared/sidewalks'
import { addressVista } from './scenery/addressVistas'
import { angle, ground, roads } from '../../shared/roads'
import { Batch, pt, type Point } from './geometry'
import { Front } from './frontage'
import { sign } from './cityAtlas'
import { clearance } from './streetscape'
import type { GroundLight } from './groundLight'

const tau = 2 * Math.PI
const steel = 0x56697e,
  bright = 0xb6b8bc,
  trim = 0x1c3045,
  cherry = 0xef3e5d,
  ice = 0x41cbd4
export const axis: Point = [-29, 49, 314]
const radius = 44
const rim = (i: number, r: number, z: number): Point => [
  Math.sin((tau * i) / 72) * r,
  Math.cos((tau * i) / 72) * r,
  z,
]

// Centre and struts are static. The rotating mesh is local to the axle. Each
// gondola has a pivot in UV so the windows stay level as their hangers move.
function wheel(b: Batch) {
  const [x, y, z] = axis
  for (const s of [-1, 1]) {
    for (const side of [-1, 1]) {
      b.box([x + side * 21, -0.9, z + s * 10], 7, 5, 7, steel)
      b.beam([x + side * 21, 0, z + s * 10], [x, y, z + s * 4.2], 1.46, bright)
      b.beam([x + side * 21, 0, z + s * 11.6], [x, y, z + s * 5.76], 0.183, cherry, 2)
    }
    b.box([x, y, z + s * 5.88], 6.5, 6.5, 0.84, trim)
    for (let i = 0; i < 36; i++) {
      const v = (j: number): Point => [
        x + Math.cos((j * tau) / 36) * 4.18,
        y + Math.sin((j * tau) / 36) * 4.18,
        z + s * 6.5,
      ]
      b.beam(v(i), v(i + 1), 0.37, ice, 2)
    }
    const p = { x, z: z + s * 6.63, yaw: s > 0 ? Math.PI : 0 }
    sign(b, p, y, 6, 31, 2.6)
  }
  b.box(axis, 5.7, 5.7, 12, steel)
  const a = new Batch()
  for (let i = 0; i < 72; i++) {
    for (const side of [-1, 1]) {
      const z = side * 2.17
      a.beam(rim(i, radius, z), rim(i + 1, radius, z), 0.35, steel)
      a.beam(
        rim(i, radius + 0.15, z * 1.21),
        rim(i + 1, radius + 0.15, z * 1.21),
        0.192,
        i % 9 < 3 ? cherry : ice,
        2,
      )
      a.beam(rim(i, radius - 3.17, z), rim(i + 1, radius - 3.17, z), 0.14, 0xc5eafa, 2)
      a.beam(rim(i, radius, z), rim(i + 1, radius - 3.17, z), 0.091, steel)
      if (i % 3 === 0) {
        a.beam(rim(i, radius - 3.17, z), rim(i + 11, 2, 0), 0.082, 0x89b8c1)
        a.beam(rim(i, radius - 3.17, z), rim(i - 11, 2, 0), 0.059, 0x326b83, 2)
      }
    }
    if (i % 3 === 0) {
      const [x, y] = rim(i, radius, 0)
      a.beam([x, y, -2.2], [x, y, 2.2], 0.18, bright)
      const first = a.uv.length
      a.box([x, y - 1.44, 0], 3.92, 2.66, 3.8, trim, orbitMotionBase)
      a.box([x, y - 0.26, 0], 4.18, 0.29, 4.12, i % 2 ? ice : cherry, orbitMotionBase + 1)
      a.box([x, y - 2.66, 0], 3.89, 0.225, 4, i % 2 ? 0xfca363 : 0x38c3eb, orbitMotionBase + 1)
      for (const side of [-1, 1]) a.box([x + side * 0.91, y - 1.32, 0], 1.56, 1.45, 3.87, 0xf3b476, orbitMotionBase + 1)
      for (let j = first; j < a.uv.length; j += 2) {
        a.uv[j] = x
        a.uv[j + 1] = y
      }
    }
  }
  for (let i = 3; i < a.col.length; i += 4) {
    if (a.col[i] === 0) a.col[i] = orbitMotionBase + 2
    else if (a.col[i] === 2) a.col[i] = orbitMotionBase + 3
  }
  return a
}

// A circular frustum with a horizontal crown. Reused by the observatory, masts,
// and harbour light. Points are in world space, the height is measured from local datum.
function drum(a: Front, low: number, high: number, r: number, top: number, paint: number, k = 0, n = 32) {
  const at = (i: number, h: number, w: number) =>
    a.at(Math.cos((i * tau) / n) * w, h, Math.sin((i * tau) / n) * w)
  for (let i = 0; i < n; i++) {
    a.b.quad(
      at(i, low, r),
      at(i + 1, low, r),
      at(i + 1, high, top),
      at(i, high, top),
      paint,
      k,
      2,
      high - low,
    )
  }
}
function observatory(b: Batch) {
  const p = { x: 731, z: 231, yaw: -0.84 }
  const a = new Front(b, p)
  drum(a, -15, 7, 35, 23, 0x34364a, 14)
  drum(a, 6, 17, 18, 18, 0x8298b4)
  drum(a, 10, 14, 18.1, 18.1, 0x252b34, 1)
  drum(a, 14, 14.54, 18.25, 18.25, 0xb886ff, 2)
  drum(a, 17, 18, 19, 19, 0x6d86a0)
  drum(a, 18, 18.1, 19, 0, 0x8294be)
  for (let j = 0; j < 10; j++) {
    const h = (i: number) => 18 + 15.7 * Math.sin((i * Math.PI) / 20)
    const r = (i: number) => 15.7 * Math.cos((i * Math.PI) / 20)
    drum(a, h(j), h(j + 1), r(j), r(j + 1), j === 1 ? 0x355577 : 0x93a6c6)
    for (const side of [-1, 1]) {
      const v = (i: number) => a.at(2.66 * side, h(i) + 0.18, r(i))
      b.beam(v(j), v(j + 1), 0.34, trim)
      b.beam(
        a.at(2.66 * side, h(j) + 0.49, r(j) + 0.39),
        a.at(2.66 * side, h(j + 1) + 0.49, r(j + 1) + 0.39),
        0.16,
        ice,
        2,
      )
    }
  }
  b.beam(a.at(0, 25, 0), a.at(0, 37, 18), 1.76, steel)
  b.beam(a.at(0, 36, 16.5), a.at(0, 37.36, 18.5), 2, trim)
  const tower = new Front(b, { x: 670, z: 355, yaw: 0 })
  drum(tower, -11, 3, 22, 13, 0x424456, 14)
  drum(tower, 3, 4, 13, 0, steel)
  const v = (i: number, h: number): Point =>
    tower.at(Math.cos((i * tau) / 3) * (7 - h * 0.089), h, Math.sin((i * tau) / 3) * (7 - h * 0.089))
  for (let j = 0; j < 10; j++)
    for (let i = 0; i < 3; i++) {
      const y = j * 6,
        col = j % 2 ? 0x993e38 : bright
      b.beam(v(i, y), v(i, y + 6), 0.31, col)
      b.beam(v(i, y), v(i + 1, y + 6), 0.13, col)
      b.beam(v(i, y), v(i + 1, y), 0.16, steel)
      if (j % 3 === 2) b.box(v(i, y), 0.56, 0.67, 0.56, cherry, 2)
    }
  drum(tower, 58, 60, 6, 6, steel)
  drum(tower, 59, 59.56, 6.15, 6.15, 0xff354a, 2)
  drum(tower, 60, 62, 6, 1, bright)
  tower.box(0, 68, 0, 0.51, 14, 0.51, bright)
  tower.box(0, 75, 0, 0.79, 0.98, 0.79, cherry, 2)
}

function harbour(b: Batch) {
  const a = new Front(b, { x: 247, z: -581, yaw: Math.PI }, -3.4)
  addressVista(a, 'signal', 27.135)
  const sections = [
    [-92, 2, 12],
    [-71, 11.4, 10],
    [-40, 12, 8.8],
    [52, 12, 8.8],
    [74, 9.6, 9.6],
  ]
  for (let i = 1; i < sections.length; i++) {
    const [x, w, y] = sections[i - 1],
      [u, d, h] = sections[i]
    for (const s of [-1, 1]) {
      b.quad(
        a.at(x, -2, w * 0.84 * s),
        a.at(u, -2, d * 0.84 * s),
        a.at(u, h, d * s),
        a.at(x, y, w * s),
        0x425363,
      )
      b.quad(a.at(x, y - 1, w * s), a.at(u, h - 1, d * s), a.at(u, h, d * s), a.at(x, y, w * s), 0xc94824)
    }
    b.quad(a.at(x, y, -w), a.at(u, h, -d), a.at(u, h, d), a.at(x, y, w), trim)
  }
  a.box(55, 16, 0, 18, 14.5, 15, 0xbac6c6)
  a.box(57, 25, 0, 22, 4.27, 24, bright)
  a.box(57, 25, 0, 22.2, 1.62, 24.2, 0xd79648, 2)
  a.box(58, 32, 0, 0.57, 12, 0.57, bright)
  a.box(58, 38, 0, 0.76, 0.68, 0.76, cherry, 2)
  a.box(70, 17, 0, 6, 18, 8, trim)
  a.box(70, 25, 0, 6.1, 1.2, 8.1, cherry)
  for (let j = 0; j < 8; j++) {
    for (let h = 0; h < (j % 3 === 0 ? 2 : 3); h++) {
      a.box(
        -54 + j * 12.4,
        10.62 + h * 3.17,
        0,
        11.96,
        3,
        20.41,
        [0x426784, 0xbb4842, 0xc98647, 0x2e8f87][(j + h) % 4],
        11,
      )
    }
  }
  for (let i = -4; i < 5; i++) a.box(i * 15, 7, -11.97, 0.64, 0.41, 0.45, 0xffb056, 2)
  a.label(50, 6, -12.16, 13, 3, 34)
  const light = new Front(b, { x: 55, z: -546, yaw: 0 }, -2.96)
  drum(light, -6, 1, 20, 12, 0x443f54, 14)
  for (let i = 0; i < 6; i++)
    drum(light, 1 + i * 5, 6 + i * 5, 6 - i * 0.5, 5.5 - i * 0.5, i % 2 ? cherry : bright)
  drum(light, 31, 32, 5, 5, steel)
  drum(light, 32, 35.52, 3, 3, 0xffb668, 2)
  drum(light, 35.52, 39, 4, 0, 0xaa3427)
}

export function landmarks(b: Batch) {
  harbour(b)
  observatory(b)
  return wheel(b)
}

const railHeight = 11.2
const line = roads[2]
const guide = (s: number, x = 0) => line.at(s, x)
export function viaduct(b: Batch, from: number, light: GroundLight) {
  for (let i = from; i < Math.min(line.length - 24, from + 128); i += 4) {
    if (i < 20) continue
    const pt1 = guide(i),
      pt2 = guide(i + 4)
    const a = (x: number, y: number) => pt(pt1, railHeight + y, x)
    const c = (x: number, y: number) => pt(pt2, railHeight + y, x)
    b.quad(a(-3, -1.23), a(3, -1.23), c(3, -1.23), c(-3, -1.23), 0x3d4c5d)
    b.quad(a(-3, -0.2), a(3, -0.2), c(3, -0.2), c(-3, -0.2), 0x363b52)
    for (const s of [-1, 1]) {
      b.quad(a(s * 3, -1.23), a(s * 3, 0.36), c(s * 3, 0.36), c(s * 3, -1.23), 0x53657a, 12, 4, 1.59)
      b.beam(a(0.89 * s, -0.14), c(0.89 * s, -0.14), 0.092, steel)
      b.beam(a(3.09 * s, 0.35), c(3.09 * s, 0.35), 0.075, 0xfa8233, 2)
      if (i % 32 === 0) {
        const pillar = s * (12 + walkLane)
        const q = guide(i, pillar)
        if (clearance(q) > walkLane + 0.4) {
          b.beam(pt(q, ground(q.x, q.z) - 0.4), a(pillar, -1.49), 0.64, steel)
          b.beam(a(pillar, -1.99), a(0, -1.99), 0.61, steel)
          b.beam(a(pillar, -4.16), a(s * 7.2, -2.33), 0.27, steel)
          b.box(a(s * 3, -2.66), 2.32, 0.17, 0.44, 0xff9857, 2, pt1.yaw)
          light.spot(guide(i, s * 3), 10, 10, 0xff934f, 0.64)
        }
      }
    }
    if (i === 64 || i === 352 || i === 544) {
      for (const dir of [-1, 1]) {
        const q = guide(i + 0.48 * dir)
        if (dir === 1) q.yaw += Math.PI
        sign(b, q, railHeight + 5.5, 5.9, 11, 1.91)
        b.box(a(dir * 2.85, 2.41), 0.23, 4.8, 0.39, steel, 0, pt1.yaw)
      }
      b.box(a(0, 5.5), 6.16, 2.1, 0.82, trim, 0, pt1.yaw)
    }
  }
}

export function trainBody() {
  const b = new Batch()
  b.box([0, 1.84, 0], 3.48, 3, 14.8, 0xb2c5ce)
  b.box([0, 0.46, 0], 2.16, 0.87, 12, trim)
  b.box([0, 3.53, 0], 2.86, 0.45, 14.2, 0x708091)
  for (const s of [-1, 1]) {
    b.box([s * 1.74, 0.96, 0], 0.074, 0.52, 14.76, 0xe1661e)
    b.box([s * 1.81, 1.19, 0], 0.06, 0.085, 14.64, 0xfb912d, 2)
    for (let j = 0; j < 8; j++) {
      b.box([s * 1.754, 2.28, j * 1.72 - 6.02], 0.053, 1.38, 1.57, trim)
      b.box([s * 1.791, 2.28, j * 1.72 - 6.02], 0.046, 1.13, 1.42, 0xd8843e, j % 5 === 1 ? 0 : 2)
    }
    b.box([0, 2.26, s * 7.41], 3.33, 1.4, 0.084, trim)
    b.box([0, 2.89, s * 7.47], 1.64, 0.15, 0.082, ice, 2)
    for (const x of [-1.2, 1.2]) b.box([x, 1.07, s * 7.42], 0.57, 0.22, 0.19, s === 1 ? 0xe9f0ff : cherry, 2)
  }
  return b
}

export function trainPose(t: number, index: number) {
  const centre = line.length * 0.5
  const s = centre + (centre - 65) * Math.sin(t * 0.079) + (1.5 - index) * 15.4
  const p = guide(s),
    a = guide(s - 6),
    b = guide(s + 6)
  p.yaw += angle(Math.atan2(b.x - a.x, b.z - a.z) - p.yaw)
  return { ...p, y: railHeight }
}
