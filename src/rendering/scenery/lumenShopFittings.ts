// All dressing faces the actual display window; countertop clutter sits on work surfaces,
// not in the driving lane. Tier 3 adds focal details without extra materials or draw calls.
import type { Front } from '../frontage'
import type { Point } from '../geometry'
import type { Bay } from './lumenRetailDesign'
const metal = 0x687171,
  iron = 0x354247,
  brass = 0xac9265,
  paper = 0xdacba7,
  black = 0x23292b
function stick(a: Front, p: Point, q: Point, r: number, col: number) {
  a.b.beam(a.at(...p), a.at(...q), r, col)
}
// Small object of revolution with top / bottom: cups, vases, plates and pendant shades.
function pot(
  a: Front,
  x: number,
  y: number,
  z: number,
  bottom: number,
  top: number,
  h: number,
  c: number,
  n = 8,
  k = 0,
) {
  n += n % 2
  const ring = (i: number, r: number, v: number) =>
    a.at(x + r * Math.cos((i * Math.PI * 2) / n), v, z + r * Math.sin((i * Math.PI * 2) / n))
  for (let j = 0; j < n; j++) {
    a.b.quad(ring(j, bottom, y), ring(j + 1, bottom, y), ring(j + 1, top, y + h), ring(j, top, y + h), c, k)
  }
  for (let j = 1; j < n - 1; j += 2)
    a.b.quad(ring(0, top, y + h), ring(j, top, y + h), ring(j + 1, top, y + h), ring(j + 2, top, y + h), c, k)
}
function card(a: Front, x: number, y: number, z: number, w: number, h: number, slant: number, c: number) {
  a.b.quad(
    a.at(x - w / 2, y, z),
    a.at(x + w / 2, y, z),
    a.at(x + w / 2, y + h, z + slant),
    a.at(x - w / 2, y + h, z + slant),
    c,
  )
}
function disc(a: Front, x: number, y: number, z: number, r: number, c: number) {
  const f = (i: number) => a.at(x + r * Math.cos((Math.PI * i) / 6), y + r * Math.sin((Math.PI * i) / 6), z)
  for (let j = 0; j < 12; j += 2) a.b.quad(a.at(x, y, z), f(j), f(j + 1), f(j + 2), c)
}
function chair(a: Front, x: number, z: number, facing: number, wood: number) {
  a.box(x, 0.47, z, 0.39, 0.065, 0.38, wood)
  for (const s of [-1, 1]) {
    stick(a, [x + s * 0.17, 0.47, z + 0.13 * facing], [x + s * 0.19, 0.02, z + 0.18 * facing], 0.026, iron)
    stick(a, [x + s * 0.17, 0.8, z - 0.16 * facing], [x + s * 0.19, 0.02, z - 0.19 * facing], 0.027, iron)
  }
  a.box(x, 0.76, z - 0.16 * facing, 0.4, 0.15, 0.046, wood)
}
export function cafeTable(a: Front, x: number, z: number, wood: number, dressed: boolean) {
  pot(a, x, 0.71, z, 0.39, 0.39, 0.055, wood, 8)
  pot(a, x, 0.025, z, 0.23, 0.14, 0.048, iron, 6)
  a.box(x, 0.39, z, 0.068, 0.66, 0.068, iron)
  chair(a, x, z + 0.56, -1, wood)
  chair(a, x, z - 0.56, 1, wood)
  if (dressed) {
    pot(a, x + 0.1, 0.765, z, 0.046, 0.057, 0.105, paper, 6)
    pot(a, x - 0.14, 0.765, z, 0.047, 0.039, 0.12, brass, 6)
  }
}
function lamp(a: Front, x: number, z: number, y: number, c: number, width = 0.24) {
  a.box(x, (4.25 + y) / 2, z, 0.022, 4.25 - y, 0.022, iron)
  pot(a, x, y, z, width, 0.07, 0.21, metal, 8)
  pot(a, x, y - 0.015, z, width * 0.87, width * 0.87, 0.025, c, 8, 2)
}
function jugLeaves(a: Front, x: number, h: number, z: number, key: number, small: boolean) {
  const r = small ? 0.12 : 0.19
  pot(a, x, h, z, r * 0.72, r, 0.36, key % 2 ? 0x806149 : 0x6a7165, 7)
  for (let i = 0; i < 5; i++) {
    const theta = i * 2.39 + key * 0.34,
      dx = Math.cos(theta),
      dz = Math.sin(theta),
      height = (small ? 0.37 : 0.67) + 0.05 * (i % 3)
    const y = h + 0.32,
      s = small ? 0.17 : 0.31
    const p = a.at(x, y, z),
      base = a.at(x + dx * s * 0.39 - dz * 0.082, y + height * 0.62, z + dz * s * 0.39 + dx * 0.082),
      tip = a.at(x + dx * s, y + height, z + dz * s),
      end = a.at(x + dx * s * 0.52 + dz * 0.066, y + height * 0.48, z + dz * s * 0.52 - dx * 0.066)
    a.b.quad(p, base, tip, end, [0x526c49, 0x677e51, 0x798855][(key + i) % 3])
  }
}
const spines = [0x946b55, 0x637972, 0x5b6876, 0x9f8c66, 0x8b7c82, 0xb59e7a]
export function shopFittings(a: Front, b: Bay, layer: 1 | 2 | 3) {
  const { t, key } = b,
    w = Math.min(7.6, b.w * 0.5),
    cx = -b.w * 0.15
  const x = (v: number) => cx + v * w
  const s = (v: number) => Math.max(0.85, w * v)
  const z = 1.03
  if (b.service) {
    if (layer === 1) {
      a.box(0, 1.5, 0.88, b.w * 0.56, 2.94, 0.12, 0x59676a, 12)
      a.box(0, 3.05, 0.77, b.w * 0.61, 0.2, 0.23, metal)
    }
    if (layer === 2) {
      a.box(-b.w * 0.32, 0.68, 0.6, 0.58, 1.34, 0.54, 0x535e59)
      for (let i = 0; i < 4; i++) a.panel(-b.w * 0.32, 0.61 + i * 0.13, 0.315, 0.41, 0.027, black)
      for (let i = 0; i < 3; i++) {
        const xx = b.w * 0.23 + i * 0.46
        a.box(xx, 0.23, 0.27, 0.43, 0.42, 0.42, i % 2 ? 0x897153 : 0x6e6553)
        a.panel(xx, 0.24, 0.049, 0.14, 0.095, paper)
      }
    }
    return
  }
  if (layer === 1) {
    if (['coffee', 'trattoria', 'noodles', 'bakery'].includes(t.use)) {
      const height = t.use === 'trattoria' ? 0.78 : 1.01,
        metalcase = t.use === 'bakery'
      a.box(cx, height * 0.52, z, w * 0.78, height * 0.99, 0.61, metalcase ? 0x667575 : t.wood)
      a.box(cx, height + 0.057, z, w * 0.8, 0.095, 0.74, metalcase ? 0xbdc8ba : 0xb39c79)
      if (t.use === 'trattoria') {
        for (const m of [-1, 1]) a.box(x(0.28 * m), 0.62, 1.68, w * 0.22, 1.2, 0.32, 0x864c43)
      } else if (metalcase) {
        card(a, cx, 1.08, 0.67, w * 0.79, 0.46, 0.24, 0x7d9190)
        a.box(cx, 1.55, 1.04, w * 0.8, 0.055, 0.44, metal)
      }
    } else if (t.use === 'florist') {
      for (const v of [-1, 1]) {
        a.box(x(v * 0.23), 0.38, 1.35, w * 0.39, 0.74, 0.87, t.wood)
        jugLeaves(a, x(v * 0.22), 0.75, 1.35, key + 2, true)
      }
    } else if (t.use === 'records' || t.use === 'books' || t.use === 'grocer') {
      for (const y of [0.47, 1.18, 1.91]) a.box(cx, y, 1.62, w * 0.88, 0.1, 0.65, t.wood)
      for (const d of [-1, 1]) a.box(x(d * 0.43), 1.21, 1.61, 0.095, 2.02, 0.66, t.ink)
      if (t.use === 'records')
        for (const d of [-1, 1]) a.box(x(d * 0.23), 0.6, 0.68, w * 0.4, 1.17, 0.52, 0x706452)
    } else if (t.use === 'tailor') {
      for (const v of [-1, 1]) a.box(x(0.35 * v), 1.12, 1.15, 0.067, 2.19, 0.067, brass)
      a.box(cx, 2.19, 1.15, w * 0.73, 0.067, 0.067, brass)
    } else {
      for (let i = -1; i <= 1; i++)
        lamp(a, x(i * 0.31), 1.15, 1.86 + ((key + i + 3) % 3) * 0.39, t.lamp, 0.31)
    }
    return
  }
  if (layer === 2) {
    switch (t.use) {
      case 'coffee': {
        const ex = x(-0.15)
        a.box(ex, 1.32, z, 1.04, 0.43, 0.43, 0x47645c)
        for (const v of [-0.31, 0.31]) a.box(ex + v, 1.45, 0.78, 0.18, 0.16, 0.17, 0xc7b698)
        a.box(ex, 1.1, 0.72, 1.12, 0.075, 0.27, metal)
        a.box(x(0.27), 1.38, 1, 0.38, 0.47, 0.32, 0x62564d)
        pot(a, x(0.27), 1.615, 1, 0.13, 0.19, 0.23, 0x89735e)
        lamp(a, x(-0.25), 1.12, 2.57, t.lamp)
        lamp(a, x(0.23), 1.12, 2.57, t.lamp)
        break
      }
      case 'trattoria': {
        for (let i = -1; i <= 1; i++) {
          const px = x(i * 0.255)
          pot(a, px, 0.89, 1, 0.13, 0.16, 0.027, paper)
          pot(a, px + 0.24, 0.89, 1.12, 0.037, 0.037, 0.13, 0x9caa87)
        }
        for (const v of [-1, 1]) lamp(a, x(v * 0.25), 1.18, 2.28, t.lamp, 0.33)
        break
      }
      case 'noodles': {
        for (let i = -1; i <= 1; i++) {
          const px = x(i * 0.3)
          a.box(px, 0.4, 0.32, 0.12, 0.79, 0.12, iron)
          pot(a, px, 0.8, 0.32, 0.23, 0.23, 0.067, 0x934333)
          pot(a, px, 1.107, 1.04, 0.065, 0.15, 0.1, paper)
          a.box(px, 3.05, 1.26, 0.025, 1.15, 0.025, iron)
          pot(a, px, 2.34, 1.26, 0.105, 0.24, 0.18, 0xe0a16e, 8, 2)
          pot(a, px, 2.52, 1.26, 0.24, 0.17, 0.25, 0xe8af7c, 8, 2)
        }
        break
      }
      case 'bakery': {
        for (const y of [1.12, 1.34])
          for (let j = 0; j < 4; j++) {
            const px = x((j - 1.5) * 0.17)
            a.box(px, y, 0.94, 0.47, 0.052, 0.22, 0x777365)
            pot(a, px, y + 0.032, 0.93, 0.14, 0.11, 0.1, j % 2 ? 0xc99858 : 0xa77b4e, 6)
          }
        a.box(x(0.29), 2.31, 1.7, s(0.17), 0.99, 0.31, metal)
        a.panel(x(0.29), 2.3, 1.53, s(0.12), 0.62, black)
        break
      }
      case 'records': {
        for (let j = 0; j < 6; j++) {
          const px = x((j - 2.5) * 0.12)
          card(a, px, 1.17, 0.5, 0.39, 0.4, 0.12, spines[(j + key) % 6])
          disc(a, px, 1.43, 0.524, 0.097, j % 2 === 0 ? black : paper)
        }
        for (const v of [-0.2, 0.19]) {
          disc(a, x(v), 2.27, 1.48, 0.38, black)
          disc(a, x(v), 2.27, 1.47, 0.11, 0xc09860)
        }
        break
      }
      case 'books':
      case 'grocer': {
        for (let j = 0; j < 7; j++)
          for (let i = 0; i < 3; i++) {
            const px = x((j - 3) * 0.123),
              base = 0.52 + i * 0.72,
              c = spines[(key + j + 3 * i) % spines.length]
            if (t.use === 'books') {
              const h = 0.28 + 0.045 * ((key + j + i) % 5)
              a.box(px, base + h / 2, 1.46, 0.13 + 0.021 * (j % 4), h, 0.34, c)
            } else {
              a.box(px, base + 0.13, 1.47, w * 0.1, 0.25, 0.36, t.wood)
              a.panel(px, base + 0.19, 1.27, w * 0.088, 0.11, [0x9e6a43, 0x9a9059, 0x73875b][(j + i) % 3])
            }
          }
        break
      }
      case 'florist': {
        for (let j = 0; j < 5; j++) jugLeaves(a, x((j - 2) * 0.17), 0.76, 1.37, key + j, false)
        break
      }
      case 'tailor': {
        for (let j = 0; j < 6; j++) {
          const px = x((j - 2.5) * 0.125),
            h = 0.55 + (j % 3) * 0.15
          stick(a, [px, 2.18, 1.16], [px, 2.0, 1.16], 0.016, brass)
          a.b.quad(
            a.at(px - 0.16, 1.94, 1.14),
            a.at(px - 0.1, 1.94 - h, 1.03),
            a.at(px + 0.15, 1.94 - h, 1.02),
            a.at(px + 0.2, 1.94, 1.14),
            spines[(key + j) % 6],
          )
        }
        break
      }
      case 'lighting': {
        for (const v of [-1, 1]) {
          const px = x(v * 0.24)
          a.box(px, 0.32, 1.04, 0.69, 0.61, 0.68, 0x787777)
          pot(a, px, 0.63, 1.04, 0.16, 0.1, 0.09, brass)
          a.box(px, 0.92, 1.04, 0.036, 0.42, 0.036, metal)
          pot(a, px, 1.12, 1.04, 0.23, 0.14, 0.24, t.lamp, 8, 2)
        }
        break
      }
    }
    return
  }
  // Fine close-range details: choose just one display per tenant and leave negative space.
  if (t.use === 'coffee') {
    for (let j = 0; j < 3; j++) pot(a, x(-0.16) + j * 0.18, 1.145, 0.71, 0.05, 0.072, 0.1, 0xe1d1a8, 7)
    a.panel(x(0.2), 2.33, 1.92, 1.03, 0.69, 0x2e3f39)
    for (let j = 0; j < 4; j++) a.panel(x(0.2), 2.53 - j * 0.11, 1.915, 0.66 - j * 0.057, 0.018, paper)
  } else if (t.use === 'trattoria' || t.use === 'noodles') {
    for (let j = 0; j < 3; j++) {
      const px = x(0.35 - j * 0.06)
      pot(a, px, 1.9, 1.7, 0.048, 0.051, 0.2, j % 2 ? 0x566040 : 0x705345)
    }
    a.box(x(0.29), 1.87, 1.71, s(0.19), 0.06, 0.26, t.wood)
  } else if (t.use === 'records') {
    const px = x(-0.32)
    a.box(px, 1.323, 1.4, 0.67, 0.15, 0.38, 0x524944)
    disc(a, px, 2.41, 1.44, 0.11, 0xac975c)
  } else if (t.use === 'books') {
    const px = x(0.29)
    for (const v of [-0.16, 0.16]) stick(a, [px + v, 0.05, 0.58], [px + v, 2.03, 1.25], 0.026, metal)
    for (let j = 1; j <= 5; j++)
      stick(a, [px - 0.16, j * 0.32, 0.58 + j * 0.11], [px + 0.16, j * 0.32, 0.58 + j * 0.11], 0.026, brass)
  } else if (t.use === 'bakery') {
    for (let j = 0; j < 4; j++) card(a, x((j - 1.5) * 0.17), 1.115, 0.53, 0.17, 0.092, 0.025, paper)
  } else if (t.use === 'florist') jugLeaves(a, x(0.28), 0.02, 0.43, key + 7, true)
  else if (t.use === 'grocer') {
    a.box(x(-0.24), 1.33, 0.88, 0.48, 0.075, 0.35, metal)
    pot(a, x(-0.24), 1.37, 0.88, 0.09, 0.21, 0.065, paper)
  } else if (t.use === 'tailor') {
    const xx = x(0.44)
    a.box(xx, 0.4, 0.73, 0.08, 0.79, 0.08, metal)
    pot(a, xx, 0.82, 0.73, 0.18, 0.11, 0.4, t.wood)
    pot(a, xx, 1.22, 0.73, 0.11, 0.24, 0.28, t.wood)
  }
}
