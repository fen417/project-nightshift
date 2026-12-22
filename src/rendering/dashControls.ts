import { printKey } from './keycaps'
import { Batch, type Point } from './geometry'
import { padded, panel, surface } from './trimGeometry'
export const black = 0x080b10,
  graphite = 0x252a30,
  satin = 0x9097a3
const tau = 2 * Math.PI
// A lathed control, with its axis facing the driver. Distances are measured
// from the illuminated front of the fascia, positive into the dashboard.
export function ring(
  m: Batch,
  x: number,
  y: number,
  z: number,
  r: number,
  section: number[][],
  color: number,
  kind = 23,
  n = 28,
) {
  surface(
    m,
    n,
    section.length - 1,
    (u, t) => {
      const [radius, depth] = section[Math.round(t * (section.length - 1))]
      return [x + Math.cos(tau * u) * r * radius, y + Math.sin(tau * u) * r * radius, z + depth]
    },
    color,
    kind,
    true,
  )
}

export function roundVent(m: Batch, x: number, y: number, z: number, r: number, radial = false, spin = 0) {
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [1.13, 0.049],
      [1.128, 0.01],
      [1.06, 0.002],
      [0.98, 0],
    ],
    graphite,
  )
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [1.057, 0.002],
      [1.02, -0.001],
      [0.957, -0.001],
      [0.921, 0.002],
    ],
    radial ? 0x797f89 : 0xc7ccd3,
    13,
  )
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [0.93, 0.001],
      [0.913, 0.005],
      [0.878, 0.01],
      [0.013, 0.011],
    ],
    black,
    0,
  )
  const at = (dx: number, dy: number, dz: number): Point => [
    x + r * (dx * Math.cos(spin) - dy * Math.sin(spin)),
    y + r * (dx * Math.sin(spin) + dy * Math.cos(spin)),
    z + dz,
  ]
  if (radial) {
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3 + 0.032
      m.beam(
        at(0.089 * Math.cos(a), 0.089 * Math.sin(a), 0.008),
        at(0.903 * Math.cos(a), 0.903 * Math.sin(a), 0.008),
        r * 0.045,
        0x485061,
        23,
      )
    }
  } else {
    for (let j = -2; j <= 2; j++) {
      const f = j * 0.303,
        reach = Math.sqrt(0.802 - f * f)
      m.quad(
        at(-reach, f, 0.009),
        at(reach, f, 0.009),
        at(reach, f + 0.036, 0.003),
        at(-reach, f + 0.036, 0.003),
        0x373e46,
        23,
      )
      m.beam(at(-reach, f + 0.038, 0.003), at(reach, f + 0.038, 0.003), 0.00095, 0x494f58, 23)
    }
  }
  m.beam(
    at(radial ? -0.91 : -0.32, 0, 0),
    at(radial ? 0.91 : 0.32, 0, 0),
    radial ? 0.0043 : 0.0035,
    radial ? 0x9da6b0 : 0x979da3,
    13,
  )
}

export function slotVent(
  m: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  vertical: boolean,
  edge = 0x393e45,
) {
  panel(m, [x, y, z], w + 0.011, h + 0.012, 0.062, 0.012, edge)
  panel(m, [x, y, z - 0.002], w, h, 0.005, 0.009, black, 0)
  if (vertical) {
    for (let j = -2; j <= 2; j++) {
      const u = x + j * w * 0.174
      m.box([u, y, z - 0.004], 0.004, h * 0.92, 0.008, 0x484f58, 23)
    }
    m.box([x, y + 0.003, z - 0.011], 0.023, 0.009, 0.01, satin, 13)
  } else {
    for (let j = -3; j <= 3; j++) {
      const v = y + j * h * 0.128
      m.box([x, v, z - 0.004], w * 0.952, 0.004, 0.008, 0x3c444b, 23)
    }
    m.box([x, y, z - 0.011], 0.031, 0.009, 0.01, satin, 13)
  }
}

export function button(
  m: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  legend: number | [string, number],
  key = graphite,
) {
  panel(m, [x, y, z], w, h, 0.011, Math.min(0.004, h * 0.26), key)
  if (Array.isArray(legend)) printKey(m, legend[0], x, y, z - 0.0007, w * 0.83, h * 0.81, legend[1], key)
  else if (legend) m.box([x, y + 0.0004, z - 0.0005], w * 0.334, 0.0014, 0.0007, legend, 3)
}

export function hazard(m: Batch, x: number, y: number, z: number, solid = false) {
  if (!solid) panel(m, [x, y, z], 0.039, 0.023, 0.014, 0.005, 0x282b30)
  const face = z - 0.001
  if (solid)
    for (let i = 0; i < 2; i++)
      m.quad(
        [x - 0.016 + i * 0.016, y - 0.01, face],
        [x + i * 0.016, y - 0.01, face],
        [x + i * 0.001, y + 0.012, face],
        [x - 0.001 + i * 0.001, y + 0.012, face],
        0xa52420,
        23,
      )
  const a: Point = [x - 0.008, y - 0.006, z - 0.002],
    b: Point = [x + 0.008, y - 0.006, z - 0.002],
    c: Point = [x, y + 0.006, z - 0.002]
  m.beam(a, b, 0.0012, solid ? 0xffb9a4 : 0xe73627, 3)
  m.beam(b, c, 0.0012, solid ? 0xffb9a4 : 0xe73627, 3)
  m.beam(c, a, 0.0012, solid ? 0xffb9a4 : 0xe73627, 3)
}

export function rotary(
  m: Batch,
  x: number,
  y: number,
  z: number,
  r: number,
  face = graphite,
  rim = satin,
  marker = 0,
) {
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [1.089, 0.009],
      [1.083, -0.001],
      [0.921, -0.004],
      [0.86, -0.002],
    ],
    black,
    0,
    24,
  )
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [0.962, 0.002],
      [0.945, -0.013],
      [0.901, -0.016],
      [0.783, -0.017],
    ],
    rim,
    13,
    24,
  )
  padded(m, [x, y, z - 0.016], [r * 0.816, r * 0.816, 0.003], face, 23, 0.92, undefined, 12)
  if (marker) m.box([x, y + r * 0.518, z - 0.0195], 0.002, 0.29 * r, 0.001, marker, 3)
}

export function climate(
  m: Batch,
  x: number,
  y: number,
  z: number,
  r: number,
  trim: number,
  paddle = false,
  temperature = false,
) {
  rotary(m, x, y, z, r, paddle ? 0x434951 : 0x282e36, paddle ? 0x787e85 : 0xaab1ba, paddle ? 0 : trim)
  for (let i = -8; i <= 8; i++) {
    const a = i * 0.283
    const at = (w: number): Point => [x + Math.sin(a) * r * w, y + Math.cos(a) * r * w, z - 0.005]
    m.beam(
      at(1.124),
      at(i % 4 ? 1.207 : 1.29),
      temperature ? 0.0018 : 0.0011,
      temperature ? (i < 0 ? 0x365dba : 0xe05434) : i % 4 ? 0x73818e : trim,
      3,
    )
  }
  if (paddle) {
    const d = temperature ? 0.56 : x > 0 ? 0.49 : -0.12
    const a: Point = [x - d * r, y - 0.65 * r, z - 0.023],
      b: Point = [x + d * r, y + 0.65 * r, z - 0.023]
    m.beam(a, b, 0.006, 0x828892, 23)
    m.beam([a[0], a[1], a[2] - 0.006], [b[0], b[1], b[2] - 0.006], 0.0016, 0xafb3ba, 13)
  } else {
    m.box([x, y, z - 0.019], 0.018, 0.0014, 0.001, 0x6f7684, 13)
    m.box([x, y - 0.006, z - 0.019], 0.008, 0.0012, 0.001, trim, 3)
  }
}
