import type { Structure, Block } from '../../shared/police/sites'
import { ground } from '../../shared/roads'
import { Batch, type Point } from './geometry'
import { printFace } from './scenery/streetPrints'
export { item } from './scenery/impactProps'
const iron = 0x394359,
  chrome = 0xb8c6ce,
  ink = 0x172131,
  warning = 0xff9e19
const seam = 0xff4a20,
  aqua = 0x54efc5

export { policeKit } from './policeCoachwork'

export function support(q: Structure, side: number) {
  const b = new Batch()
  const color = q.kind === 'freight' ? 0xe38027 : chrome
  const diff =
    ground(q.point.x, q.point.z) - ground(q.feet[side === -1 ? 0 : 1].x, q.feet[side === -1 ? 0 : 1].z)
  const top = 5.9 + diff
  for (const z of [-0.54, 0.54]) {
    b.box([0, top * 0.5, z], 0.148, top, 0.165, color, 88)
    for (const d of [-1, 1]) b.box([d * 0.093, top * 0.5, z], 0.048, top, 0.242, 0x717f8a, 88)
    for (const y of [1.73, 3.74, top - 0.58]) {
      b.box([0, y, z], 0.324, 0.166, 0.297, iron, 88)
      for (const x of [-0.104, 0.104]) b.box([x, y, z * 1.28], 0.043, 0.047, 0.04, chrome, 88)
    }
    b.box([0, 0.15, z], 1.08, 0.3, 0.53, iron)
    for (let i = 0; i < 3; i++) {
      const y = 1.51 + i * 0.95
      b.beam([0, y, z], [0, y + 0.95, -z], 0.086, iron)
    }
    for (const y of [1.3, 4.5]) b.box([0, y, z], 0.29, 0.174, 0.248, seam, 2)
  }
  b.box([0, 0.79, 0], 0.97, 1.41, 1.24, ink)
  for (const s of [-1, 1]) {
    b.box([s * 0.49, 0.81, 0], 0.033, 1.26, 1.05, iron, 88)
    for (let j = 0; j < 5; j++) b.box([s * 0.52, 1.04 + 0.075 * j, 0], 0.048, 0.034, 0.76, ink)
    b.box([s * 0.51, 0.508, 0.12], 0.05, 0.44, 0.62, 0x59616b, 88)
    for (const d of [-1, 1]) b.box([s * 0.48, 0.787, d * 0.61], 0.113, 1.44, 0.11, 0x667585, 88)
  }
  b.box([0, 0.142, 0], 1.1, 0.246, 1.4, 0x60646a)
  b.box([0, 1.492, 0], 1.13, 0.09, 1.36, chrome, 88)
  b.box([0, top - 0.41, 0], 0.44, 0.185, 1.56, iron, 88)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const h = 0.21 + 0.44 * i
      b.beam([s * 0.49, h + 0.22, s * 0.665], [0, h, s * 0.665], 0.113, warning, 2)
      b.beam([-s * 0.49, h + 0.22, s * 0.665], [0, h, s * 0.665], 0.113, warning, 2)
    }
    b.box([0, 1.59, s * 0.64], 1.16, 0.099, 0.25, warning, 2)
    // A diamond in the plane of the plate (not a square yawed through the mast).
    for (const r of [0.48, 0.434, 0.372]) {
      const z = s * (0.716 - r * 0.08)
      b.quad(
        [-r, 3.04, z],
        [0, 3.04 - r, z],
        [r, 3.04, z],
        [0, 3.04 + r, z],
        r === 0.434 ? ink : seam,
        r === 0.434 ? 0 : 2,
      )
    }
    b.box([0, 3.09, s * 0.702], 0.082, 0.24, 0.024, ink)
    b.box([0, 2.88, s * 0.702], 0.088, 0.067, 0.024, ink)
  }
  return b
}

export function span(q: Structure) {
  const b = new Batch(),
    w = q.span * 2 + 0.64
  for (const z of [-0.51, 0.51]) {
    b.box([0, -0.52, z], w, 0.19, 0.22, iron)
    b.box([0, 0.51, z], w, 0.16, 0.21, chrome)
    const n = Math.floor(w / 1.15)
    for (let i = 0; i < n; i++) {
      const x = (i / n - 0.5) * w,
        y = i % 2 ? -0.5 : 0.5
      b.beam([x, y, z], [x + w / n, -y, z], 0.116, chrome)
    }
    for (const s of [-1, 1]) {
      b.box([s * (q.span - 0.28), -0.51, z * 1.24], 1.24, 0.11, 0.056, warning, 2)
      b.box([s * q.span, 0.69, z], 0.179, 0.25, 0.171, seam, 2)
    }
  }
  b.box([0, 0, 0], w, 0.08, 1.18, iron)
  if (q.kind === 'sign') {
    const width = w * 0.79
    const campaign = q.ri === 14 || q.ri === 10 ? 3 : q.ri === 3 || q.ri === 18 ? 1 : q.ri === 0 ? 0 : 2
    const accent = [0xff627b, 0x69d7fe, 0xffaa4b, 0xb7e682][campaign]
    // Recess the core between the two prints. The raised rails and side
    // returns close the cabinet without a competing plane 11 mm behind it.
    b.box([0, 1.08, 0], width, 2.87, 1.1, ink)
    for (const s of [-1, 1]) {
      const point = (u: number, h: number, z: number): Point => [u * width * -0.5 * s, h, z * s]
      printFace(
        b,
        [
          point(-0.974, -0.21, 0.681),
          point(0.974, -0.21, 0.681),
          point(0.974, 2.35, 0.681),
          point(-0.974, 2.35, 0.681),
        ],
        campaign,
      )
      for (const y of [-0.321, 2.45]) {
        b.box([0, y, s * 0.65], width + 0.12, 0.189, 0.225, 0x424e60, 88)
        b.box([0, y, s * 0.771], width - 0.12, 0.025, 0.025, 0x96a0a8, 88)
      }
      for (const d of [-1, 1]) {
        b.box(point(0.995 * d, 1.072, 0.681), 0.197, 2.734, 0.183, iron, 88)
        b.box(point(0.995 * d, 1.072, 0.78), 0.048, 2.11, 0.023, accent, 2)
        for (const y of [-0.09, 2.23]) b.box(point(0.995 * d, y, 0.78), 0.079, 0.083, 0.031, chrome, 88)
      }
      // Bent light arms fixed to the cabinet, sharing the collapsing transform.
      for (let j = -2; j <= 2; j++) {
        const x = j * width * 0.195
        b.box([x, 2.574, 0.81 * s], 0.069, 0.091, 0.58, iron, 88)
        b.box([x, 2.523, 1.046 * s], 0.711, 0.114, 0.23, 0x616f7b, 88)
        b.box([x, 2.461, 1.046 * s], 0.622, 0.026, 0.189, 0xffefd8, 2)
        b.box([x, -0.317, 0.776 * s], 0.415, 0.092, 0.04, ink)
        for (const dx of [-0.139, 0.139]) b.box([x + dx, -0.318, 0.802 * s], 0.046, 0.051, 0.013, chrome)
      }
      b.box([s * width * 0.5, 1.055, 0], 0.09, 2.86, 1.39, iron, 88)
      for (let y = 0; y < 10; y++)
        b.box([s * (width * 0.5 + 0.06), 0.73 + y * 0.091, 0], 0.046, 0.045, 0.94, ink)
    }
  } else if (q.kind === 'truss') {
    b.box([0, 0.69, 0], w, 0.17, 1.78, 0xc38148)
    for (const s of [-1, 1]) {
      b.box([0, 1.89, s * 0.76], w, 0.079, 0.075, warning)
      for (let i = -q.span; i < q.span; i += 2.2) b.box([i, 1.35, s * 0.76], 0.09, 1.19, 0.074, iron)
      b.box([s * w * 0.235, 1.26, 0], w * 0.27, 0.92, 1.34, s > 0 ? 0x749f8f : 0x815443)
      for (let j = 0; j < 7; j++)
        b.box([s * w * 0.235, 1.005 + j * 0.112, 0], w * 0.274, 0.046, 1.374, 0x39424a)
      for (const dz of [-1, 1]) {
        b.beam(
          [s * w * 0.235 - w * 0.116, 0.85, dz * 0.705],
          [s * w * 0.235 + w * 0.116, 1.667, dz * 0.705],
          0.059,
          chrome,
        )
        b.box([s * w * 0.235, 0.807, dz * 0.695], w * 0.278, 0.081, 0.071, ink)
      }
      for (const x of [-0.08, 0.08]) b.box([w * (s * 0.235 + x), 1.27, 0], 0.119, 0.972, 1.412, 0xd8944b)
    }
  } else {
    for (const s of [-1, 1]) {
      const x = s * w * 0.203,
        wide = w * 0.38
      const c = s > 0 ? 0xb34429 : 0x326086
      b.box([x, 1.92, 0], wide, 2.62, 2.36, c)
      for (const a of [-1, 1]) {
        for (let i = 0; i < 16; i++)
          b.box([x + wide * ((i + 0.5) / 16 - 0.5), 1.93, 1.18 * a], 0.13, 2.43, 0.116, c)
        for (const d of [-1, 1]) {
          b.box([x + wide * 0.484 * d, 1.928, 1.19 * a], 0.151, 2.67, 0.133, iron, 88)
          for (const y of [0.663, 3.18])
            b.box([x + wide * 0.481 * d, y, 1.21 * a], 0.228, 0.175, 0.17, chrome, 88)
        }
        b.box([x, 3.24, 1.15 * a], wide, 0.136, 0.157, iron)
        b.box([x, 0.62, 1.15 * a], wide, 0.136, 0.157, iron)
        b.box([x + a * wide * 0.49, 1.93, 0], 0.135, 2.68, 2.43, iron)
        for (const d of [-1, 1]) {
          const at = x + a * (wide * 0.49 + 0.085)
          b.box([at, 1.93, d * 0.55], 0.09, 2.36, 1.044, c)
          for (const dz of [0.25, 0.822])
            b.box([at + a * 0.072, 1.93, d * dz], 0.063, 2.44, 0.063, chrome, 88)
        }
        const sticker = (dx: number, y: number): Point => [x - a * (wide * 0.307 + dx), y, 1.256 * a]
        printFace(
          b,
          [sticker(-0.38, 2.09), sticker(0.38, 2.09), sticker(0.38, 2.83), sticker(-0.38, 2.83)],
          1,
          false,
        )
      }
    }
  }
  return b
}

// Damage follows the suspended load, including rebound and settlement.
// Build one opaque batch only for a board that actually hit the street.
export function damagedDisplay(q: Structure, side: number) {
  const b = new Batch(),
    width = (q.span * 2 + 0.64) * 0.79
  const step = (width * 0.974) / 18
  for (const z of [-1, 1]) {
    const p = (u: number, v: number, d = 0.7): Point => [side * (width * 0.487 - u * step), v, z * d]
    for (const [u, v, w, h] of [
      [0, -0.21, 2, 2.56],
      [2, -0.21, 1, 1.28],
      [3, -0.21, 2, 0.32],
      [7, 0.43, 1, 0.64],
      [14, -0.21, 2, 0.64],
    ]) {
      b.quad(p(u, v), p(u + w, v), p(u + w, v + h), p(u, v + h), 0x0b121b)
      for (let i = 0; i < w; i++)
        for (let y = v; y < v + h - 0.01; y += 0.32)
          b.quad(
            p(u + i + 0.02, y + 0.014, 0.71),
            p(u + i + 0.98, y + 0.014, 0.71),
            p(u + i + 0.98, y + 0.311, 0.71),
            p(u + i + 0.02, y + 0.311, 0.71),
            0x233039,
            88,
          )
    }
    for (const [u, y, w] of [
      [1.8, 1.33, 2.7],
      [4.3, 0.14, 2.6],
      [6.8, 0.72, 3.1],
      [12.5, 0.07, 2.6],
    ]) {
      b.quad(
        p(u, y, 0.725),
        p(u + w, y, 0.725),
        p(u + w, y + 0.038, 0.725),
        p(u, y + 0.038, 0.725),
        0x74d0a3,
        2,
      )
      b.quad(
        p(u, y + 0.052, 0.725),
        p(u + w, y + 0.052, 0.725),
        p(u + w, y + 0.095, 0.725),
        p(u, y + 0.095, 0.725),
        0x171820,
      )
    }
    b.beam(p(0.12, 2.31, 0.815), p(0.96, 0.92, 0.938), 0.059, iron, 88)
    b.beam(p(0.96, 0.92, 0.938), p(2.84, 0.026, 0.808), 0.039, chrome, 88)
    b.beam(p(0.4, 2.33, 0.811), p(0.74, 1.01, 0.925), 0.027, ink)
  }
  return b
}

export function roadblock(b: Block) {
  const a = new Batch(),
    s = Math.sign(b.gap) || 1
  if (b.spikes) {
    const width = b.spikes.width
    const o = -s * (b.width - width / 2)
    a.box([o, 0.082, -5.25], width, 0.112, 0.43, ink)
    for (let i = 0; i < width - 0.12; i += 0.252) {
      const x = o - width / 2 + i
      a.beam([x, 0.15, -5.41], [x + 0.13, 0.15, -5.09], 0.045, seam, 2)
      a.beam([x, 0.15, -5.09], [x + 0.13, 0.15, -5.41], 0.046, chrome)
      a.beam([x, 0.13, -5.23], [x, 0.29, -5.25], 0.028, chrome)
    }
    for (const k of [-1, 1]) a.box([o + k * (width / 2 - 0.22), 0.238, -5.25], 0.35, 0.201, 0.41, seam, 2)
  }
  for (const x of [b.gap - s * 2.46, b.gap + s * 2.46]) {
    for (let j = 0; j < 3; j++) {
      const z = -8.7 + j * 3.88
      a.box([x, 0.057, z], 0.389, 0.129, 0.422, iron)
      a.box([x, 0.367, z], 0.138, 0.541, 0.146, 0x2c484d, 88)
      for (const y of [0.24, 0.46, 0.652]) a.box([x, y, z], 0.149, 0.103, 0.159, aqua, 2)
      a.box([x, 0.718, z], 0.143, 0.032, 0.157, chrome, 88)
    }
  }
  for (let i = 0; i < 3; i++) {
    const z = -8.4 - i * 2.4
    for (const k of [-1, 1]) a.beam([b.gap + k * 1.14, 0.096, z], [b.gap, 0.096, z + 0.6], 0.119, aqua, 2)
  }
  return a
}
