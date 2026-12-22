import type { Front } from '../frontage'
import type { Batch, Point } from '../geometry'
import { base, brass, circle, duct, lathe, night, rail, steel, type Landscape } from './kit'

const rust = 0x884738,
  alloy = 88,
  cast = 0x625553,
  lamp = 0xffbd6e
// The roof uses the existing housing as a load-bearing base. The paired
// uptakes run through elbows to the scrubber caps at local x = ±41 m.
export function blastTop(a: Front) {
  for (const [lo, hi, r1, r2, ink] of [
    [44.1, 51, 8.6, 8.6, steel],
    [51, 57, 8.6, 6.4, rust],
    [57, 68, 6.4, 6.4, cast],
    [68, 73, 6.4, 3.45, rust],
    [73, 75, 3.45, 3.45, steel],
    [75, 77, 3.45, 0.1, cast],
  ])
    lathe(a, 7, 21, lo, hi, r1, r2, ink, alloy, 12)
  for (const h of [50, 66]) {
    lathe(a, 7, 21, h, h + 0.74, 10.06, 10.06, steel, alloy, 12)
    lathe(a, 7, 21, h + 0.74, h + 0.75, 10.06, 6.32, rail, alloy, 12)
    lathe(a, 7, 21, h + 1.97, h + 2.11, 9.94, 9.94, 0xf1ac56, 2, 12)
    for (let i = 0; i < 12; i++) {
      const t = (i * circle) / 12
      a.box(7 + 9.94 * Math.cos(t), h + 1.39, 21 + 9.94 * Math.sin(t), 0.13, 1.39, 0.13, brass)
    }
  }
  for (const side of [-1, 1]) {
    const h = side > 0 ? 70 : 80,
      x = side * 41
    const path = [
      a.at(7 + side * 4, 60, 21),
      a.at(7 + side * 12, 60, 21),
      a.at(7 + side * 16, 64, 21),
      a.at(7 + side * 16, h - 3, 21),
      a.at(7 + side * 19, h, 21),
      a.at(x - side * 3, h, 9),
      a.at(x, h - 3, 9),
      a.at(x, side > 0 ? 57 : 68, 9),
    ]
    for (let j = 0; j < path.length - 1; j++) {
      const p = path[j],
        q = path[j + 1]
      // Overlap the sockets at each bend so no cut end faces the road.
      const step = (t: number): Point => [
        p[0] + (q[0] - p[0]) * t,
        p[1] + (q[1] - p[1]) * t,
        p[2] + (q[2] - p[2]) * t,
      ]
      const d = 0.91 / Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])
      duct(a.b, step(-d), step(1 + d), 1.81, side > 0 ? rust : cast, 10, alloy)
      if (j % 2 === 0) duct(a.b, step(0.38), step(0.47), 2.14, rail, 10, alloy)
    }
  }
  a.box(7, 78, 21, 0.55, 2.72, 0.52, steel)
  a.box(7, 79.6, 21, 0.76, 0.61, 0.76, 0xff381d, 18)
}

// Meter faces and a red-spoked isolation valve sit just above the delivery line.
export function valve(a: Front, x: number, h: number, z: number) {
  const ring = (i: number, r: number, d: number) =>
    a.at(x + Math.cos((i * circle) / 12) * r, h + Math.sin((i * circle) / 12) * r, z + d)
  duct(a.b, a.at(x, h, z + 1.71), a.at(x, h, z - 0.24), 0.155, cast, 8, alloy)
  for (let j = 0; j < 12; j++) {
    a.b.beam(ring(j, 0.69, 0), ring(j + 1, 0.69, 0), 0.083, 0xc33e24, alloy)
    if (j % 3 === 0) a.b.beam(ring(j, 0, 0), ring(j, 0.68, 0), 0.055, 0xb5432a, alloy)
    const p = (i: number) => {
      const q = ring(i, 0.39, -0.08)
      q[1] += 1.28
      return q
    }
    const centre = a.at(x, h + 1.28, z - 0.08)
    a.b.quad(p(j), p(j + 1), centre, centre, 0xe1cc99)
    a.b.beam(p(j), p(j + 1), 0.041, steel, alloy)
  }
  a.b.beam(a.at(x, h + 1.28, z - 0.137), a.at(x - 0.21, h + 1.46, z - 0.137), 0.028, night)
  duct(a.b, a.at(x, h + 1.28, z + 0.41), a.at(x, h + 1.28, z - 0.074), 0.43, steel, 12, alloy)
  duct(a.b, a.at(x, h, z + 0.31), a.at(x, h + 1.28, z + 0.31), 0.09, rail, 8, alloy)
}

export function launder(a: Front, g: Batch) {
  // The trough connects both the glowing furnace aperture and the rail ladle.
  for (const side of [-1, 1]) {
    a.b.beam(a.at(side * 0.88, 8.25, 0.86), a.at(side * 0.88, 7.53, -10.4), 0.23, cast, alloy)
    a.b.beam(a.at(side * 2.87, 3.13, -3.89), a.at(side * 0.93, 7.39, -8.32), 0.18, rust, alloy)
    a.b.beam(a.at(side * 0.88, 8.04, 0.86), a.at(side * 0.88, 7.27, -10.36), 0.12, 0xec862a, 2)
  }
  a.b.quad(
    a.at(-0.89, 8.14, 0.94),
    a.at(0.89, 8.14, 0.94),
    a.at(0.89, 7.37, -10.36),
    a.at(-0.89, 7.37, -10.36),
    0xff7c1b,
    19,
  )
  const fall = (t: number, i: number) => {
    const radius = 0.52 - 0.25 * t
    return a.at(
      Math.cos((i * circle) / 8) * radius,
      7.46 - 2.16 * t * t,
      -10.08 - 2.41 * t + Math.sin((i * circle) / 8) * radius,
    )
  }
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 8; i++)
      a.b.quad(
        fall(j / 5, i),
        fall(j / 5, i + 1),
        fall((j + 1) / 5, i + 1),
        fall((j + 1) / 5, i),
        0xffac3e,
        19,
        1,
        0.2,
        0,
        j * 0.2,
      )
  g.quad(
    a.at(-1.92, 5.51, -13.91),
    a.at(1.92, 5.51, -13.91),
    a.at(2.84, 8.57, -13.91),
    a.at(-2.84, 8.57, -13.91),
    0xffb63c,
    27,
  )
}

// Stairs rise to the actual platform heights, switching direction at
// landings. Riser depth is uniform on each flight and steps span both stringers.
function staircase(a: Front) {
  const x = 21.8
  for (let n = 0; n < 2; n++) {
    const f = (i: number, dx = 0, dy = 0) =>
      a.at(
        x + dx,
        3.41 + n * 6.45 + (6.45 * i) / 31 + dy,
        n === 0 ? -6.22 - (9.11 * i) / 31 : -15.33 + (9.11 * i) / 31,
      )
    const shift = n === 0 ? -1.16 : 1.16
    for (let j = 1; j <= 31; j++) {
      const p = f(j, shift, -0.05)
      a.b.box(p, 1.97, 0.11, 0.34, j % 8 === 0 ? 0xbc863c : rail, alloy, a.p.yaw)
      if (j % 5 === 1)
        for (const s of [-1, 1]) {
          const dx = shift + s * 0.9
          a.b.beam(f(j, dx, -0.1), f(j, dx, 1.16), 0.062, brass)
        }
    }
    for (const s of [-1, 1]) {
      const dx = shift + s * 0.9
      a.b.beam(f(0, dx, -0.17), f(31, dx, -0.17), 0.17, steel, alloy)
      a.b.beam(f(0, dx, 1.16), f(31, dx, 1.16), 0.082, brass)
    }
  }
  a.box(x, 9.74, -16.33, 5.04, 0.27, 2.19, steel, alloy)
  for (const s of [-1, 1]) {
    a.box(x + s * 2.18, 4.94, -16.33, 0.43, 10.14, 0.43, cast, alloy)
    a.box(x + s * 2.18, -0.4, -16.33, 1.65, 1.81, 1.66, 0x6c6256)
    a.box(x + s * 2.18, 10.44, -17.34, 0.14, 1.36, 0.14, brass)
  }
  a.box(x, 11.13, -17.34, 4.53, 0.13, 0.13, brass)
  a.box(x, 9.54, -17.34, 3.81, 0.21, 0.13, lamp, 2)
}
export function processDetail(ctx: Pick<Landscape, 'detail'>) {
  for (const x of [230, -193]) {
    ctx.detail({
      id: 'works-platform-' + x,
      x: x - 21.8,
      z: -1307,
      radius: 11,
      minTier: 2,
      reach: 161,
      build: (b) => staircase(base(b, x, -1319, Math.PI)),
    })
  }
}
