import type { Front } from '../frontage'
import { Print } from '../prints'
import { rim } from './cityIcons'
import { platform, sawtooth } from './freightYards'
import { circle, lathe, night, rail, steel } from './kit'

const amber = 0xffb34e,
  ice = 0x7ddcef,
  chalk = 0xc1c9ca,
  orange = 0xca5734

// A staggered triangular shell keeps a visible pattern even in silhouette.
export function radar(a: Front) {
  const x = -5,
    z = 16
  a.box(0, 3.8, 17, 53, 7.6, 24, 0x596678, 11)
  a.box(0, 6.07, 17, 53.3, 1.87, 24.3, 0x83adc2, 20)
  a.box(0, 7.78, 17, 53.64, 0.42, 24.67, 0x36455d)
  for (const i of [-1, 0, 1]) platform(a, -7 + i * 10.45, 4.91, ice, !i)
  lathe(a, x, z, 7.84, 18, 11, 7.91, 0x717d8d, 11)
  lathe(a, x, z, 17.95, 20.84, 8.47, 8.47, steel)
  for (const low of [17.92, 20.53]) lathe(a, x, z, low, low + 0.28, 8.54, 8.54, ice, 2)
  const n = 20,
    rows = 9
  const p = (j: number, i: number) => {
    const u = ((i + j * 0.5) * circle) / n,
      v = Math.PI / 2 - (rows - j) * 0.268
    return a.at(
      x + 11.42 * Math.sin(u) * Math.cos(v),
      28.19 + 11.42 * Math.sin(v),
      z + 11.42 * Math.cos(u) * Math.cos(v),
    )
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const l = p(j, i),
        r = p(j, i + 1),
        top = p(j + 1, i),
        next = p(j + 1, i + 1)
      a.b.quad(l, r, top, top, (i + j) % 3 ? 0xc8e1e0 : 0xe2ebeb)
      if (j + 1 < rows) a.b.quad(r, next, top, top, (i + j) % 2 ? 0x99b7c5 : 0xb3ceda)
      a.b.beam(l, top, 0.056, rail)
      a.b.beam(r, top, 0.056, rail)
      a.b.beam(l, r, 0.056, rail)
    }
  for (let i = 0; i < 8; i++) {
    const at = (i * circle) / 8
    a.box(x + Math.cos(at) * 8.39, 19.31, z + Math.sin(at) * 8.39, 0.25, 2.72, 0.25, chalk)
  }
  a.box(18, 14, 14, 12, 14, 15, steel, 1)
  a.box(18, 20.94, 14, 12.82, 0.38, 15.82, rail)
  for (const side of [-1, 1]) {
    const h = 21 + side * 4,
      at = 18 + side * 3
    a.box(at, 21 + h / 2, 14, 0.32, h, 0.32, chalk)
    for (let i = 0; i < 3; i++) a.box(at, 21 + h - 3.3 * i, 14, 2.35, 0.22, 0.25, orange)
    a.box(at, 21 + h + 0.3, 14, 0.56, 0.58, 0.56, 0xff3f26, 18)
  }
  a.label(18, 12.57, 6.41, 9.82, 4.91, Print.Vector)
}

export function headframe(a: Front) {
  const hubX = -7,
    h = 33
  a.box(-7, 4.5, 13, 15.21, 9, 14.25, 0x746253, 11)
  a.box(12.6, 5, 14, 16.8, 10, 18.4, 0x654d47, 23)
  sawtooth(a, 2, 16.76, 4.8, 18.4, 10, amber, 12.6)
  platform(a, 12.6, 4.71, amber, true)
  for (const z of [6.41, 19.59]) {
    for (const s of [-1, 1]) {
      a.b.beam(a.at(hubX + s * 9.96, 0, z), a.at(hubX + s * 3.23, h, z), 0.62, orange)
      a.b.beam(a.at(hubX + s * 4.5, 30, z), a.at(hubX + s * 4.5, 38.2, z), 0.27, rail)
    }
    const corner = (j: number, side: number) => a.at(hubX + side * (8 - j), 10 + j * 4.9, z)
    for (let j = 0; j < 4; j++) for (const s of [-1, 1]) a.b.beam(corner(j, s), corner(j + 1, -s), 0.23, rail)
    a.b.beam(a.at(15, 12.4, z), a.at(hubX, h + 4.3, z), 0.13, night)
    a.b.beam(a.at(16, 12.4, z), a.at(hubX + 0.9, h + 4.3, z), 0.13, rail)
    rim(a, hubX, h, z, 4.58, 0.46, orange, 0, 24)
    rim(a, hubX, h, z - 0.31, 4.45, 0.15, amber, 2, 24)
    for (let j = 0; j < 10; j++) {
      const u = (j * circle) / 10
      a.b.beam(a.at(hubX, h, z), a.at(hubX + Math.cos(u) * 4.4, h + Math.sin(u) * 4.4, z), 0.17, orange)
    }
  }
  for (const y of [9, 18, 27.44, 38.44]) {
    const w = 22 - y * 0.24
    a.box(hubX, y, 13, w, 0.68, 15.6, steel)
    a.panel(hubX, y, 5.16, w, 0.23, amber, 2)
  }
  a.box(hubX, h, 13, 1.23, 1.23, 15.24, chalk)
  a.box(hubX, 39.21, 13, 0.59, 1.23, 0.59, 0xff382c, 18)
  a.label(12.6, 7.64, 4.68, 6.87, 3.23, Print.Foundry)
}

export function gasholder(a: Front) {
  const x = -12.5,
    z = 18,
    n = 18,
    r = 16.2
  const point = (j: number, y: number) =>
    a.at(x + r * Math.sin((j * circle) / n), y, z + r * Math.cos((j * circle) / n))
  lathe(a, x, z, 0, 4, 15.87, 15.87, 0x734d3f, 23, n)
  lathe(a, x, z, 4, 26.5, 14.56, 14.56, 0x586f78, 11, n)
  lathe(a, x, z, 26.5, 29.54, 14.56, 0, rail, 0, n)
  for (const bottom of [5, 24]) {
    lathe(a, x, z, bottom, bottom + 1.5, 14.66, 14.66, 0xb57441, 20, n)
    lathe(a, x, z, bottom + 1.49, bottom + 1.69, 14.71, 14.71, amber, 2, n)
  }
  for (let j = 0; j < n; j++) {
    a.b.beam(point(j, 0), point(j, 35), 0.33, 0x904933)
    for (let i = 0; i < 5; i++) {
      const y = i * 8.03 + 1.76
      a.b.beam(point(j, y), point(j + 1, y), 0.28, steel)
      if (i < 4) a.b.beam(point(j, y), point(j + 1, y + 8.03), 0.17, rail)
      if (i === 4 || i === 2) a.b.beam(point(j, y + 0.31), point(j + 1, y + 0.31), 0.09, amber, 2)
    }
    if (!(j % 3)) a.b.beam(point(j, 34.6), point(j, 35.52), 0.26, 0xef3a34, 18)
  }
  a.box(18, 7.87, 19, 25.3, 15.74, 28.6, 0x745248, 23)
  sawtooth(a, 3, 25.3, 4.7, 28.6, 15.74, amber, 18)
  a.panel(18, 12.33, 4.65, 24.4, 4.44, 0xe49047, 20)
  for (const x of [7, 13, 23, 29]) a.box(x, 8.5, 4.31, 0.49, 17, 0.76, rail)
  a.box(18, 8.5, 4.11, 26, 0.64, 2.76, steel)
  a.panel(18, 8.5, 2.69, 25.32, 0.21, amber, 2)
  a.label(18, 11.47, 4.54, 8.83, 4.12, Print.Mill)
  for (const x of [10.37, 18, 25.63]) platform(a, x, 4.61, amber, x === 18)
}

export function sorter(a: Front) {
  a.box(0, 6.46, 22.5, 51, 12.92, 24.37, steel, 11)
  sawtooth(a, 5, 51, 10.31, 24.37, 12.92, ice)
  a.box(0, 10.36, 22.5, 51.14, 2.57, 24.44, 0x73a4aa, 20)
  for (let i = -3; i <= 3; i++) {
    const x = i * 7.08
    platform(a, x, 10.23, i % 2 ? ice : amber, i === 1 || i === -2)
    a.box(x, 6.69, 7.41, 6.96, 0.35, 6.34, 0x73899e)
    a.panel(x, 6.69, 4.2, 6.96, 0.24, ice, 2)
    for (const s of [-1, 1]) {
      a.b.beam(a.at(x + s * 3.34, 6.8, 4.68), a.at(x + s * 3.34, 9.83, 10.29), 0.08, rail)
      a.box(x + s * 2.19, 0.026, 4.87, 0.14, 0.035, 9.16, 0xe5b454)
    }
  }
  // Loading bridge carried by two A frames. Keep the undercroft visibly open.
  for (const side of [-1, 1]) {
    const x = side * 24.92
    for (const z of [1.45, 11.32]) a.b.beam(a.at(x, 0, z), a.at(x, 21.16, 6), 0.62, orange)
    a.box(x, 0.5, 6.25, 2.74, 1, 11.38, steel)
  }
  for (const z of [4.11, 8.1]) {
    for (const y of [18.82, 22.8]) a.box(0, y, z, 53.35, 0.57, 0.53, orange)
    for (let i = 0; i < 16; i++) {
      const p = (i: number) => a.at((i - 8) * 3.22, i % 2 ? 18.82 : 22.8, z)
      a.b.beam(p(i), p(i + 1), 0.24, orange)
    }
  }
  a.box(0, 18.63, 6, 53.4, 0.48, 4.24, night)
  a.panel(0, 18.61, 3.86, 53.2, 0.15, amber, 2)
  a.box(16.71, 20.88, 6, 6.66, 5.38, 6.81, 0xd8b36b, 20)
  a.box(16.71, 23.71, 6, 7.21, 0.51, 7.37, steel)
  a.box(16.71, 18.53, 6, 7.21, 0.73, 7.37, orange)
}
