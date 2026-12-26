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

export function item(kind: Rubble) {
  const b = new Batch()
  if (kind === 'crate') freight(b)
  else if (kind === 'barrier') barricade(b)
  else drum(b)
  return b
}
