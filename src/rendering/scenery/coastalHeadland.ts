import type { Front } from '../frontage'
import { brass, circle, duct, lathe, rail, steel } from './kit'

const metal = 88,
  granite = 0x807b72,
  porcelain = 0xe8dab8,
  amber = 0xfeb973
// The source tower's gallery is a 7 m radius rim with a 4.27 m lantern.
// Close its open soffit, seat the posts and build diagonal storm bracing.
export function lanternRoom(a: Front) {
  const ring = (j: number, y: number, r: number) =>
    a.at(r * Math.cos((j * circle) / 24), y, r * Math.sin((j * circle) / 24))
  for (let j = 0; j < 24; j++) {
    const strip = (h: number, r: number, y: number, d: number, c: number, k: number) =>
      a.b.quad(ring(j, h, r), ring(j + 1, h, r), ring(j + 1, y, d), ring(j, y, d), c, k)
    strip(45, 6.93, 44.945, 4.49, granite, 0)
    strip(46, 6.947, 45.97, 4.11, rail, metal)
    strip(51.94, 5.94, 51.918, 4.11, steel, metal)
    if (j % 2 === 0) {
      a.b.beam(ring(j, 42.87, 4.86), ring(j, 45, 6.58), 0.163, steel, metal)
      a.b.beam(ring(j, 46.13, 4.39), ring(j + 2, 49, 4.39), 0.066, steel, metal)
      a.b.beam(ring(j + 2, 49, 4.39), ring(j, 51.93, 4.39), 0.066, steel, metal)
      a.b.beam(ring(j, 52, 5.89), ring(j, 55.92, 0.26), 0.071, brass, metal)
    }
  }
  // Narrow Fresnel rings line the lantern. Only two are emissive, leaving
  // the beam and warm core legible rather than washing the structure out.
  for (const h of [46.2, 47.33, 49, 50.67, 51.76]) {
    const lit = h === 47.33 || h === 50.67
    lathe(a, 0, 0, h - 0.068, h + 0.068, 4.362, 4.362, lit ? amber : rail, lit ? 2 : metal, 24)
  }
  lathe(a, 0, 0, 52.06, 52.33, 6.16, 5.72, steel, metal, 24)
  lathe(a, 0, 0, 51.93, 52.06, 6.16, 6.16, brass, metal, 24)
  // A glazed service door faces the approach.
  a.box(0, 11.71, -7.74, 2.85, 4.65, 0.45, granite, 23)
  a.box(0, 11.52, -7.998, 2.31, 4.24, 0.127, 0x4d6662, metal)
  a.box(0, 12.73, -8.073, 1.68, 1.16, 0.095, 0xc78d47, 20)
  a.box(0, 12.73, -8.159, 0.085, 1.16, 0.075, steel, metal)
  a.box(0, 14.03, -8.318, 3.41, 0.285, 1.52, steel, metal)
  for (const s of [-1, 1]) {
    a.box(s * 1.41, 12.41, -7.832, 0.41, 1.013, 0.57, steel, metal)
    a.panel(s * 1.41, 12.41, -8.142, 0.288, 0.779, amber, 2)
    a.b.beam(a.at(s * 1.43, 13.2, -7.58), a.at(s * 1.43, 13.95, -8.823), 0.096, brass, metal)
  }
}

export function seawall(a: Front) {
  // Keep the retaining blocks inside the real bedrock cap. The stepped
  // contour at the seaward edge runs back into the conical cut bank.
  const v = (j: number, y: number, r: number) =>
    a.at(Math.sin((j * circle) / 44) * r, y, -r * Math.cos((j * circle) / 44))
  for (let j = -12; j < 10; j++) {
    const p = (h: number, r: number) =>
      a.b.quad(v(j, h, r), v(j + 1, h, r), v(j + 1, 10.09, r), v(j, 10.09, r), granite, 23, 5.3, 10.09 - h)
    p(5, 37.49)
    p(8.73, 36.11)
    a.b.quad(
      v(j, 10.09, 37.49),
      v(j + 1, 10.09, 37.49),
      v(j + 1, 10.09, 36.11),
      v(j, 10.09, 36.11),
      porcelain,
    )
    a.b.beam(v(j, 10.04, 36.55), v(j, 11.11, 36.55), 0.082, rail, metal)
    a.b.beam(v(j, 11.11, 36.55), v(j + 1, 11.11, 36.55), 0.079, steel, metal)
    if (!(j % 4)) {
      a.b.beam(v(j, 10.04, 36.55), v(j, 12.61, 36.55), 0.149, steel, metal)
      a.b.box(v(j, 12.76, 36.55), 0.47, 0.56, 0.47, amber, 2)
      a.b.box(v(j, 13.066, 36.55), 0.66, 0.105, 0.65, steel, metal)
    }
  }
  for (const j of [-12, 10])
    a.b.quad(v(j, 8.74, 36.11), v(j, 8.74, 37.49), v(j, 10.09, 37.49), v(j, 10.09, 36.11), granite)
  a.b.beam(v(10, 10.04, 36.55), v(10, 11.11, 36.55), 0.082, rail, metal)
  // Signal hut porch and rainwater downpipe. The cape at radius 17 m
  // is ~9.30 m above the tower reference, so the steps start below 9.3.
  for (let j = 0; j < 3; j++)
    a.box(15, 9.32 + j * 0.123, -8.91 + j * 0.381, 5.11, 0.61 + j * 0.246, 0.394, granite, 23)
  a.box(15, 9.47, -7.03, 5.19, 0.88, 2.056, granite, 23)
  for (const s of [-1, 1]) {
    a.box(15 + s * 2.31, 12.317, -7.74, 0.208, 4.838, 0.204, 0x88583f)
    a.b.beam(a.at(15 + s * 2.31, 13.66, -7.74), a.at(15 + s * 1.34, 14.68, -7.74), 0.088, 0x88583f)
  }
  a.box(15, 14.747, -7.32, 5.94, 0.304, 2.81, 0x905141, metal)
  duct(a.b, a.at(21.34, 9.19, -6.321), a.at(21.34, 15.64, -6.321), 0.146, rail, 8, metal)
  a.box(15, 14.457, -7.36, 0.56, 0.32, 0.56, amber, 2)
}
