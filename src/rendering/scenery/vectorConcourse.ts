import { type Front } from '../frontage'
import { type Batch } from '../geometry'
import { base, circle, duct, night, rail, steel, type Landscape } from './kit'

const metal = 88,
  cold = 0xc0ebf2,
  amber = 0xffc376
export const apronHeight = 24.39
// Secondary trusses under the main canopy, one closed triangular web per vault.
function vault(b: Batch, m: number) {
  const a = base(b, 1608, 285, Math.PI / 2, apronHeight)
  const rib = (j: number, inner: boolean) => {
    const t = (j * Math.PI) / 10
    return a.at(m - (inner ? 11.42 : 12) * Math.cos(t), 23.3 + (inner ? 9.1 : 10.8) * Math.sin(t), -10.92)
  }
  for (let j = 0; j < 10; j++) {
    b.beam(rib(j, true), rib(j + 1, true), 0.155, rail, metal)
    b.beam(rib(j, !!(j % 2)), rib(j + 1, !(j % 2)), 0.095, 0xb5996b, metal)
    if (j % 2) {
      const x = m - 12 * Math.cos((j * Math.PI) / 10)
      const y = 23.3 + 10.8 * Math.sin((j * Math.PI) / 10)
      b.beam(rib(j, false), a.at(x, y, 2.43), 0.138, steel)
      a.box(x, y - 0.21, -4.6, 0.14, 0.17, 7.88, amber, 2)
    }
  }
  // Real recessed crosswalk balcony above the boarding doors.
  a.box(m, 7.31, -9.6, 23, 0.86, 0.09, 0x366471, 20)
  a.box(m, 7.85, -9.6, 23, 0.125, 0.125, rail, metal)
  for (let j = -4; j <= 4; j++) a.box(m + j * 2.83, 7.39, -9.7, 0.118, 1.14, 0.16, steel)
  for (const side of [-1, 1]) {
    const x = m + side * 10.86
    a.box(x, 3.2, -8.76, 0.41, 6.42, 0.49, steel, metal)
    a.box(x, 0.43, -8.76, 1.09, 0.85, 0.91, rail)
    b.beam(a.at(x, 4.2, -8.76), a.at(x, 6.3, -5.82), 0.16, rail, metal)
    a.box(x, 3.1, -9.04, 0.17, 3.78, 0.11, cold, 2)
  }
}

// A turbine held by a floor stand just inside the open hangar doors.
export function serviceEngine(a: Front) {
  const ring = (i: number, r: number, z: number) =>
    a.at(r * Math.cos((i * circle) / 16), 3.56 + r * Math.sin((i * circle) / 16), z)
  for (let j = 0; j < 16; j++) {
    const p = (i: number, r: number, z: number) => ring(j + i, r, z)
    const tube = (r1: number, z1: number, r2: number, z2: number, ink: number) =>
      a.b.quad(p(0, r1, z1), p(1, r1, z1), p(1, r2, z2), p(0, r2, z2), ink, metal)
    tube(2.41, 5.3, 2.38, 8.3, 0xa3acb5)
    tube(2.38, 8.3, 1.73, 10.4, steel)
    tube(2.41, 5.3, 2.14, 5.09, 0x9da9b5)
    tube(2.14, 5.09, 2.07, 6.44, night)
    tube(2.07, 6.44, 0.02, 6.44, night)
    tube(0.51, 5.77, 0.02, 5.21, rail)
    a.b.quad(
      p(0, 0.49, 5.77),
      p(1, 0.49, 5.77),
      p(2, 2.07, 6.29),
      p(1.19, 2.07, 6.06),
      j % 2 ? 0x848d96 : 0x657580,
      metal,
    )
  }
  for (const s of [-1, 1]) {
    a.box(s * 2.69, 1.78, 6.79, 0.41, 3.26, 1.96, 0xbf7f3e)
    a.box(s * 2.51, 3.16, 6.79, 1.11, 0.3, 1.69, steel)
    a.box(s * 2.49, 0.4, 6.79, 2.06, 0.48, 5.41, 0xb69557)
    a.b.beam(a.at(s * 2.68, 2.76, 7.36), a.at(s * 2.68, 0.51, 9.12), 0.164, 0x8c6640)
    for (const z of [2.6, 12.3]) {
      a.box(s * 8, 13.51, z, 0.17, 7.63, 0.17, rail)
      a.box(s * 8, 9.71, z, 6.22, 0.23, 0.47, cold, 2)
    }
  }
  a.box(0, 0.47, 6.79, 5.2, 0.53, 0.59, steel)
  a.box(0, 12.73, 6.17, 45.69, 0.93, 1.37, 0xad7640, metal)
  for (const side of [-1, 1])
    duct(a.b, a.at(side * 1.34, 12.3, 6.17), a.at(side * 1.34, 8.41, 6.17), 0.065, rail, 6)
  a.box(0, 8.3, 6.17, 3.48, 0.59, 0.63, 0xd89941)
}

export function concourse(ctx: Pick<Landscape, 'detail'>) {
  // Group adjacent bays to share a draw without forcing an entire 264 m building resident.
  for (let first = -5; first <= 5; first += 3) {
    const end = Math.min(first + 2, 5)
    ctx.detail({
      id: 'vector-vault-' + first,
      x: 1604,
      z: 285 - 12 * (first + end),
      radius: 38,
      minTier: 2,
      reach: 207,
      build: (b) => {
        for (let j = first; j <= end; j++) vault(b, j * 24)
      },
    })
  }
}
