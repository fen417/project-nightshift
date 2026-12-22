import { type Front } from '../frontage'
import { terrainBed } from './taigaTerrain'
import { duct, rail, steel } from './kit'

const bark = 0x664735,
  cedar = 0xb37c4c,
  knot = 0x775b47,
  ash = 0x996f4f
const amber = 0xffba62,
  granite = 0x777876

function grade(a: Front, x: number, z: number) {
  const [u, , v] = a.at(x, 0, z)
  return terrainBed(u, v) - a.y
}
function footing(a: Front, x: number, z: number, y: number, width: number) {
  const h = grade(a, x, z) - 0.28
  if (y > h) a.box(x, (h + y) * 0.5, z, width, y - h, width, granite, 14)
}
function lamp(a: Front, x: number, h: number, z: number) {
  a.box(x, h, z, 0.24, 0.46, 0.22, amber, 2)
  for (const y of [-0.24, 0.24]) a.box(x, h + y, z, 0.31, 0.061, 0.28, steel, 88)
  for (const dx of [-0.121, 0.121]) a.box(x + dx, h, z - 0.115, 0.027, 0.45, 0.028, rail, 88)
}
function stairs(a: Front, x: number, z: number, top: number, width: number) {
  // Each full tread has the same rise. The slope can rise *or* fall away from
  // the veranda, so stop only after the bottom tread enters both edges of the grade.
  const height = (step: number) => top - 0.18 * step
  const run = (step: number) => z - (step - 0.5) * 0.31
  let n = 1
  for (; n < 19; n++) {
    const h = height(n)
    const low = Math.min(grade(a, x - width / 2, run(n)), grade(a, x + width / 2, run(n)))
    if (h < low - 0.05) break
    a.box(x, h - 0.093, run(n), width, 0.186, 0.308, ash, 12)
    a.box(x, h - 0.02, run(n) - 0.13, width + 0.03, 0.062, 0.08, cedar)
  }
  if (n <= 1) return
  for (const sign of [-1, 1]) {
    const u = x + sign * (width * 0.5 - 0.06)
    a.b.beam(a.at(u, top - 0.28, z + 0.05), a.at(u, height(n) - 0.13, run(n)), 0.115, bark)
    if (n >= 5) {
      const end = run(n - 1)
      footing(a, u, end, height(n - 1), 0.25)
      a.box(u, height(n - 1) + 0.38, end, 0.13, 1.22, 0.13, bark)
      a.box(u, top + 0.38, z, 0.13, 1.22, 0.13, bark)
      a.b.beam(a.at(u, top + 0.95, z), a.at(u, height(n - 1) + 0.95, end), 0.076, cedar)
    }
  }
}

// Keep a small warm window, the veranda roof and its load-bearing timbers at range.
export function timberShell(a: Front, top: number, west: boolean) {
  const z = west ? -6.01 : -6.43
  const deep = -z - 3.45
  a.box(0, top - 0.14, z + deep * 0.5, 9.46, 0.28, deep, knot, 12)
  for (const x of [-4.26, -1.32, 1.38, 4.26]) {
    footing(a, x, z + 0.22, top, 0.46)
    a.box(x, top + 1.46, z + 0.22, 0.25, 2.92, 0.26, bark)
  }
  for (const side of [-1, 1]) {
    const edge = (x: number, u: number) => a.at(x * side, top + 3.92 - 0.208 * x, u)
    a.b.quad(edge(0, -3.39), edge(5.11, -3.39), edge(5.11, z - 0.47), edge(0, z - 0.47), 0x465250, 12)
    a.b.beam(edge(0, z - 0.47), edge(5.11, z - 0.47), 0.127, cedar)
  }
  a.box(0, top + 2.87, z + 0.22, 9.51, 0.27, 0.35, bark)
  for (const x of [-2.65, -0.63]) {
    a.box(x, top + 1.92, -3.52, 1.73, 1.45, 0.15, 0x283936)
    a.panel(x, top + 1.9, -3.61, 1.42, 1.18, west ? 0xc4935e : 0xf1b269, 20)
  }
}

export function timberJoinery(a: Front, top: number, west: boolean) {
  const z = west ? -6.01 : -6.43
  stairs(a, 2.58, z, top, 1.82)
  for (const x of [-4.26, -1.32, 1.38, 4.26]) {
    for (const y of [0.18, 2.23]) a.box(x, top + y, z + 0.22, 0.29, 0.17, 0.3, steel, 88)
    for (const sign of [-1, 1]) {
      if (Math.abs(x + sign) < 4.74)
        a.b.beam(a.at(x, top + 2.08, z + 0.22), a.at(x + sign * 0.82, top + 2.82, z + 0.22), 0.087, knot)
    }
  }
  for (const x of [-4.26, 1.38, 4.26]) lamp(a, x, top + 1.73, z - 0.028)
  for (const y of [0.34, 1.03]) a.box(-1.44, top + y, z + 0.22, 5.66, 0.128, 0.17, cedar)
  for (let j = 0; j < 16; j++) a.box(-4 + j * 0.335, top + 0.65, z + 0.22, 0.081, 0.73, 0.09, knot)
  for (const x of [-4.26, 4.26]) {
    a.box(x, top + 1.03, (z - 3.25) * 0.5, 0.15, 0.128, -z - 3.41, cedar)
    for (let j = 0; j < 7; j++) a.box(x, top + 0.53, z + 0.52 + (j * (-z - 4.1)) / 6, 0.09, 1.05, 0.09, knot)
  }
  for (const sign of [-1, 1]) {
    const edge = (x: number, t: number) => a.at(x * sign, top + 3.92 - 0.208 * x, t)
    for (let j = 0; j < 8; j++) {
      const x = 0.31 + j * 0.65
      a.b.beam(edge(x, -3.39), edge(x, z - 0.46), 0.045, rail, 88)
    }
    a.b.beam(edge(4.73, z + 0.22), edge(0, z + 0.22), 0.133, knot)
    a.b.beam(a.at(0, top + 2.91, z + 0.22), edge(2.14, z + 0.22), 0.108, cedar)
    a.b.beam(a.at(sign * 5.18, top + 3.37, -4.05), a.at(0, top + 5.67, -4.05), 0.133, knot)
    a.b.beam(a.at(sign * 5.18, top + 3.37, 4.05), a.at(0, top + 5.67, 4.05), 0.133, knot)
    for (let j = 0; j < 11; j++) {
      const y = top + 0.2 + j * 0.297
      a.box(sign * 4.61, y, 0, 0.138, 0.211, 7.37, j % 3 ? ash : knot, 12)
      if (j % 2) a.box(0, y, 3.46, 9.75, 0.228, 0.155, knot, 12)
    }
  }
  a.b.beam(a.at(0, top + 5.67, -4.09), a.at(0, top + 5.67, 4.17), 0.14, steel, 88)
  for (const x of [-2.65, -0.63]) {
    a.box(x, top + 1.22, -3.71, 1.84, 0.09, 0.33, knot)
    a.box(x, top + 2.68, -3.7, 1.86, 0.11, 0.27, ash)
  }
  if (!west) {
    for (const x of [-3.19, -1.64]) {
      a.box(x, top + 1.38, 3.58, 1.32, 1.57, 0.19, steel)
      a.panel(x, top + 1.38, 3.69, 1.12, 1.29, 0xd39153, 20)
      a.box(x, top + 1.38, 3.73, 0.083, 1.36, 0.09, ash)
    }
  }
}

export function hillDeck(a: Front, top: number, station: boolean) {
  stairs(a, 0.2, -2.03, top, 1.86)
  for (const side of [-1, 1]) {
    const x = side * 4.92
    for (const z of [-1.75, 0]) {
      footing(a, x, z, top, 0.26)
      a.box(x, top + 0.56, z, 0.13, 1.16, 0.15, bark)
    }
    for (const y of [0.55, 1.05]) a.box(x, top + y, 0.04, 0.13, 0.11, 3.72, cedar)
    lamp(a, x, top + 1.35, -1.75)
  }
  // Verge binoculars stand on the deck using the existing column and swivel.
  a.box(1.8, top + 1.23, 1.02, 0.38, 0.31, 0.27, steel, 88)
  for (const side of [-1, 1]) {
    const x = 1.8 + side * 0.149
    duct(a.b, a.at(x, top + 1.37, 0.81), a.at(x, top + 1.5, 1.34), 0.115, steel, 8, 88)
  }
  for (const x of [-4.35, -1.42]) {
    footing(a, x, 1.03, top, 0.38)
    a.box(x, top + 1.42, 1.03, 0.19, 2.89, 0.19, bark)
  }
  const shade = station ? 0x557281 : 0x8a5940
  a.box(-2.89, top + 2.84, 0.2, 3.55, 0.17, 2.73, shade, 11)
  a.box(-2.89, top + 2.69, -0.87, 2.1, 0.089, 0.135, 0xffc879, 2)
  for (const x of [-4.35, -1.42]) {
    a.b.beam(a.at(x, top + 1.92, 1.03), a.at(x, top + 2.83, -0.57), 0.082, knot)
    a.box(x, top + 2.74, 0.21, 0.16, 0.22, 2.72, cedar)
  }
  // Timber seat and lookout plaque.
  for (const x of [-3.81, -1.97]) a.box(x, top + 0.21, 0.39, 0.15, 0.47, 0.55, steel, 88)
  for (let i = 0; i < 3; i++) a.box(-2.89, top + 0.48, 0.19 + i * 0.2, 2.43, 0.074, 0.18, cedar)
  a.box(-2.89, top + 1.72, 1.03, 2.91, 1.18, 0.14, steel, 88)
  a.panel(-2.89, top + 1.72, 0.948, 2.62, 0.92, station ? 0x7487a6 : 0x4c775d)
  for (let i = 0; i < 8; i++) {
    const h = (n: number) => a.at(-4.07 + n * 0.29, top + 1.73 + 0.24 * Math.sin(n * 1.47), 0.929)
    a.b.beam(h(i), h(i + 1), 0.026, 0xe8be77)
  }
}
