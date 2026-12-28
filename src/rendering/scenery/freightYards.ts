import type { Front } from '../frontage'
import { lathe, night, rail, steel } from './kit'

const steelBlue = 0x455a6d,
  zinc = 0xadb4b6

// Staggered north lights on the roof. The rake and the vertical strip are
// separate faces so their silhouettes also work from the next street.
export function sawtooth(
  a: Front,
  n: number,
  w: number,
  z: number,
  d: number,
  h: number,
  tint: number,
  centre = 0,
) {
  const bay = w / n
  for (let i = 0; i < n; i++) {
    const x = centre + (i - n / 2) * bay,
      rise = Math.min(4.4, bay * 0.39)
    const l = a.at(x, h, z),
      r = a.at(x + bay, h, z),
      top = a.at(x + bay, h + rise, z)
    const back = a.at(x + bay, h + rise, z + d)
    a.b.quad(l, top, back, a.at(x, h, z + d), steelBlue, 11, bay, d)
    a.b.quad(r, top, back, a.at(x + bay, h, z + d), tint, 20, rise, d)
    for (const at of [z, z + d]) {
      const p = a.at(x, h, at),
        q = a.at(x + bay, h + rise, at)
      a.b.quad(p, a.at(x + bay, h, at), q, q, 0x718192, 11, bay, rise)
      a.b.beam(p, q, 0.135, zinc)
    }
  }
}

export function platform(a: Front, x: number, z: number, lamp: number, open: boolean) {
  a.panel(x, 2.42, z, 5.34, 4.84, night)
  a.panel(x, 2.39 + (open ? 0.89 : 0), z - 0.04, 4.82, open ? 2.82 : 4.45, rail, 11)
  a.panel(x, 3.95, z - 0.1, 4.6, 0.45, open ? 0xfecc7b : 0x384958, 20)
  a.panel(x, 5.25, z - 0.035, 3.94, 0.21, lamp, 2)
  for (const side of [-1, 1]) {
    a.box(x + side * 2.61, 0.65, z - 0.68, 0.21, 1.3, 0.21, 0xe4923d)
    a.panel(x + side * 2.61, 0.92, z - 0.8, 0.22, 0.31, night)
  }
}

export function warehouse(a: Front, depot: boolean, paint: number, lamp: number, variant: number) {
  const w = depot ? 34 : 28,
    d = depot ? 18 : 15,
    h = depot ? 9 + variant * 1.4 : 8.6
  a.box(0, h * 0.5, 5 + d / 2, w, h, d, paint, 11)
  a.box(0, h - 1.35, 5 + d / 2, w + 0.13, 1.68, d + 0.13, steel)
  a.panel(0, h - 1.32, 4.91, w - 1.6, 1.29, variant === 1 ? 0x84aab7 : 0xdbac7d, 20)
  for (let i = -3; i <= 3; i++) a.box(i * (w / 6 - 0.15), h / 2, 4.83, 0.26, h, 0.5, zinc)
  a.box(0, 5.85, 3.29, w - 2.1, 0.29, 3.87, steelBlue)
  a.panel(0, 5.89, 1.34, w - 2.1, 0.14, lamp, 2)
  for (const i of [-1, 0, 1]) platform(a, i * (depot ? 9 : 7.45), 4.76, lamp, i === variant - 1)
  if (!depot) {
    sawtooth(a, 3, w, 5, d, h, lamp)
  } else {
    const side = variant === 1 ? 1 : -1
    a.box(0, h + 0.19, 14, w + 0.41, 0.4, d + 0.41, zinc)
    a.box(8 * side, h + 1.96, 15, 14, 3.7, 11, steelBlue, 1)
    a.box(8 * side, h + 3.91, 15, 14.2, 0.29, 11.2, night)
    a.panel(8 * side, h + 3.41, 9.46, 13.6, 0.19, lamp, 2)
  }
}

export function tankFarm(a: Front, paint: number, lamp: number, variant: number) {
  for (const s of [-1, 1]) {
    const x = s * 5.85,
      h = 12.4 + (variant + s) * 2.14,
      r = 5.15
    lathe(a, x, 10, 0, h, r, r, paint, 11, 12)
    lathe(a, x, 10, h, h + 1.96, r, 0, zinc, 0, 12)
    for (const y of [1.33, h - 1.6]) lathe(a, x, 10, y, y + 0.8, r + 0.05, r + 0.05, steel, 0, 12)
    lathe(a, x, 10, h - 0.45, h - 0.26, r + 0.055, r + 0.055, lamp, 2, 12)
    a.box(x, h / 2, 4.44, 0.34, h, 0.36, zinc)
    a.box(x, h - 0.68, 4.71, 1.62, 0.17, 1.32, steel)
    a.box(x, 2.26, 3.8, 0.46, 0.46, 1.72, steelBlue)
  }
  a.box(0, 2.26, 3.04, 12, 0.46, 0.46, steelBlue)
  for (const x of [-5.84, 0, 5.84]) a.box(x, 1.09, 3, 0.3, 2.18, 0.3, rail)
}

export function freight(a: Front, variant: number) {
  const colors = [0x8d4946, 0x4e8394, 0xc79759, 0x385181, 0x788377]
  for (let i = 0; i < 3; i++) {
    const x = 6.83 * (i - 1),
      z = 4.6 + ((variant + i) % 3) * 1.69
    const count = 1 + ((variant + 2 * i) % 3)
    for (let j = 0; j < count; j++) {
      const y = 1.42 + 2.85 * j
      a.box(x, y, z, 6.63, 2.84, 5.72, colors[(variant * 2 + i + 3 * j) % 5], 11)
      a.panel(x, y + 1.34, z - 2.89, 6.6, 0.13, night)
      a.panel(x, y, z - 2.89, 0.1, 2.75, steel)
      for (const s of [-1, 1]) a.panel(x + s * 2.71, y, z - 2.91, 0.12, 2.72, zinc)
      if (i + j === 2) a.label(x - 0.85, y, z - 2.92, 3.11, 0.85, variant ? 34 : 35, 16)
    }
  }
  a.box(-9.3, 5.1, 13, 0.25, 10.2, 0.25, rail)
  a.box(-9.3, 10.24, 13, 3.18, 0.71, 0.86, steel)
  a.panel(-9.3, 10.24, 12.54, 2.98, 0.46, 0xffc78a, 2)
}
