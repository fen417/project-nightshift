import { models, type Build } from '../../shared/catalog'
import { Batch, type Point } from './geometry'

const circle = Math.PI * 2
const V = (x: number, r: number, theta: number): Point => [x, r * Math.sin(theta), r * Math.cos(theta)]
const alloy = 0xb8bec1,
  dark = 0x353b43,
  cold = 0x737f89
type FaceStyle = [number, number, number, number, number]
/** Number of branches, swept angle, half-width at root/lip, machining family.
 * Shape-specific faces still honour every player's selected aftermarket rim. */
const stock: Record<string, FaceStyle> = {
  yarix: [10, 0.04, 0.024, 0.023, 0],
  volf: [5, 0.018, 0.021, 0.04, 1],
  verto: [5, 0.13, 0.026, 0.018, 2],
  hatch: [5, -0.09, 0.023, 0.015, 2],
  sedan: [8, 0.1, 0.019, 0.021, 3],
  fastback: [5, 0.2, 0.03, 0.039, 1],
  coupe: [6, -0.14, 0.024, 0.025, 3],
  suv: [6, 0.015, 0.031, 0.041, 4],
  gt: [10, 0.08, 0.015, 0.015, 3],
  sport: [5, 0.3, 0.029, 0.019, 2],
}
function stripe(m: Batch, x: number, r: number, t: number, reach: number, w: number, col: number) {
  m.quad(V(x, r, t), V(x, r + w, t), V(x, r + w, t + reach), V(x, r, t + reach), col)
}
function section(m: Batch, path: number[][], n: number, color: number, mode: number) {
  for (let i = 1; i < path.length; i++)
    for (let j = 0; j < n; j++) {
      const a = (j * circle) / n,
        b = ((j + 1) * circle) / n,
        [x0, r0] = path[i - 1],
        [x, r] = path[i]
      m.quad(V(x0, r0, a), V(x, r, a), V(x, r, b), V(x0, r0, b), color, mode)
    }
}
type Knot = [number, number, number, number]
function forged(m: Batch, angle: number, path: Knot[], paint: number, bright: number) {
  // Five cross-section points create a sculpted crown, satin flanks and
  // a narrow diamond-cut chamfer. Back/side faces keep openings dark.
  const knot = (row: Knot, side: number, dx: number) =>
    V(row[1] + dx, row[0], angle + row[2] + (side * row[3]) / row[0])
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1],
      q = path[i]
    const x = (a: Knot, s: number, d: number) => knot(a, s, d)
    for (const side of [-1, 1]) {
      m.quad(x(p, 0, 0.0033), x(q, 0, 0.0033), x(q, side * 0.77, 0.002), x(p, side * 0.77, 0.002), paint, 16)
      m.quad(
        x(p, side * 0.77, 0.002),
        x(q, side * 0.77, 0.002),
        x(q, side, -0.001),
        x(p, side, -0.001),
        bright,
        16,
      )
      m.quad(
        x(p, side, -0.001),
        x(q, side, -0.001),
        x(q, side * 0.93, -0.019),
        x(p, side * 0.93, -0.019),
        dark,
        0,
      )
    }
  }
}
function pressed(m: Batch, lip: number, edge: number, paint: number) {
  // Deep eight-window pressed face for the small city car. Each opening has an
  // actual rolled-over return; there is no opaque disc underneath the windows.
  const count = 8
  const levels = [
    [0.066, lip + 0.013, 0.013],
    [0.09, lip + 0.023, 0.025],
    [0.124, lip + 0.024, 0.098],
    [edge - 0.048, lip + 0.016, 0.15],
    [edge - 0.03, lip + 0.01, 0.12],
    [edge - 0.017, lip + 0.002, 0.003],
  ]
  for (let i = 0; i < count; i++) {
    const t = (i * circle) / count
    const v = (j: number, s: number, d = 0) => {
      const [r, x, g] = levels[j]
      return V(x + d, r, t + s * (Math.PI / count - g))
    }
    for (let j = 1; j < levels.length; j++) {
      m.quad(v(j - 1, -1), v(j - 1, 1), v(j, 1), v(j, -1), paint, 16)
      for (const side of [-1, 1]) {
        m.quad(v(j - 1, side), v(j, side), v(j, side, -0.012), v(j - 1, side, -0.012), cold, 16)
      }
    }
  }
  section(
    m,
    [
      [lip + 0.002, edge - 0.018],
      [lip + 0.007, edge - 0.011],
      [lip + 0.005, edge - 0.006],
    ],
    64,
    alloy,
    16,
  )
  section(
    m,
    [
      [lip + 0.013, 0.066],
      [lip + 0.018, 0.058],
      [lip + 0.012, 0.043],
    ],
    40,
    paint,
    16,
  )
}
export function heroWheelFace(m: Batch, b: Build, lip: number, edge: number, hub: number, paint: number) {
  const shape = models[b.id].shape
  const [count, sweep, h0, h1, form]: FaceStyle =
    b.rims === 1
      ? [8, 0.102, 0.014, 0.013, 2]
      : b.rims === 2
        ? [shape === 'suv' ? 6 : 5, -0.071, 0.028, 0.032, 4]
        : stock[shape]
  const bright = b.rims === 1 ? 0xeac895 : b.rims === 2 ? 0x829097 : shape === 'suv' ? 0x84909a : alloy
  if (form === 0) pressed(m, lip, edge, paint)
  else {
    // Dished rim: a raised outer flange, an inset graphite channel and the
    // machined return toward the spokes; all inside the stock tyre bead.
    section(
      m,
      [
        [lip + 0.0, edge - 0.006],
        [lip - 0.009, edge - 0.014],
        [lip - 0.019, edge - 0.02],
      ],
      64,
      bright,
      16,
    )
    section(
      m,
      [
        [lip - 0.019, edge - 0.02],
        [lip - 0.021, edge - 0.033],
        [lip - 0.016, edge - 0.035],
      ],
      64,
      dark,
      0,
    )
    for (let j = 0; j < count; j++) {
      const a = (j * circle) / count
      if (form === 2) {
        const split = 0.122
        forged(
          m,
          a,
          [
            [0.048, hub - 0.001, 0, h0],
            [0.09, hub - 0.003, sweep * 0.13, h0 * 1.2],
            [split, lip - 0.036, sweep * 0.36, h0 * 0.81],
          ],
          paint,
          bright,
        )
        for (const side of [-1, 1])
          forged(
            m,
            a,
            [
              [0.11, lip - 0.039, sweep * 0.31 + side * 0.054, h0 * 0.64],
              [0.163, lip - 0.031, sweep * 0.67 + side * 0.128, h1 * 0.64],
              [edge - 0.018, lip - 0.012, sweep + side * 0.18, h1],
            ],
            paint,
            bright,
          )
      } else {
        const toe = form === 4 ? 0.89 : form === 1 ? 1.14 : 0.95
        forged(
          m,
          a,
          [
            [0.045, hub + 0.001, 0, h0],
            [0.092, hub - 0.005, sweep * 0.08, h0 * 1.15],
            [0.139, lip - 0.042, sweep * 0.31, h0 * toe],
            [edge * 0.76, lip - 0.027, sweep * 0.63, h1 * 0.79],
            [edge - 0.016, lip - 0.012, sweep, h1],
          ],
          paint,
          bright,
        )
        if (form === 4 || form === 1) {
          // A recessed web offset behind each broad blade; not painted lines
          // on the same surface. OEM box section / aftermarket turbine.
          for (const side of [-1, 1])
            forged(
              m,
              a,
              [
                [0.106, hub - 0.009, side * 0.17, 0.0055],
                [edge * 0.73, lip - 0.042, sweep * 0.43 + side * 0.15, 0.008],
                [edge - 0.026, lip - 0.024, sweep + side * 0.16, 0.01],
              ],
              cold,
              paint,
            )
        }
      }
    }
  }
  // Original arc marks and four interrupted mold bands. Tire tread itself
  // stays shader-filtered rather than hundreds of high-frequency block meshes.
  for (let i = 0; i < 4; i++) {
    const a = (i * circle) / 4 + 0.11
    for (let k = 0; k < 5; k++) stripe(m, lip - 0.001, 0.285, a + k * 0.076, 0.052, 0.0038, 0x3f4348)
    for (let n = 0; n < 3; n++)
      stripe(m, lip - 0.002, 0.275 + n * 0.003, a + 0.46, 0.21 - n * 0.027, 0.0011, 0x31363a)
  }
  const nBolt = shape === 'yarix' || shape === 'hatch' ? 4 : 5
  for (let j = 0; j < nBolt; j++) {
    const t = (j * circle) / nBolt,
      yc = Math.sin(t) * 0.045,
      zc = Math.cos(t) * 0.045
    const P = (j: number, r: number, x: number): Point => [
      x,
      yc + r * Math.sin((circle * j) / 10),
      zc + r * Math.cos((circle * j) / 10),
    ]
    for (let k = 0; k < 10; k++)
      m.quad(
        P(k, 0.0148, hub + 0.014),
        P(k + 1, 0.0148, hub + 0.014),
        P(k + 1, 0.0095, hub + 0.012),
        P(k, 0.0095, hub + 0.012),
        dark,
        0,
      )
  }
}
export function fixedHeroBrake(b: Build) {
  const m = new Batch(),
    radius = 0.178 + 0.006 * b.mods.brakes
  const city = ['yarix', 'volf', 'verto'].includes(models[b.id].shape)
  const color = b.mods.brakes === 3 ? 0xe58e32 : b.mods.brakes ? 0xba3029 : city ? 0x718089 : 0xad423a
  // Single casting with an opposed-piston bridge, discernible pad slot and
  // a separate retaining spring. It is parented to the steering knuckle.
  const rings = [
    [-0.44, 0.008, 0.076, 0.087],
    [-0.32, 0.023, 0.065, 0.096],
    [-0.2, 0.026, 0.06, 0.102],
    [0.04, 0.028, 0.06, 0.102],
    [0.27, 0.024, 0.062, 0.098],
    [0.42, 0.01, 0.071, 0.089],
  ]
  const p = (i: number, q: number): Point => {
    const [a, w, x0, x1] = rings[i]
    const top = q === 0 || q === 1
    return V(q === 0 || q === 3 ? x0 : x1, radius + (top ? w : -0.048 + w * 0.18), Math.PI + a)
  }
  for (let i = 1; i < rings.length; i++)
    for (let j = 0; j < 4; j++)
      m.quad(p(i - 1, j), p(i, j), p(i, (j + 1) % 4), p(i - 1, (j + 1) % 4), j === 2 ? 0x494a48 : color, 17)
  for (const i of [0, rings.length - 1]) m.quad(p(i, 0), p(i, 1), p(i, 2), p(i, 3), color, 17)
  for (const a of [-0.18, 0.16]) {
    const c = V(0.103, radius - 0.009, Math.PI + a)
    const pin = (k: number, r: number, x: number): Point => [
      x,
      c[1] + r * Math.sin((k * circle) / 10),
      c[2] + r * Math.cos((k * circle) / 10),
    ]
    for (let j = 0; j < 10; j++) {
      m.quad(
        pin(j, 0.018, 0.098),
        pin(j + 1, 0.018, 0.098),
        pin(j + 1, 0.014, 0.105),
        pin(j, 0.014, 0.105),
        color,
        17,
      )
      m.quad(
        pin(j, 0.014, 0.105),
        pin(j + 1, 0.014, 0.105),
        pin(j + 1, 0.0001, 0.107),
        pin(j, 0.0001, 0.107),
        color,
        17,
      )
    }
  }
  const R = (y: number, z: number): Point => [0.109, y, -radius + z]
  m.beam(R(-0.034, 0.012), R(-0.026, 0.026), 0.0018, 0xaca89e)
  m.beam(R(-0.026, 0.026), R(0.028, 0.026), 0.0018, 0xaca89e)
  m.beam(R(0.028, 0.026), R(0.033, 0.012), 0.0018, 0xaca89e)
  return m
}
