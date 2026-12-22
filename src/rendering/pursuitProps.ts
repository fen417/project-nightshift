import type { Rubble, Structure, Block } from '../../shared/police/sites'
import type { Unit } from '../../shared/police/unit'
import profiles from '../../shared/bodyProfiles.json'
import { ground } from '../../shared/roads'
import { Batch, RGB, type Point } from './geometry'
import { sign } from './cityAtlas'
const iron = 0x394359,
  chrome = 0xb8c6ce,
  ink = 0x172131,
  warning = 0xff9e19
const seam = 0xff4a20,
  aqua = 0x54efc5

export function policeKit(unit: Unit) {
  const metal = new Batch(),
    red = new Batch(),
    blue = new Batch(),
    ruby = new Batch(),
    ice = new Batch()
  const p = profiles[unit.car.spec.shape],
    h = p.height + 0.123,
    nose = p.front_end,
    span = unit.tier === 2 ? 0.688 : 0.574
  metal.box([0, h - 0.052, -0.17], span * 2, 0.049, 0.255, ink)
  metal.box([0, h + 0.075, -0.17], span * 2, 0.02, 0.24, iron)
  metal.box([0, h, -0.17], 0.24, 0.117, 0.224, chrome)
  for (const s of [-1, 1]) {
    const c = s < 0 ? 0x2055ff : 0xff1235
    const lit = s < 0 ? blue : red,
      flare = s < 0 ? ice : ruby
    metal.box([s * 0.419, h - 0.1, -0.17], 0.081, 0.164, 0.218, ink)
    metal.box([s * (span * 0.5 + 0.06), h, -0.17], span - 0.12, 0.107, 0.221, c)
    for (let i = 0; i < 4; i++) {
      const x = s * (0.154 + ((span - 0.178) * i) / 3)
      lit.box([x, h, -0.17], 0.078, 0.122, 0.236, c, 2)
      for (const d of [-1, 1])
        lit.box([x, h, -0.17 + d * 0.119], 0.053, 0.068, 0.01, d > 0 ? 0xc9f4ff : 0xffddf6, 2)
    }
    const x = s * span * 0.74
    for (const z of [-0.29, -0.045]) {
      flare.quad(
        [x - 1.72, h - 0.94, z],
        [x + 1.72, h - 0.94, z],
        [x + 1.72, h + 0.94, z],
        [x - 1.72, h + 0.94, z],
        c,
        4,
      )
    }
    flare.quad([x, h - 0.91, -1.6], [x, h - 0.91, 1.35], [x, h + 0.91, 1.35], [x, h + 0.91, -1.6], c, 4)
    const offsetY = unit.tier === 2 ? 0.08 : 0
    const beam = nose + (unit.tier === 2 ? 0.131 : 0.094)
    metal.box([s * 0.43, 0.534 + offsetY, beam], 0.074, 0.495, 0.139, ink)
    metal.box([s * 0.43, 0.525 + offsetY, nose + 0.022], 0.081, 0.096, 0.235, iron)
    metal.box([s * 0.415, 0.664 + offsetY, beam + 0.073], 0.164, 0.046, 0.031, RGB(unit.spec.stripe))
    lit.box([s * 0.415, 0.664 + offsetY, beam + 0.099], 0.165, 0.051, 0.025, c, 2)
    lit.box([s * 0.327, 0.633 + offsetY, -p.rear_end - 0.006], 0.146, 0.043, 0.052, c, 2)
    if (unit.tier === 2) {
      metal.beam([s * 0.44, 0.65, beam], [s * 0.89, 0.63, beam - 0.08], 0.068, ink)
      metal.beam([s * 0.89, 0.63, beam - 0.08], [s * 0.91, 0.42, beam - 0.12], 0.068, ink)
    }
  }
  for (const y of [0.38, 0.56])
    metal.box([0, y + (unit.tier === 2 ? 0.08 : 0), nose + 0.09], 1.11, 0.056, 0.063, iron)
  metal.beam([0.325, h - 0.183, -0.44], [0.326, h + 0.403, -0.589], 0.019, ink)
  return { metal, red, blue, ruby, ice }
}

export function support(q: Structure, side: number) {
  const b = new Batch()
  const color = q.kind === 'freight' ? 0xe38027 : chrome
  const diff =
    ground(q.point.x, q.point.z) - ground(q.feet[side === -1 ? 0 : 1].x, q.feet[side === -1 ? 0 : 1].z)
  const top = 5.9 + diff
  for (const z of [-0.54, 0.54]) {
    b.box([0, top * 0.5, z], 0.22, top, 0.19, color)
    b.box([0, 0.15, z], 1.08, 0.3, 0.53, iron)
    for (let i = 0; i < 3; i++) {
      const y = 1.51 + i * 0.95
      b.beam([0, y, z], [0, y + 0.95, -z], 0.086, iron)
    }
    for (const y of [1.3, 4.5]) b.box([0, y, z], 0.29, 0.174, 0.248, seam, 2)
  }
  b.box([0, 0.77, 0], 1.06, 1.51, 1.28, ink)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const h = 0.21 + 0.44 * i
      b.beam([s * 0.49, h + 0.22, s * 0.665], [0, h, s * 0.665], 0.113, warning, 2)
      b.beam([-s * 0.49, h + 0.22, s * 0.665], [0, h, s * 0.665], 0.113, warning, 2)
    }
    b.box([0, 1.59, s * 0.64], 1.16, 0.099, 0.25, warning, 2)
    b.box([0, 3.04, s * 0.55], 0.58, 0.57, 0.174, seam, 2, Math.PI / 4)
    b.box([0, 3.09, s * 0.715], 0.085, 0.23, 0.043, ink)
    b.box([0, 2.88, s * 0.715], 0.088, 0.067, 0.041, ink)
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
    b.box([0, 1.08, 0], w * 0.79, 2.88, 1.39, ink)
    for (const s of [-1, 1]) {
      sign(
        b,
        { x: 0, z: s * 0.706, yaw: s === 1 ? Math.PI : 0 },
        1.08,
        w * 0.775,
        [1, 4, 8, 14][q.id % 4],
        2.71,
      )
      b.box([0, 2.53, s * 0.683], w * 0.8, 0.072, 0.092, 0x69c3ff, 2)
    }
  } else if (q.kind === 'truss') {
    b.box([0, 0.69, 0], w, 0.17, 1.78, 0xc38148)
    for (const s of [-1, 1]) {
      b.box([0, 1.89, s * 0.76], w, 0.079, 0.075, warning)
      for (let i = -q.span; i < q.span; i += 2.2) b.box([i, 1.35, s * 0.76], 0.09, 1.19, 0.074, iron)
      b.box([s * w * 0.235, 1.26, 0], w * 0.27, 0.92, 1.34, s > 0 ? 0x749f8f : 0x815443)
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
        b.box([x, 3.24, 1.15 * a], wide, 0.136, 0.157, iron)
        b.box([x, 0.62, 1.15 * a], wide, 0.136, 0.157, iron)
        b.box([x + a * wide * 0.455, 1.93, 0], 0.135, 2.81, 2.57, warning)
      }
    }
  }
  return b
}

export function item(kind: Rubble) {
  const b = new Batch()
  if (kind === 'barrier') {
    for (const s of [-1, 1]) {
      b.box([s * 0.73, -0.031, 0], 0.089, 0.89, 0.1, chrome)
      b.box([s * 0.73, -0.433, 0], 0.31, 0.093, 0.57, iron)
      b.box([s * 0.73, 0.481, 0], 0.129, 0.12, 0.141, warning, 2)
    }
    b.box([0, 0.144, 0], 2.12, 0.379, 0.18, 0xe1e7ef)
    for (let i = -2; i <= 2; i++)
      for (const d of [-1, 1]) {
        const x = i * 0.395,
          z = d * 0.096
        b.quad([x - 0.19, -0.04, z], [x, -0.04, z], [x + 0.19, 0.33, z], [x, 0.33, z], 0xf33124, 2)
      }
  } else if (kind === 'crate') {
    b.box([0, 0, 0], 1.06, 1.021, 1.12, 0x9c6744)
    for (const s of [-1, 1]) {
      for (const y of [-0.4, 0.4]) b.box([0, y, s * 0.575], 1.144, 0.13, 0.073, 0xc9864c)
      b.box([s * 0.373, 0, 0], 0.086, 1.07, 1.226, ink)
      b.box([s * 0.15, 0.098, s * 0.571], 0.281, 0.19, 0.022, 0xffdb8a)
    }
  } else {
    // Ribbed safety barrel with two reflective bands.
    for (let i = 0; i < 12; i++) {
      const vertex = (a: number, y: number, r = 0.399): Point => [
        Math.sin((a * Math.PI) / 6) * r,
        y,
        Math.cos((a * Math.PI) / 6) * r,
      ]
      const bands = [-0.51, -0.24, -0.124, 0.14, 0.285, 0.48]
      for (let j = 1; j < bands.length; j++) {
        const a = bands[j - 1],
          e = bands[j]
        b.quad(
          vertex(i, a),
          vertex(i + 1, a),
          vertex(i + 1, e),
          vertex(i, e),
          j % 2 ? 0xe34d15 : 0xffd999,
          j % 2 ? 0 : 2,
        )
      }
      b.quad(vertex(i, 0.48), vertex(i + 1, 0.48), vertex(i + 1, 0.48, 0.04), vertex(i, 0.48, 0.04), 0xde5019)
    }
    b.box([0, -0.442, 0], 0.924, 0.111, 0.938, ink)
  }
  return b
}

export function roadblock(b: Block) {
  const a = new Batch(),
    s = Math.sign(b.gap)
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
      a.box([x, 0.384, z], 0.133, 0.654, 0.155, aqua, 2)
    }
  }
  for (let i = 0; i < 3; i++) {
    const z = -8.4 - i * 2.4
    for (const k of [-1, 1]) a.beam([b.gap + k * 1.14, 0.096, z], [b.gap, 0.096, z + 0.6], 0.119, aqua, 2)
  }
  return a
}
