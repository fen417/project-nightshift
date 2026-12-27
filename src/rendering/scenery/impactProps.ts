import type { Rubble } from '../../../shared/police/sites'
import { Batch, type Point } from '../geometry'
import { printFace } from './streetPrints'

const rubber = 0x242a31,
  zinc = 0x9fadb3,
  orange = 0xea531c
// Turned bodies with closed ends and sloped shoulders. All pieces are part
// of one rigid mesh, sharing the existing broad-phase and fracture bounds.
function lathe(b: Batch, x: number, z: number, n: number, rings: number[][]) {
  for (let i = 0; i < n; i++) {
    const at = (j: number, [y, r]: number[]): Point => [
      x + r * Math.sin((j * 2 * Math.PI) / n),
      y,
      z + r * Math.cos((j * 2 * Math.PI) / n),
    ]
    for (let k = 1; k < rings.length; k++) {
      const lo = rings[k - 1],
        hi = rings[k]
      if (!lo[1]) b.quad(at(i, hi), at(i, lo), at(i + 1, lo), at(i + 1, hi), hi[2])
      else b.quad(at(i, lo), at(i + 1, lo), at(i + 1, hi), at(i, hi), hi[2], hi[3] ?? 0)
    }
  }
}

function freight(b: Batch) {
  // Shiplap boards with recessed side walls and inset lids.
  for (let i = 0; i < 4; i++) {
    const p = (x: number, y: number, d = 0): Point => {
      const z = (i % 2 ? 0.493 : 0.531) + d
      return i === 0 ? [x, y, -z] : i === 1 ? [z, y, x] : i === 2 ? [-x, y, z] : [-z, y, -x]
    }
    const w = i % 2 ? 0.54 : 0.494
    printFace(b, [p(-w, -0.435), p(w, -0.435), p(w, 0.465), p(-w, 0.465)], 0, false)
    for (const y of [-0.367, 0.398]) {
      if (i % 2) b.box(p(0, y, 0.028), 0.056, 0.113, 1.12, 0xb47743)
      else b.box(p(0, y, 0.028), 1.1, 0.113, 0.056, 0xc78d54)
    }
    for (const x of [-w + 0.058, w - 0.058]) {
      if (i % 2) b.box(p(x, 0.015, 0.027), 0.055, 0.579, 0.111, 0xce955d)
      else b.box(p(x, 0.015, 0.027), 0.11, 0.579, 0.055, 0xd29759)
      for (const y of [-0.366, 0.397])
        b.quad(
          p(x - 0.017, y - 0.017, 0.06),
          p(x + 0.017, y - 0.017, 0.06),
          p(x + 0.017, y + 0.017, 0.06),
          p(x - 0.017, y + 0.017, 0.06),
          rubber,
        )
    }
    b.beam(p(-w + 0.11, -0.264, 0.025), p(w - 0.11, 0.294, 0.025), 0.054, 0xe2ae76)
    if (!(i % 2)) {
      // Label on a backing, above the diagonal.
      b.box(p(0, 0.106, 0.071), 0.367, 0.338, 0.026, 0x493325)
      printFace(
        b,
        [p(-0.173, -0.052, 0.087), p(0.173, -0.052, 0.087), p(0.173, 0.261, 0.087), p(-0.173, 0.261, 0.087)],
        1,
        false,
      )
    }
  }
  for (const y of [-0.433, 0.459])
    printFace(
      b,
      [
        [-0.493, y, -0.53],
        [0.493, y, -0.53],
        [0.493, y, 0.53],
        [-0.493, y, 0.53],
      ],
      0,
      false,
    )
  for (const s of [-1, 1]) {
    b.box([s * 0.39, -0.48, 0], 0.18, 0.115, 1.14, 0x825531)
    b.box([0, 0.484, s * 0.455], 1.1, 0.052, 0.168, 0xd89d62)
    const x = s * 0.307
    for (const d of [-1, 1]) {
      b.box([x, 0.019, d * 0.595], 0.047, 0.996, 0.017, 0x334546, 88)
      b.box([x, -0.225, d * 0.598], 0.074, 0.078, 0.026, zinc, 88)
    }
    b.box([x, 0.516, 0], 0.048, 0.014, 1.2, 0x334546, 88)
    b.box([x, -0.479, 0], 0.048, 0.014, 1.2, 0x334546, 88)
  }
}

function drum(b: Batch) {
  const deep = 0x9a341b,
    band = 0xffecd7
  lathe(b, 0, 0, 16, [
    [-0.538, 0],
    [-0.538, 0.45, rubber],
    [-0.507, 0.465, rubber],
    [-0.435, 0.465, 0x383e42],
    [-0.41, 0.441, rubber],
    [-0.41, 0.393, rubber],
    [-0.389, 0.396, deep],
    [-0.36, 0.396, orange],
    [-0.345, 0.374, orange],
    [-0.243, 0.362, orange],
    [-0.119, 0.352, band],
    [-0.058, 0.346, orange],
    [-0.035, 0.365, deep],
    [0.004, 0.365, orange],
    [0.026, 0.341, orange],
    [0.118, 0.331, orange],
    [0.252, 0.319, band],
    [0.352, 0.311, orange],
    [0.363, 0.326, deep],
    [0.392, 0.326, orange],
    [0.406, 0.307, 0xff9550],
    [0.409, 0.273, orange],
    [0.391, 0.26, deep],
    [0.391, 0, orange],
  ])
  b.box([0, 0.507, 0], 0.31, 0.059, 0.095, orange)
  for (const s of [-1, 1]) b.box([s * 0.124, 0.448, 0], 0.061, 0.114, 0.095, deep)
  lathe(b, 0.028, 0.168, 8, [
    [0.39, 0.046],
    [0.41, 0.046, rubber],
    [0.41, 0, 0x383637],
  ])
}

function barricade(b: Batch) {
  for (const s of [-1, 1]) {
    const x = s * 0.755
    b.box([x, -0.455, 0], 0.32, 0.09, 0.57, rubber)
    b.box([x, -0.388, 0], 0.248, 0.05, 0.384, 0x515459)
    b.box([x, -0.015, 0], 0.083, 0.795, 0.105, zinc, 88)
    b.box([x, 0.365, 0], 0.187, 0.061, 0.2, rubber)
    lathe(b, x, 0, 10, [
      [0.39, 0.081],
      [0.416, 0.092, 0xe56513],
      [0.497, 0.092, 0xffa415, 2],
      [0.53, 0.069, 0xffc951, 2],
      [0.53, 0, 0xfe821c, 2],
    ])
    for (const d of [-1, 1]) {
      b.beam([x, -0.39, d * 0.18], [x, -0.126, d * 0.039], 0.024, 0x616d73, 88)
      b.box([x, -0.456, d * 0.285], 0.163, 0.029, 0.009, 0xe38936)
    }
  }
  b.box([0, -0.208, 0], 1.76, 0.087, 0.118, 0x838e94, 88)
  b.box([0, 0.143, 0], 2.12, 0.405, 0.163, 0x313b45)
  for (const d of [-1, 1]) {
    const p = (x: number, y: number, z = 0.084): Point => [x, y, z * d]
    b.quad(p(-1.034, -0.033), p(1.034, -0.033), p(1.034, 0.32), p(-1.034, 0.32), 0xf7f4df)
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.393
      b.quad(
        p(x - 0.188, -0.033, 0.09),
        p(x, -0.033, 0.09),
        p(x + 0.188, 0.32, 0.09),
        p(x, 0.32, 0.09),
        0xd82d1e,
      )
    }
    for (const s of [-1, 1]) {
      for (const y of [0.018, 0.267]) b.box(p(0.967 * s, y, 0.094), 0.045, 0.044, 0.018, zinc, 88)
      b.box(p(0.495 * s, -0.206, 0.063), 0.233, 0.036, 0.014, 0xffb655, 2)
    }
  }
}

function cone(b: Batch) {
  b.box([0, 0.033, 0], 0.476, 0.066, 0.476, rubber)
  b.box([0, 0.069, 0], 0.392, 0.028, 0.392, 0x393837)
  lathe(b, 0, 0, 14, [
    [0.07, 0.194],
    [0.098, 0.194, 0xba3914],
    [0.116, 0.166, orange],
    [0.255, 0.135, 0xff5515],
    [0.358, 0.112, 0xfaffef, 2],
    [0.461, 0.089, orange],
    [0.552, 0.069, 0xfaffef, 2],
    [0.686, 0.039, orange],
    [0.71, 0.042, 0xff7b24],
    [0.715, 0.026, orange],
    [0.59, 0.026, 0x62280e],
    [0.59, 0, rubber],
  ])
}
function bollard(b: Batch) {
  // Segmented flexible base with a recessed cap and twin reflective collars.
  lathe(b, 0, 0, 10, [
    [0, 0.145],
    [0.06, 0.145, rubber],
    [0.09, 0.115, 0x525f64],
    [0.124, 0.099, 0x343c43],
    [0.153, 0.08, 0x394450],
    [0.171, 0.095, rubber],
    [0.2, 0.08, 0x505a67],
    [0.573, 0.076, 0x47626a, 88],
    [0.621, 0.079, 0xe7f2e9, 2],
    [0.686, 0.079, 0x283944],
    [0.766, 0.079, 0xffab32, 2],
    [0.816, 0.084, 0x243241],
    [0.858, 0.085, zinc, 88],
    [0.882, 0.062, 0xb9c5c9, 88],
    [0.882, 0, 0x74858e, 88],
  ])
}
function tyres(b: Batch) {
  for (let i = 0; i < 3; i++) {
    const h = i * 0.244
    const x = [0, 0.026, -0.017][i],
      z = [0, -0.016, 0.013][i]
    const dark = 0x15191e
    lathe(b, x, z, 20, [
      [h, 0.196],
      [h, 0.314, rubber],
      [h + 0.02, 0.348, 0x313338],
      [h + 0.04, 0.361, 0x222528],
      [h + 0.076, 0.363, 0x28292e],
      [h + 0.083, 0.361, dark],
      [h + 0.117, 0.362, 0x28292e],
      [h + 0.127, 0.361, dark],
      [h + 0.164, 0.362, 0x25292d],
      [h + 0.175, 0.36, dark],
      [h + 0.206, 0.357, 0x292b30],
      [h + 0.227, 0.35, rubber],
      [h + 0.241, 0.307, 0x343536],
      [h + 0.243, 0.285, rubber],
      [h + 0.246, 0.273, 0x424446],
      [h + 0.244, 0.201, rubber],
      [h + 0.223, 0.182, 0x343638],
      [h + 0.024, 0.183, 0x101417],
      [h, 0.196, rubber],
    ])
    for (let j = 0; j < 18; j++) {
      const f = (j * Math.PI) / 9 + 0.27 * i
      const at = (k: number, t: number): Point => [
        x + 0.363 * Math.sin(f + k),
        h + t,
        z + 0.363 * Math.cos(f + k),
      ]
      b.quad(at(-0.044, 0.047), at(-0.011, 0.047), at(0.117, 0.202), at(0.082, 0.202), dark)
    }
  }
}
function bin(b: Batch) {
  const paint = 0x23625f
  lathe(b, 0, 0, 16, [
    [0, 0.28],
    [0.065, 0.29, rubber],
    [0.115, 0.272, 0x4e676c, 88],
    [0.742, 0.29, paint, 88],
    [0.77, 0.318, zinc, 88],
    [0.818, 0.318, 0x29454d, 88],
    [0.822, 0.264, 0x405961],
    [0.822, 0, 0x0d1416],
  ])
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * i) / 8
    b.box(
      [Math.sin(a) * 0.285, 0.433, Math.cos(a) * 0.285],
      0.067,
      0.572,
      0.024,
      i % 2 ? 0x397777 : 0x35716c,
      88,
      a,
    )
  }
  for (const x of [-0.269, 0.269]) b.box([x, 0.903, 0], 0.05, 0.246, 0.151, 0x294850, 88)
  lathe(b, 0, 0, 16, [
    [0.992, 0],
    [0.992, 0.313, 0x1d3035],
    [1.014, 0.328, zinc, 88],
    [1.054, 0.304, paint],
    [1.087, 0.15, 0x3c7977, 88],
    [1.088, 0, 0x436866],
  ])
  for (const dir of [-1, 1]) {
    b.box([0, 0.586, 0.309 * dir], 0.219, 0.213, 0.014, 0xd7dfd1)
    b.box([0, 0.576, 0.32 * dir], 0.082, 0.084, 0.016, 0x1b454b)
    b.box([0, 0.634, 0.32 * dir], 0.111, 0.017, 0.016, 0x1b454b)
  }
}
function board(b: Batch) {
  const wood = 0xb68351
  for (const d of [-1, 1]) {
    const point = (x: number, t: number, dz = 0): Point => [x, t, d * (0.309 - 0.24 * t + dz)]
    for (const x of [-0.34, 0.34]) {
      b.beam(point(x, 0.023), point(x, 1.12), 0.062, wood)
      b.box(point(x, 0.026), 0.082, 0.052, 0.098, rubber)
    }
    for (const y of [0.207, 1.06]) b.box(point(0, y), 0.715, 0.078, 0.06, wood)
    const p = (x: number, t: number, dz = 0.014) => point(-x * d, t, dz)
    b.quad(p(-0.31, 0.229), p(0.31, 0.229), p(0.31, 1.036), p(-0.31, 1.036), 0x14332e)
    // Double-sided chalkboard with a cup, steam and menu lines.
    const line = (x: number, y: number, w: number, h: number, c: number) => {
      b.quad(p(x, y, 0.021), p(x + w, y, 0.021), p(x + w, y + h, 0.021), p(x, y + h, 0.021), c)
    }
    line(-0.2, 0.941, 0.4, 0.018, 0xffb969)
    line(-0.13, 0.686, 0.192, 0.124, 0xf9e5bc)
    line(0.065, 0.711, 0.076, 0.019, 0xf9e5bc)
    line(0.065, 0.773, 0.076, 0.019, 0xf9e5bc)
    line(0.119, 0.732, 0.022, 0.04, 0xf9e5bc)
    line(-0.173, 0.659, 0.31, 0.014, 0xeabf85)
    for (let i = 0; i < 3; i++) {
      line(-0.094 + 0.058 * i, 0.837, 0.012, 0.047, 0xf4dcc7)
      line(-0.21, 0.527 - i * 0.077, 0.214 + 0.048 * i, 0.018, 0xe6dfc1)
      line(0.138, 0.527 - i * 0.077, 0.064, 0.019, 0xffbc66)
    }
    line(-0.2, 0.292, 0.4, 0.009, 0xd3bd85)
  }
  for (const x of [-0.338, 0.338]) b.box([x, 0.361, 0], 0.033, 0.028, 0.478, zinc, 88)
  b.box([0, 1.112, 0], 0.765, 0.047, 0.108, 0x836142, 88)
}

export function item(kind: Rubble) {
  const b = new Batch()
  if (kind === 'crate') freight(b)
  else if (kind === 'barrier') barricade(b)
  else if (kind === 'drums') drum(b)
  else if (kind === 'cone') cone(b)
  else if (kind === 'bollard') bollard(b)
  else if (kind === 'tyres') tyres(b)
  else if (kind === 'bin') bin(b)
  else if (kind === 'board') board(b)
  else throw Error('A road sign requires its own face')
  return b
}
