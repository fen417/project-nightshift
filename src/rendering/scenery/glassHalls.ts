import type { Front } from '../frontage'
import { Print } from '../prints'
import { lobby, rim } from './cityIcons'
import { gable } from './neighborhood'
import { night, rail, steel } from './kit'

const mint = 0x83ead1,
  gold = 0xffbf6d,
  bone = 0xd8c7a5,
  bronze = 0xa4784e

/** Closed elliptical vault, with the ribs, gables and the end window all
 * sharing a section. The central bay can read as one span even on Low. */
export function vault(
  a: Front,
  x: number,
  start: number,
  length: number,
  w: number,
  sill: number,
  rise: number,
  glass: boolean,
  tint: number,
) {
  const n = 16,
    end = start + length
  const p = (i: number, z: number, lift = 0) =>
    a.at(
      x - w * 0.5 * Math.cos((i * Math.PI) / n),
      sill + (rise + lift) * Math.sin((i * Math.PI) / n) + lift,
      z,
    )
  const floor = (i: number, z: number) => a.at(x - w * 0.5 * Math.cos((i * Math.PI) / n), sill, z)
  for (let j = 0; j < n; j++) {
    const l = p(j, start),
      r = p(j + 1, start)
    a.b.quad(
      l,
      r,
      p(j + 1, end),
      p(j, end),
      glass ? 0x346a74 : 0x788ba0,
      glass ? 22 : 11,
      (w * 1.4) / n,
      length,
    )
    for (const z of [start, end]) {
      a.b.quad(
        floor(j, z),
        floor(j + 1, z),
        p(j + 1, z),
        p(j, z),
        glass ? (j < 7 || j > 8 ? 0x4b958e : 0xdfae65) : 0x547488,
        20,
        w / n,
        rise,
      )
      a.b.beam(p(j, z), p(j + 1, z), 0.21, tint, 2)
    }
    if (j % 2 === 0) a.b.beam(l, p(j, end), 0.17, glass ? bone : rail)
    if (j) a.b.beam(p(j, start - 0.08), floor(j, start - 0.08), 0.11, bronze)
    if (j && j % 2 === 0) a.b.beam(a.at(x, sill, start - 0.22), p(j, start - 0.22), 0.075, bone)
    for (let i = 1; i <= 3; i++) {
      const z = start + (length * i) / 4
      a.b.beam(p(j, z, 0.06), p(j + 1, z, 0.06), 0.17, glass ? bronze : rail)
    }
  }
}

export function glasshouse(a: Front) {
  for (const i of [-1, 0, 1]) {
    const x = i * 22.68,
      central = !i,
      w = central ? 25.72 : 19.35
    const h = central ? 12 : 7.64,
      z = central ? 5 : 8.2,
      d = 29.12 - z
    a.box(x, h / 2, z + d / 2, w, h, d, 0x275458, 22)
    a.box(x, 1.32, z + d / 2, w + 0.29, 2.64, d + 0.21, 0x7d5a50, 23)
    for (let i = -4; i <= 4; i++) {
      const at = x + (i * (w - 0.5)) / 8
      a.box(at, h / 2, z - 0.3, 0.34, h, 0.62, bronze)
      a.panel(at, h * 0.55, z - 0.64, 0.11, h * 0.83, mint, 2)
    }
    a.box(x, h - 0.29, z + d / 2, w + 0.44, 0.67, d + 0.65, bronze)
    a.box(x, h - 0.09, z + d / 2, w + 0.47, 0.13, d + 0.74, gold, 2)
    vault(a, x, z - 0.16, d + 0.32, w, h, central ? 11.3 : 7.1, true, mint)
    if (central) {
      lobby(a, 14.8, 4.3, gold)
      a.label(0, 8.26, 4.18, 11.26, 5.61, Print.Glasshouse)
      a.box(0, 23.72, z + d / 2, 0.41, 0.65, d + 1.1, bronze)
      for (let j = 0; j < 8; j++) a.box(0, 24.41, z + (j * d) / 7, 0.2, 1.74, 0.2, gold, 2)
    } else {
      a.box(x, 0.46, 4.27, 18.8, 0.92, 4.75, 0x817268, 12)
      for (const v of [-6.4, 0, 6.4]) a.tree(x + v, 4.24, 8 + v * 0.24, 2, v)
    }
  }
}

export function fanTheatre(a: Front) {
  const red = 0xff6359,
    facade = 0x8a4347,
    goldLeaf = 0xc79253
  a.box(0, 9.63, 19.85, 46.8, 19.26, 20.74, facade, 23)
  a.box(0, 13, 20, 23, 26, 18, steel, 11)
  a.box(0, 5.74, 10, 43, 11.48, 8.5, 0x633941, 22)
  // Ribbed fan over the portico: pairs of folded sheets catch opposing light.
  const leaf = (j: number, tip: boolean) => {
    const f = j / 18
    const reach = tip ? 26.5 + Math.cos(j * Math.PI) * 0.6 : 7.7
    return a.at(Math.sin(f) * reach, 4.4 + Math.cos(f) * reach, (tip ? 6.34 : 4.29) + Math.cos(j * Math.PI))
  }
  for (let j = -18; j < 18; j++) {
    const p = leaf(j, true),
      q = leaf(j + 1, true)
    a.b.quad(leaf(j, false), leaf(j + 1, false), q, p, j % 2 ? facade : 0xb26f4d, 11, 1.8, 19)
    a.b.beam(p, q, 0.16, gold, 2)
    if (j % 2 === 0) a.b.beam(leaf(j, false), p, 0.21, j % 6 ? goldLeaf : red, j % 6 ? 0 : 2)
  }
  for (const s of [-1, 1]) {
    const x = s * 22.4
    a.box(x, 10, 8, 4.63, 20, 7, facade, 23)
    for (let j = -1; j <= 1; j++) a.box(x + 1.41 * j, 11, 4.44, 0.27, 20 - 2 * Math.abs(j), 0.45, gold, 2)
    for (let i = 0; i < 3; i++) a.box(x, 20 + i * 0.93, 8, 4.92 - i, 1.01, 7.47 - 1.2 * i, goldLeaf)
    a.label(s * 15.42, 7.6, 5.42, 4.91, 9.82, s > 0 ? Print.Eclipse : Print.Tide)
    for (const dx of [-3.04, 3.04]) {
      a.box(s * 15.42 + dx, 5.89, 4.35, 0.84, 11.78, 1.19, bone)
      a.panel(s * 15.42 + dx, 6, 3.73, 0.26, 11.46, gold, 2)
    }
  }
  lobby(a, 21.47, 5.47, gold, 4.41)
  a.box(0, 5.68, 2.91, 22.06, 1.97, 4.35, facade)
  a.box(0, 6.51, 2.91, 22.34, 0.32, 4.56, red, 2)
  for (let j = -12; j <= 12; j++) a.panel(j * 0.85, 5.67, 0.69, 0.31, 0.31, gold, 2)
  rim(a, 0, 13.57, 2.83, 5.41, 0.28, gold)
  a.label(0, 13.53, 2.68, 9.52, 4.85, Print.Astra)
}

export function lodge(a: Front) {
  a.box(0, 4, 13, 32.5, 8, 16, 0x815541, 13)
  lobby(a, 14.6, 4.04, gold)
  gable(a, 0, 4.5, 33.58, 17, 8, 15.64, gold)
  for (let j = -6; j <= 6; j++) {
    const h = 14.72 - 2.21 * Math.abs(j)
    a.box(j * 2.34, 8 + h / 2, 4.9, 0.35, h, 0.48, night)
  }
  for (const s of [-1, 1]) {
    a.b.beam(a.at(16.7 * s, 7.88, 4.19), a.at(0, 23.43, 4.19), 0.32, bronze)
    a.b.beam(a.at(7.86 * s, 0, 2.56), a.at(15.78 * s, 8.42, 4.32), 0.35, bronze)
    for (const z of [6, 13, 20]) a.b.beam(a.at(14.72 * s, 0, z), a.at(16.72 * s, 8, z), 0.32, bone)
  }
  a.box(9.38, 15.94, 15, 2.1, 9.1, 2.1, rail, 12)
  a.box(9.38, 20.57, 15, 2.56, 0.43, 2.56, steel)
  a.label(0, 11.3, 4.52, 10.58, 5.18, Print.Peak)
}
