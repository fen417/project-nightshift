import { addressVista } from './addressVistas'
import { random } from '../../../shared/roads'
import type { Front } from '../frontage'
import type { Point } from '../geometry'
import { brass, circle, duct, lathe, night } from './kit'

const bronze = 0xa88160,
  pearl = 0xe0c3a8,
  metal = 88
const podium = 10.76
const storey = 3.5
const seed = random(1917)
// Preserve the block line and random sequence. Distant forms and streamed
// railings must use the same radius, setback and exact hotel floor heights.
export const resortLots = Array.from({ length: 15 }, (_, id) => {
  const main = id % 4 === 0
  const width = main ? 53 : 34 + seed() * 18
  const tall = main ? 21 + seed() * 14 : 13 + seed() * 9
  const floors = Math.max(2, Math.round((tall - podium) / storey))
  return {
    id,
    main,
    width,
    floors,
    height: podium + floors * storey,
    levels: 4 + Math.floor(seed() * 13),
    radius: [5.7, 4.1, 6.3, 3.6][id % 4],
    segments: id % 4 === 3 ? 2 : 5,
    z: -292 + id * 60,
  }
})
type Lot = (typeof resortLots)[number]

// Run the same profile over the bow of each wing, from the entrance
// to the return on the side street. Out is a radial extrusion in metres.
function corner(a: Front, lot: Lot, side: number) {
  const { radius: r, width, segments: n } = lot
  return (j: number, y: number, out = 0): Point => {
    if (j === 0) return a.at(side * (lot.main ? 5.8 : 4.74), y, 1 - out)
    if (j === n + 2) return a.at(side * (width * 0.5 + out), y, 12.2)
    if (j === n + 3) return a.at(side * (width * 0.5 + out), y, 27)
    const angle = (circle * 0.25 * (j - 1)) / n
    return a.at(
      side * (width * 0.5 - r + (r + out) * Math.sin(angle)),
      y,
      1 + r - (r + out) * Math.cos(angle),
    )
  }
}

export function resortShell(a: Front, lot: Lot, wall: number, trim: number) {
  const { width, height, segments: n, main } = lot
  if (lot.id === 4) addressVista(a, 'sails', height)
  if (lot.id === 12) addressVista(a, 'wintergarden', height)
  const centre = main ? 5.8 : 4.74
  // The street arcade is a rectangular plinth. Only the floors above it
  // round the corners, leaving two accessible roof terraces at the turn.
  a.box(0, podium * 0.5 - 1, 17.3, width, podium + 2, 19.4, wall, 13)
  a.panel(0, (height + podium) / 2, 1, centre * 2, height - podium, wall, 13)
  a.panel(0, (height + podium) / 2, 27, width, height - podium, wall, 13)
  a.b.quad(
    a.at(-centre, height, 1),
    a.at(centre, height, 1),
    a.at(centre, height, 27),
    a.at(-centre, height, 27),
    wall,
  )
  for (const side of [-1, 1]) {
    const v = corner(a, lot, side)
    let length = 0
    for (let j = 0; j < n + 3; j++) {
      const p = v(j, podium),
        q = v(j + 1, podium),
        u = v(j, height),
        w = v(j + 1, height)
      const span = Math.hypot(q[0] - p[0], q[2] - p[2])
      a.b.quad(p, q, w, u, wall, 13, span, height - podium, length)
      length += span
      const inside = (k: number) => a.at(centre * side, height, 1 + (26 * k) / (n + 3))
      a.b.quad(u, w, inside(j + 1), inside(j), 0x76656b)
      // Shadow line and narrow luminous inlay below a continuous cornice.
      const band = (y: number, h: number, out: number, c: number, k = 0) =>
        a.b.quad(v(j, y, out), v(j + 1, y, out), v(j + 1, y + h, out), v(j, y + h, out), c, k)
      band(height - 0.12, 0.45, 0.34, pearl)
      band(height - 0.2, 0.104, 0.35, trim, main ? 2 : metal)
      a.b.quad(v(j, height + 0.33, 0.34), v(j + 1, height + 0.33, 0.34), w, u, bronze)
      a.b.quad(
        v(j, height - 0.2, 0.35),
        v(j + 1, height - 0.2, 0.35),
        v(j + 1, height - 0.2),
        v(j, height - 0.2),
        night,
      )
    }
    // Fluted finials rise from the central crown, with endcaps visible from the street.
    if (main || lot.id % 3 === 1) {
      const x = side * (main ? 3.49 : 3.04)
      const h = height + (main ? 0.52 : -1.61)
      a.box(x, h - 1.1, -0.08, 1.54, 3.1, 1.48, wall)
      a.box(x, h - 0.92, -0.84, 0.29, 2.71, 0.105, main ? 0xe75f93 : trim, 2)
      a.box(x, h + 0.53, -0.05, 1.64, 0.19, 1.6, bronze, metal)
    }
  }
}

// A three-surface slab and open bronze rails. The base wall sits two
// metres behind the guard. No coplanar panels share the glazing surface.
export function balconies(a: Front, lot: Lot) {
  const c = [0x56746c, 0x957561, 0x596c72][lot.id % 3]
  for (const side of [-1, 1]) {
    const at = corner(a, lot, side)
    const end = lot.segments + 2
    for (let floor = 0; floor < lot.floors; floor++) {
      const y = podium + 0.21 + floor * storey
      const reach = 2.29 - (lot.id % 3 === 1 ? floor * 0.16 : 0)
      const v = (j: number, h: number, out = reach) => at(j, y + h, out)
      const upright = (j: number) => a.b.beam(v(j, 0.05), v(j, 1.16), 0.044, bronze, metal)
      for (let j = 0; j < end; j++) {
        a.b.quad(v(j, -0.16, 0), v(j + 1, -0.16, 0), v(j + 1, -0.16), v(j, -0.16), 0xad9487)
        a.b.quad(v(j, 0.14, 0), v(j + 1, 0.14, 0), v(j + 1, 0.14), v(j, 0.14), pearl)
        a.b.quad(v(j, -0.16), v(j + 1, -0.16), v(j + 1, 0.14), v(j, 0.14), pearl)
        a.b.quad(v(j, 0.14), v(j + 1, 0.14), v(j + 1, 0.64), v(j, 0.64), c)
        a.b.quad(v(j, 1.06), v(j + 1, 1.06), v(j + 1, 1.15), v(j, 1.15), brass, metal)
        if ((floor === 0 && j % 3 !== 2) || (lot.main && floor % 3 === 0 && j === 0))
          a.b.quad(
            v(j, -0.12, reach + 0.02),
            v(j + 1, -0.12, reach + 0.02),
            v(j + 1, -0.04, reach + 0.02),
            v(j, -0.04, reach + 0.02),
            0xe99e69,
            2,
          )
        if (j === 0 || j === end - 1 || j % 2 === 1) upright(j)
      }
      for (const j of [0, end]) {
        a.b.quad(v(j, -0.16, 0), v(j, -0.16), v(j, 1.13), v(j, 1.13, 0), pearl)
      }
      // Intermediate balusters on straight spans. Inset bronze dividers
      // also mark the boundary between neighbouring rooms.
      const from = v(0, 0),
        to = v(1, 0)
      const count = Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / 2.8)
      for (let j = 1; j < count; j++) {
        const x =
          (lot.main ? 5.8 : 4.74) + (j / count) * (lot.width * 0.5 - lot.radius - (lot.main ? 5.8 : 4.74))
        a.box(side * x, y + 0.78, 1 - reach, 0.065, 0.71, 0.075, bronze, metal)
      }
    }
  }
}

// Recessed bistro seating under the hotel awnings, plus light pendants,
// striped canvas valances and period table lamps within the existing plot.
export function veranda(a: Front, lot: Lot) {
  for (const side of [-1, 1]) {
    const x = side * (lot.width * 0.5 - 7.71)
    const top = lot.id % 3 === 0 ? 3.66 : 3.29
    const ink = [0x765755, 0x506861, 0x756b53][lot.id % 3]
    const counter = lot.id % 3 === 2 && side > 0
    const at = (u: number, y: number, z: number) => a.at(x + u, y, z)
    a.box(x, 0.144, -1.61, 6.56, 0.16, 2.89, 0x785650, 12)
    const n = lot.id % 3 === 0 ? 9 : lot.id % 3 === 1 ? 3 : 5
    for (let j = 0; j < n; j++) {
      const left = -3.25 + j * (6.5 / n),
        right = left + 6.5 / n
      const c = lot.id % 3 === 1 ? (j === 1 ? 0x7c8b79 : ink) : j % 2 ? pearl : ink
      a.b.quad(
        at(left, top + 1.14, -0.22),
        at(right, top + 1.14, -0.22),
        at(right, top, -3.09),
        at(left, top, -3.09),
        c,
      )
      a.b.quad(
        at(left, top, -3.09),
        at(right, top, -3.09),
        at(right, top - 0.19, -3.09),
        at(left, top - 0.19, -3.09),
        c,
      )
    }
    for (const s of [-1, 1]) {
      const u = s * 3.15
      a.b.beam(at(u, top + 1.12, -0.16), at(u, top - 0.06, -3.09), 0.068, bronze, metal)
      a.b.beam(at(u, top - 1.05, -0.12), at(u, top - 0.06, -3.09), 0.052, bronze, metal)
      a.box(x + s * 1.73, top + 0.13, -1.34, 0.06, 1.21, 0.06, bronze, metal)
      lathe(a, x + s * 1.73, -1.34, top - 0.56, top - 0.36, 0.292, 0.11, ink, 0, 8)
      a.box(x + s * 1.73, top - 0.6, -1.34, 0.213, 0.14, 0.211, 0xffcd86, 2)
    }
    if (counter) {
      a.box(x, 0.75, -0.94, 5.18, 1.12, 1.16, ink)
      a.box(x, 1.29, -1.07, 5.42, 0.115, 1.48, pearl)
      for (let i = -2; i <= 2; i++) {
        const u = x + i * 0.97
        duct(a.b, a.at(u, 0.23, -2.11), a.at(u, 0.88, -2.11), 0.075, bronze, 7, metal)
        a.box(u, 0.92, -2.11, 0.48, 0.12, 0.48, ink)
        a.box(u, 1.44, -1.31, 0.12, 0.21, 0.12, 0xacddc1, 20)
      }
    } else {
      for (const dx of [-1.52, 1.52]) {
        const u = x + dx
        a.box(u, 0.6, -1.88, 0.18, 0.76, 0.18, bronze, metal)
        a.box(u, 1.02, -1.88, 1.22, 0.087, 0.81, pearl)
        a.box(u, 1.18, -1.88, 0.18, 0.244, 0.18, 0xe89952, 2)
        for (const s of [-1, 1]) {
          const seat = u + s * 0.961
          a.box(seat, 0.46, -1.88, 0.34, 0.49, 0.49, 0x674338)
          a.box(seat, 0.718, -1.88, 0.58, 0.1, 0.61, ink)
          a.box(seat + s * 0.25, 0.955, -1.88, 0.085, 0.46, 0.61, 0x9e785a)
        }
      }
    }
    // Framed tables on the first loggia, visible between the handrails.
    const cx = side * (lot.main ? 8.1 : 6.41)
    const y = podium + 0.35
    a.box(cx, y + 0.39, -0.19, 0.117, 0.78, 0.117, bronze, metal)
    a.box(cx, y + 0.77, -0.19, 1.06, 0.082, 0.69, pearl)
    a.box(cx, y + 0.954, -0.19, 0.16, 0.29, 0.16, 0xdf9957, 2)
  }
}
