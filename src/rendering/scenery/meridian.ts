import { offset } from '../../../shared/roads'
import { Front } from '../frontage'
import { Batch } from '../geometry'
import type { Landscape } from './kit'
import type { CityPlot } from './urbanDetail'

const warning = 0xef9e35,
  carbon = 0x293641,
  galv = 0x647282
const warm = 0xf5d586,
  blue = 0x4a697b,
  cement = 0x797576
const floor = 3.52,
  levels = 8,
  hook = 37.8,
  mast = -6.82

/** The only open tower on Meridian. The lot, the site gate, the masonry core,
 * the trolley and all counterweights are on the same fitted parcel. */
export function siteFence(a: Front) {
  a.box(0, -1.77, 10.46, 21.26, 3.92, 22.29, 0x38414b)
  for (const x of [-9.62, -7.52, -5.42, -3.32, -1.22, 0.88, 9.4]) {
    a.box(x, 1.19, -0.43, 2.06, 2.12, 0.16, blue, 12)
    a.box(x - 0.98, 1.19, -0.5, 0.105, 2.27, 0.17, carbon, 88)
    a.panel(x, 1.79, -0.521, 2.05, 0.136, warning)
  }
  for (const x of [1.86, 8.35]) {
    a.box(x, 1.23, -0.47, 0.22, 2.34, 0.24, carbon)
    a.box(x, 2.43, -0.47, 0.19, 0.17, 0.19, warning, 2)
  }
  a.box(4.04, 0.69, -0.48, 4.35, 1.17, 0.25, 0x8598a4)
  for (let i = 0; i < 6; i++) a.panel(2.19 + 0.72 * i, 0.84, -0.612, 0.31, 0.26, 0xcd512b)
  a.box(-5.47, 1.22, -0.53, 3.47, 1.62, 0.14, cement)
  a.panel(-5.47, 1.22, -0.613, 3.24, 1.43, 0x273d55)
  for (let i = 0; i < 6; i++) a.panel(-6.66 + 0.187 * i, 1.23, -0.626, 0.112, 0.97, warning, 2)
  for (let j = 0; j < 3; j++) a.panel(-4.69, 1.59 - j * 0.33, -0.63, 1.21 - j * 0.23, 0.135, 0xb1c9c8)
}

export function meridian(ctx: Pick<Landscape, 'far' | 'light'>, p: CityPlot) {
  const b = new Batch(),
    a = new Front(b, p.p)
  a.box(0, 14.45, 16.27, 8.05, 34.3, 9.7, 0x51535a)
  for (let i = 0; i < levels; i++) {
    const y = 0.18 + i * floor
    const w = i >= 6 ? 16.4 : 20.6
    a.box(0, y + floor, 13.92, w, 0.33, 16.52, cement)
    for (const u of [-1, 0, 1]) {
      a.box(u * (w * 0.5 - 0.79), y + floor * 0.5, 6.47, 0.7, floor, 0.66, 0x6e7172)
      if (u) a.box(u * (w * 0.5 - 0.79), y + floor * 0.5, 21.12, 0.69, floor, 0.7, 0x5b6371)
    }
    if (i < 4) a.box(0, y + 1.86, 10.26, 16.3, 3.21, 0.41, 0x324960, 22)
    if (i % 2 === 0) a.box(4, y + 3.29, 6.41, 2.86, 0.17, 0.45, 0xe5dbac, 2)
  }
  // Compact climbing crane with an A-frame, balancing jib and suspended head.
  a.box(mast, 0.87, 2.91, 3.51, 1.82, 3.52, cement)
  for (const x of [-0.74, 0.74])
    for (const z of [2.17, 3.65]) {
      a.box(mast + x, 19.27, z, 0.213, 37.22, 0.209, warning)
    }
  for (let i = 0; i < 13; i++) {
    const y = 1.88 + i * 2.75
    a.box(mast, y, 2.91, 1.72, 0.15, 1.76, warning)
    b.beam(a.at(mast - 0.73, y, 2.17), a.at(mast + 0.73, y + 2.75, 2.17), 0.1, warning)
    b.beam(a.at(mast + 0.73, y, 2.17), a.at(mast + 0.73, y + 2.75, 3.65), 0.09, warning)
  }
  a.box(mast, hook - 0.26, 2.91, 2.64, 0.63, 2.67, carbon)
  for (const z of [2.26, 3.56]) a.box(0, hook, z, 20.61, 0.19, 0.18, warning)
  a.box(0, hook + 1.42, 2.91, 20.61, 0.2, 0.19, warning)
  for (const z of [2.26, 3.56])
    for (let j = 0; j < 20; j++) {
      const x = -10.3 + 1.03 * j
      const crest = (i: number) => a.at(x + 1.03 * i, hook + ((i + j) % 2) * 1.42, (i + j) % 2 ? 2.91 : z)
      b.beam(crest(0), crest(1), 0.09, warning)
    }
  for (const dir of [-1, 1]) {
    b.beam(a.at(mast + dir * 0.71, hook + 1.4, 2.91), a.at(mast, hook + 5.4, 2.91), 0.14, warning)
    b.beam(a.at(mast, hook + 5.4, 2.91), a.at(dir > 0 ? 8 : -10, hook + 1.45, 2.91), 0.068, galv)
  }
  a.box(mast, hook + 5.58, 2.91, 0.32, 0.3, 0.31, 0xff3421, 18)
  a.box(-9.1, hook - 0.74, 2.91, 2.21, 1.61, 1.74, galv)
  a.box(mast + 1.76, hook - 1.029, 2.91, 1.45, 2.28, 1.73, warning)
  a.box(mast + 1.76, hook - 0.74, 2.87, 1.53, 1.38, 1.81, 0x508196, 22)
  a.box(6.82, hook - 0.26, 2.91, 1.8, 0.49, 1.68, carbon)
  for (const x of [6.47, 7.17]) a.box(x, 28, 2.91, 0.051, 19.81, 0.047, galv)
  a.box(6.82, 18.2, 2.91, 1.29, 0.83, 0.61, warning)
  a.box(6.82, 17.58, 2.91, 0.24, 0.46, 0.21, carbon)
  a.box(10.21, hook, 2.91, 0.32, 0.24, 1.58, 0xff3536, 18)
  p.parcel?.conform(b, 0)
  ctx.far(b, 'Meridian · lifting jib', false, 635)
  const light = offset(p.p, 4, 4.3)
  ctx.light.spot(light, 7, 13, warm, 0.52)
  ctx.light.lamps.add(light, a.y + 3.44, 2.76, 0.21, warm)
}

export function siteDetail(a: Front, tier: number) {
  if (tier === 1) {
    for (let i = 0; i < levels; i++) {
      const y = 0.18 + (i + 1) * floor,
        w = i >= 6 ? 16 : 20
      a.box(0, y + 0.62, 5.794, w, 0.097, 0.091, warning)
      for (const j of [-2, 0, 2]) a.box((j * (w - 0.42)) / 6, y + 0.56, 5.79, 0.075, 1.18, 0.082, galv, 88)
      for (const d of [-1, 1]) {
        a.box(d * (w * 0.5 - 0.22), y + 0.87, 13.92, 0.089, 0.092, 16.16, warning)
        for (let j = 0; j < 5; j++)
          a.box(d * (w * 0.5 - 0.22), y + 0.48, 5.82 + j * 4, 0.089, 1, 0.089, warning)
      }
    }
    // Fabric on a temporary balcony. Its edge folds around the structural bay.
    for (const h of [2, 5]) {
      const x = h === 2 ? -5.01 : 4.86
      for (let j = 0; j < 11; j++) {
        const at = (u: number, v: number) =>
          a.at(
            x - 3.9 + 0.7 * u,
            0.09 + h * floor + v * 2.58 - 0.14 * (1 - v) * Math.sin(u * 0.31),
            5.56 + 0.097 * (1 - v) * Math.sin(u * 0.95),
          )
        a.b.quad(at(j, 0), at(j + 1, 0), at(j + 1, 1), at(j, 1), h === 2 ? 0x247170 : 0xa7663a)
      }
      a.box(x - 0.04, 0.18 + h * floor + 2.49, 5.57, 8.16, 0.1, 0.103, galv)
      for (const d of [-1, 1]) a.box(x + d * 3.82, 0.18 + h * floor + 2.49, 6.09, 0.078, 0.098, 1.13, galv)
    }
  }
  if (tier === 2) {
    for (let i = 0; i < levels; i++) {
      const y = 0.18 + (i + 1) * floor,
        w = i >= 6 ? 16 : 20
      for (const j of [-1, 1]) a.box((j * (w - 0.42)) / 6, y + 0.56, 5.79, 0.075, 1.18, 0.082, galv, 88)
      a.box(0, y + 1.09, 5.79, w, 0.074, 0.092, galv, 88)
      if (i < levels - 1) for (const d of [-1, 1]) a.box(d * 4, y + 1.98, 12.01, 0.35, 3.26, 0.76, carbon)
    }
    for (const d of [-1, 1]) {
      a.box(2.86 + d * 0.49, 1.06, 1.67, 0.109, 1.83, 0.12, galv, 88)
      a.box(2.86 + d * 0.49, 1.99, 1.62, 0.42, 0.34, 0.27, carbon)
      a.panel(2.86 + d * 0.49, 1.99, 1.468, 0.36, 0.28, warm, 2)
    }
  }
  if (tier === 3) {
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 3; i++)
        a.box(-2.56 + i * 1.21, 0.369 + j * 0.376, 2.76, 1.13, 0.381, 1.96, 0x935537)
    for (let i = 0; i < 12; i++) a.box(8.4, 0.242 + 0.109 * i, 3.06, 3, 0.11, 1.52, 0xb3865f)
    for (let i = 0; i < 18; i++) {
      const x = -9.91 + i * 0.658
      a.panel(x, 0.591, -0.526, 0.068, 0.51, i % 3 === 0 ? 0xae713e : 0x485461)
    }
    for (let i = 0; i < 13; i++) {
      const z = 2.2 + Math.sin(i * 0.218) * 0.17
      a.b.beam(
        a.at(4 + i * 0.29, 0.226, z),
        a.at(4 + (i + 1) * 0.29, 0.226, 2.2 + Math.sin((i + 1) * 0.218) * 0.17),
        0.042,
        0x3e3826,
      )
    }
  }
}
