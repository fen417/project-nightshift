import { roads } from '../../../shared/roads'
import type { Front } from '../frontage'
import { type Batch } from '../geometry'
import { base, circle, duct, night, rail, steel, type Landscape } from './kit'

const alloy = 88,
  yellow = 0xd29c43,
  iron = 0x76503b
export const quarryCentre = { x: -912, z: -952, yaw: -0.21 }

// Use a common profile for wall and shelf vertices. Blasted seams follow the
// same contour up several benches, with a fresh cut exposing brighter rock.
export function benches(a: Front) {
  const count = 24
  const path = (i: number, level: number, top: boolean) => {
    const phi = (circle * i) / count
    const lip = top ? 3 : 0
    const radius =
      46 - 7.1 * level - lip + 2.24 * Math.sin(5 * phi + 0.4) + 1.8 * Math.cos(7 * phi - 0.2 * level)
    const h = top ? level + 1 : level
    const y = h === 0 ? -2.7 : h * 4.9 + 0.52 * Math.sin(3 * phi + 0.38 * h)
    return a.at(radius * Math.cos(phi) * 0.94, y, radius * Math.sin(phi) * 1.23)
  }
  const face = [0x857266, 0x7f7061, 0x595951, 0x897968, 0x72685e, 0x8f7c68]
  for (let i = 0; i < count; i++)
    for (let l = 0; l < 5; l++) {
      const first = path(i, l, true),
        last = path(i + 1, l, true)
      a.b.quad(path(i, l, false), path(i + 1, l, false), last, first, face[(i * 5 + l * l) % face.length], 14)
      const summit = a.at(0, 25, 0)
      a.b.quad(
        first,
        last,
        l === 4 ? summit : path(i + 1, l + 1, false),
        l === 4 ? summit : path(i, l + 1, false),
        0xa9957d,
        14,
      )
      if (l === 2 && i % 3 === 2) {
        a.b.box(first, 0.26, 2.78, 0.26, rail)
        a.b.box([first[0], first[1] + 1.48, first[2]], 0.68, 0.37, 0.61, 0xffc370, 2)
      }
    }
}

// Rigid haul truck with a concave steel body and over-cab rock guard.
function haulTruck(b: Batch) {
  const road = roads[21],
    p = road.at(345, 35)
  const a = base(b, p.x, p.z, p.yaw - 0.13)
  a.box(0, -0.72, 0, 9.83, 1.88, 18.68, 0x665f57, 14)
  for (const side of [-1, 1]) {
    const x = side * 3.74
    a.box(x, 0.42, 0, 0.36, 0.4, 17.2, 0x857869)
    for (const z of [3.25, -3.42]) {
      const cx = side * 2.19
      const rim = (i: number, r: number, w: number) =>
        a.at(cx + side * w, 1.63 + r * Math.cos((circle * i) / 12), z + r * Math.sin((circle * i) / 12))
      for (let i = 0; i < 12; i++) {
        b.quad(rim(i, 1.41, -0.66), rim(i, 1.41, 0.6), rim(i + 1, 1.41, 0.6), rim(i + 1, 1.41, -0.66), night)
        for (const d of [-0.66, 0.6]) {
          b.quad(rim(i, 1.41, d), rim(i + 1, 1.41, d), rim(i + 1, 0.76, d), rim(i, 0.76, d), 0x302f2f)
          b.quad(rim(i, 0.76, d), rim(i + 1, 0.76, d), rim(i + 1, 0.01, d), rim(i, 0.01, d), 0xb2894e, alloy)
        }
      }
      duct(b, a.at(cx + side * 0.58, 1.63, z), a.at(cx + side * 0.75, 1.63, z), 0.45, iron, 8, alloy)
      a.box(cx + side * 0.75, 1.63, z, 0.09, 0.74, 0.74, yellow, alloy)
    }
    a.box(side * 1.64, 2.05, 0, 0.39, 0.78, 10.61, steel, alloy)
    const v = (u: number, h: number, z: number) => a.at(side * u, h, z)
    b.quad(v(2.26, 3.16, -5.2), v(3.11, 5.04, -6.41), v(3.11, 6.13, 2.06), v(2.26, 3.16, 1.13), yellow, alloy)
    b.beam(v(3.11, 5.04, -6.41), v(3.11, 6.13, 2.06), 0.15, yellow, alloy)
    for (let j = 0; j < 5; j++) {
      const f = j / 5
      b.beam(v(2.3, 3.15, -5.2 + 6.33 * f), v(3.14, 5.04 + 1.09 * f, -6.41 + 8.47 * f), 0.12, 0xb7782d, alloy)
    }
    a.box(side * 2.46, 3.33, 3.7, 0.91, 0.51, 4.6, yellow, alloy)
    a.box(side * 2.19, 2.21, 5.74, 0.98, 0.32, 0.18, 0xffd8a7, 2)
    a.box(side * 2.29, 1.17, -5.01, 0.67, 0.31, 0.19, 0xa12216, 2)
    a.box(side * 2.64, 4.21, 3.71, 0.12, 1.51, 0.12, yellow)
    a.box(side * 2.64, 4.99, 3.71, 0.12, 0.12, 3.91, yellow)
    for (const z of [1.82, 5.58]) a.box(side * 2.64, 4.21, z, 0.12, 1.61, 0.12, yellow)
    b.beam(v(2, 2.76, 1), v(2.26, 3.21, -3.49), 0.23, iron, alloy)
  }
  a.box(0, 2.19, 0.17, 3.79, 1.8, 10.66, steel)
  a.box(0, 2.37, 4.14, 4.17, 2.21, 3.03, yellow, alloy)
  a.box(0, 2.56, 5.7, 3.11, 1.33, 0.27, night)
  for (let i = 0; i < 5; i++) a.box(0, 2.06 + i * 0.237, 5.87, 3.02, 0.086, 0.13, rail, alloy)
  a.box(-0.86, 4.57, 3.82, 2.28, 2.23, 2.82, 0x485f66, 20)
  a.box(-0.86, 5.73, 3.82, 2.46, 0.23, 3.02, yellow, alloy)
  for (const x of [-1.97, 0.27]) for (const z of [2.43, 5.2]) a.box(x, 4.52, z, 0.16, 2.22, 0.16, rail)
  a.box(0, 3.12, -2.04, 4.59, 0.27, 6.32, 0x6b5034)
  b.quad(
    a.at(-2.26, 3.16, -5.2),
    a.at(-3.11, 5.04, -6.41),
    a.at(3.11, 5.04, -6.41),
    a.at(2.26, 3.16, -5.2),
    iron,
    alloy,
  )
  b.quad(
    a.at(-2.26, 3.16, 1.13),
    a.at(-3.11, 6.13, 2.06),
    a.at(3.11, 6.13, 2.06),
    a.at(2.26, 3.16, 1.13),
    yellow,
    alloy,
  )
  a.box(0, 6.16, 3.94, 6.21, 0.27, 4.17, yellow, alloy)
  a.box(1.49, 4.66, 3.61, 1.51, 2.46, 2.61, iron, 11)
  a.box(2.14, 6.48, 2.61, 0.32, 0.43, 0.31, 0xff951d, 18)
  // Perforated access ladder on the driver's side.
  for (const z of [4.38, 5.3]) a.box(-2.94, 2.41, z, 0.11, 3.93, 0.12, rail, alloy)
  for (let i = 0; i < 9; i++) a.box(-2.94, 0.72 + 0.39 * i, 4.84, 0.12, 0.11, 0.92, yellow)
}

function hopper(a: Front, x: number) {
  // The hopper discharges directly down from the existing conveyor headhouse.
  const corner = (j: number, w: number, h: number) =>
    a.at(
      x + Math.sign(Math.cos(((j + 0.5) * Math.PI) / 2)) * w,
      h,
      Math.sign(Math.sin(((j + 0.5) * Math.PI) / 2)) * w,
    )
  for (let i = 0; i < 4; i++) {
    a.b.quad(
      corner(i, 6.11, 29),
      corner(i + 1, 6.11, 29),
      corner(i + 1, 6.11, 17),
      corner(i, 6.11, 17),
      0x8d5f33,
      11,
      12,
      12,
    )
    a.b.quad(
      corner(i, 6.11, 17),
      corner(i + 1, 6.11, 17),
      corner(i + 1, 1.84, 9.38),
      corner(i, 1.84, 9.38),
      yellow,
      alloy,
    )
    for (let j = 0; j < 4; j++) {
      const v = (w: number, y: number) => {
        const p = corner(i, w, y),
          q = corner(i + 1, w, y)
        return [p[0] + ((q[0] - p[0]) * j) / 4, p[1], p[2] + ((q[2] - p[2]) * j) / 4] as [
          number,
          number,
          number,
        ]
      }
      a.b.beam(v(6.15, 29), v(6.15, 17), 0.21, iron, alloy)
      a.b.beam(v(6.15, 17), v(1.9, 9.35), 0.18, iron, alloy)
    }
    for (let j = 0; j < 3; j++) {
      a.b.beam(corner(i, 7.81, 17 + j * 5.4), corner(i + 1, 7.81, 17 + j * 5.4), 0.14, iron, alloy)
      a.b.beam(corner(i, 7.81, 17 + j * 5.4), corner(i + 1, 7.81, 22.4 + j * 5.4), 0.12, steel)
    }
  }
  for (const side of [-1, 1]) {
    a.box(x, 16.83, side * 7.03, 16.21, 0.47, 2.15, steel, alloy)
    a.box(x + side * 7.03, 16.83, 0, 2.15, 0.47, 11.91, steel, alloy)
  }
  a.box(x, 9.15, 0, 4.25, 0.83, 4.25, steel, alloy)
  for (const s of [-1, 1]) {
    a.box(x, 16.48, 7.91 * s, 8.9, 0.21, 0.31, 0xffbf7c, 2)
    a.box(x, 18.29, 7.91 * s, 15.61, 0.16, 0.13, yellow, alloy)
    for (let j = -3; j < 4; j++) a.box(x + j * 2.28, 17.62, 7.91 * s, 0.14, 1.61, 0.13, rail)
    a.box(x + s * 7.81, 18.27, 0, 0.11, 0.16, 15.61, yellow, alloy)
  }
}
export function quarryDetail(ctx: Pick<Landscape, 'detail'>) {
  const { x, z, yaw } = quarryCentre
  const p = roads[21].at(345, 35)
  ctx.detail({ id: 'quarry-hauler', x: p.x, z: p.z, radius: 12, minTier: 1, reach: 222, build: haulTruck })
  for (const station of [-61, 58])
    ctx.detail({
      id: 'quarry-crusher-' + station,
      x: x + Math.cos(yaw) * station,
      z: z - Math.sin(yaw) * station,
      radius: 15,
      minTier: 2,
      reach: 228,
      build: (b) => hopper(base(b, x, z, yaw), station),
    })
}
