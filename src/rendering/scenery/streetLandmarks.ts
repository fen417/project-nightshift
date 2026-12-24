// One-off street-scale silhouettes, attached to existing host parcels. No
// street furniture or supports encroach beyond the original frontage depth.
import type { Front } from '../frontage'
import { Print } from '../prints'

const bronze = 0x916847,
  stone = 0xb7a28a,
  slate = 0x304352
const ivory = 0xffdba4,
  jade = 0x58d9c9,
  amber = 0xffb561

// Structural rib with a second, thinner luminous inlay. Materials are from
// the city atlas, rather than new draw calls or expensive point lights.
const rib = (
  a: Front,
  x: number,
  y: number,
  z: number,
  u: number,
  v: number,
  w: number,
  size: number,
  color: number,
) => {
  a.b.beam(a.at(x, y, z), a.at(u, v, w), size, color)
}

export function astraGateway(a: Front, w: number) {
  // A stepped sunburst crown and a cinema marquee visible from the approach.
  const r = Math.min(w * 0.43, 8),
    base = 16.6
  for (let j = 0; j < 9; j++) {
    const t = (Math.PI * j) / 8
    const x = r * Math.cos(t),
      y = base + r * 0.57 * Math.sin(t)
    rib(a, 0, base, 3, x, y, 3, 0.21, bronze)
    a.b.beam(a.at(0, base, 2.85), a.at(x, y, 2.85), 0.085, ivory, 2)
  }
  for (let j = 0; j < 16; j++) {
    const t = (Math.PI * j) / 16,
      u = (Math.PI * (j + 1)) / 16
    a.b.beam(
      a.at(r * Math.cos(t), base + r * 0.57 * Math.sin(t), 3),
      a.at(r * Math.cos(u), base + r * 0.57 * Math.sin(u), 3),
      0.26,
      bronze,
    )
  }
  for (const s of [-1, 1]) {
    a.box(s * r * 0.82, 8.8, -0.94, 0.76, 5.6, 0.57, 0x6f393f)
    a.panel(s * r * 0.82, 8.8, -1.25, 0.12, 4.95, ivory, 2)
  }
}

export function northGallery(a: Front, w: number) {
  // North Line: fan-shaped steel-and-glass canopy, clock and trussed ends.
  const half = Math.min(w * 0.43, 9.0)
  const n = 10,
    z0 = -3.4,
    z1 = -0.05
  const height = (j: number) => 8.75 + 2.7 * Math.sin((Math.PI * j) / n)
  for (let j = 0; j < n; j++) {
    const x = -half + (2 * half * j) / n,
      u = -half + (2 * half * (j + 1)) / n
    const y = height(j),
      v = height(j + 1)
    a.b.quad(a.at(x, y, z0), a.at(u, v, z0), a.at(u, v, z1), a.at(x, y, z1), 0x577179, 22)
    rib(a, x, y, z0, u, v, z0, 0.22, slate)
    a.b.beam(a.at(x, y - 0.13, z0 - 0.02), a.at(u, v - 0.13, z0 - 0.02), 0.076, amber, 2)
    rib(a, x, y, z0, x, y, z1, 0.15, slate)
  }
  for (const s of [-1, 1]) {
    const x = s * half
    rib(a, x, 7.3, -0.7, x, 8.75, z0, 0.19, slate)
    a.box(x, 11.55, 1.0, 0.64, 5.85, 1.38, slate)
    a.panel(x, 11.55, 0.27, 0.14, 5.15, jade, 2)
  }
  a.box(0, 13.25, -0.2, 8.36, 2.15, 0.45, slate)
  a.label(0, 13.25, -0.44, 7.95, 1.95, Print.North)
}

export function marketCrown(a: Front, w: number) {
  // The Copper market is a single festive frontage with a tall illuminated
  // arched crest; the awnings and vendors under it are still the original lot.
  const r = Math.min(w * 0.465, 9.55)
  for (let j = 0; j < 16; j++) {
    const t = (Math.PI * j) / 16,
      u = (Math.PI * (j + 1)) / 16
    const x = r * Math.cos(t),
      y = 5.2 + 3.3 * Math.sin(t)
    const x1 = r * Math.cos(u),
      y1 = 5.2 + 3.3 * Math.sin(u)
    rib(a, x, y, -0.55, x1, y1, -0.55, 0.26, bronze)
    a.b.beam(a.at(x, y, -0.71), a.at(x1, y1, -0.71), 0.095, amber, 2)
    if (j % 2 === 0) {
      const yy = y - 0.6
      a.box(x, yy, -0.74, 0.28, 0.65, 0.28, 0x9a392b)
      a.box(x, yy, -0.9, 0.22, 0.43, 0.08, 0xff9656, 2)
    }
  }
  a.box(0, 6.37, -0.64, 9.46, 2.38, 0.4, 0x5c2b28)
  a.label(0, 6.37, -0.86, 9.16, 2.1, Print.Copper)
  for (const s of [-1, 1]) {
    a.box(s * r, 5.9, -0.32, 0.53, 2.2, 0.66, bronze)
    a.panel(s * r, 5.9, -0.68, 0.12, 1.74, amber, 2)
  }
}

export function sailsBeacon(a: Front) {
  // Silhouette of two copper sails with teal edge inlay and a dark stone
  // pedestal. Sits in the concert-hall lot, behind the existing forecourt.
  for (const s of [-1, 1]) {
    const m = s * 2.2
    a.box(m, 1.05, -21.6, 4.1, 2.1, 2.1, stone, 11)
    for (const side of [-1, 1]) {
      a.b.quad(
        a.at(m + s * 0.1, 2.1, -21.6 + side * 0.24),
        a.at(m + s * 3.6, 2.1, -21.6 + side * 0.24),
        a.at(m + s * 1.55, 8.8 - Number(s < 0), -21.6 + side * 0.24),
        a.at(m + s * 0.13, 10.7 - Number(s < 0), -21.6 + side * 0.24),
        0xb08b55,
        88,
      )
    }
    a.b.beam(a.at(m + s * 0.1, 2.1, -21.88), a.at(m + s * 0.13, 10.7 - Number(s < 0), -21.88), 0.14, jade, 2)
    rib(
      a,
      m + s * 0.13,
      10.7 - Number(s < 0),
      -21.88,
      m + s * 1.55,
      8.8 - Number(s < 0),
      -21.88,
      0.14,
      bronze,
    )
  }
  for (let j = 0; j < 6; j++) {
    a.box((j - 2.5) * 8.7, 0.06, -26.5, 4.2, 0.11, 0.17, 0x725d46)
    a.box((j - 2.5) * 8.7, 0.125, -26.5, 3.9, 0.035, 0.085, jade, 2)
  }
}

export function mirageCrown(a: Front, w: number, tall: number) {
  // The pier-facing hotel receives stepped, blue-green vertical fins and
  // warm layered canopy reveals, distinct from the repeating resort lots.
  const r = Math.min(w * 0.38, 19.5)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = s * (5.1 + j * 0.7),
        y = tall * 0.5 + 2.7 - j * 0.3,
        h = tall - 5.4 - j * 0.6
      a.box(x, y, -0.51, 0.42, h, 0.48, bronze)
      a.panel(x, y, -0.77, 0.14, h - 0.7, jade, 2)
    }
    a.box(s * r, 0.93, -4.5, 4.1, 0.59, 1.4, stone)
    a.box(s * r, 1.34, -4.5, 3.9, 0.34, 1.28, 0x42554a)
    a.box(s * (r - 2.7), 0.54, -4.5, 0.35, 1.08, 0.35, 0x453b38)
    a.box(s * (r - 2.7), 0.83, -4.5, 0.24, 0.28, 0.24, ivory, 2)
  }
  for (let j = -10; j < 10; j++) {
    const p = (i: number, y: number, z: number) => a.at(i * 1.12, y, z + 2.66 * (i / 10) ** 2)
    for (const [y, z] of [
      [5.4, -4.62],
      [5.17, -3.77],
      [4.94, -2.93],
    ])
      a.b.beam(p(j, y, z), p(j + 1, y, z), 0.105, ivory, 2)
  }
  a.box(0, tall * 0.64, -0.75, 3.45, 8.8, 0.52, slate)
  for (let j = 0; j < 3; j++)
    a.b.beam(
      a.at(-1.46, tall * 0.64 - 3.7 + j * 0.3, -1.03),
      a.at(1.46, tall * 0.64 - 3.7 + j * 0.3, -1.03),
      0.095,
      jade,
      2,
    )
  // Existing horizontal resort logo uses the shared atlas, not stretched text.
  a.label(0, tall * 0.64 + 1.1, -1.04, 3.1, 1.45, Print.Mirage)
}

export function radioMarker(a: Front, floor: number) {
  // Stone gateway marker, route-facing light channel, viewing bench, safe
  // inside the footprint of the existing belvedere.
  a.box(-3.8, floor + 1.65, -0.85, 0.95, 3.3, 0.73, 0x8c9182, 11)
  a.box(-3.8, floor + 3.33, -0.85, 1.1, 0.17, 0.86, stone)
  a.panel(-3.8, floor + 1.68, -1.24, 0.12, 2.6, jade, 2)
  a.box(-1.75, floor + 2.77, -0.85, 3.5, 0.57, 0.64, 0x475753)
  a.label(-1.75, floor + 2.77, -1.19, 3.18, 0.52, Print.Telescope)
  a.box(2.7, floor + 0.28, 0.4, 3.25, 0.56, 0.65, 0x8e8b7e, 11)
  a.box(2.7, floor + 0.6, 0.4, 3.4, 0.13, 0.75, 0x9c7d54)
  a.box(2.7, floor + 0.92, 0.73, 3.25, 0.15, 0.17, 0x9c7d54)
}
