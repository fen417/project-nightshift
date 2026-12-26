import { tenantBlade } from './entrances'
import { offset } from '../../../shared/roads'
import { sidewalkReserved } from '../../../shared/sidewalks'
import { alleyClearance } from '../../../shared/serviceAlleys'
import { Front } from '../frontage'
import { Batch, type Point } from '../geometry'
import type { Landscape } from './kit'
import { retailBays, signWriting, type Bay, type RetailParcel } from './lumenRetailDesign'
import { cafeTable, shopFittings } from './lumenShopFittings'
import { lumenServiceDetail, shelterEnd } from './serviceStreets'
import {
  galleryStreet,
  galleryReveal,
  galleryProfiles,
  galleryRoom,
  recessedEntry,
  galleryCanopy,
  galleryLight,
} from './facadeGallery'

type District = Pick<Landscape, 'detail'> & Partial<Pick<Landscape, 'far' | 'light'>>
// Every occupied ground-floor bay has a real room, not just three showcase
// streets. Commercial use selects the fallback material family.
const displayStyle = (b: Bay) =>
  galleryStreet(b.parcel) ??
  (['coffee', 'trattoria', 'bakery', 'noodles'].includes(b.t.use)
    ? 'theatre'
    : ['florist', 'grocer'].includes(b.t.use)
      ? 'terrace'
      : 'exchange')
const iron = 0x303d40,
  bronze = 0x9b8661,
  zinc = 0x828b89,
  wood = 0x74604c
const bar = (a: Front, p: Point, q: Point, r: number, col: number) => a.b.beam(a.at(...p), a.at(...q), r, col)
const pFront = (b: Batch, s: Bay) => new Front(b, s.front, s.parcel.baseY)
function floor(a: Front, w: number) {
  const hh = 0.017
  a.b.quad(
    a.at(-w / 2, hh, -0.1),
    a.at(w / 2, hh, -0.1),
    a.at(w / 2, hh, 2.42),
    a.at(-w / 2, hh, 2.42),
    0x666964,
    10,
    w,
    2.2,
  )
}
export function buildRetailBayShell(a: Front, b: Bay) {
  const w = b.w,
    { t } = b,
    doorX = w * 0.35,
    gallery = displayStyle(b)
  // Dark return walls and a recessed 2.1m shop floor separate foreground mullions,
  // merchandise and rear wall at driving speed. No coplanar pane hiding the objects.
  floor(a, w)
  a.panel(0, 2.22, 2.39, w, 4.44, t.ink)
  if (!b.service) galleryRoom(a, gallery, -w * 0.13, w * 0.69, 3.29, 2.25, b.key, t)
  for (const side of [-1, 1]) {
    const x = (side * w) / 2
    a.b.quad(a.at(x, 0.02, 0.05), a.at(x, 0.02, 2.41), a.at(x, 4.44, 2.41), a.at(x, 4.44, 0.05), t.ink)
    a.panel(x - side * 0.095, 1.91, 0.07, 0.19, 3.8, t.ink)
  }
  a.b.quad(
    a.at(-w * 0.5, 3.68, 0.035),
    a.at(w * 0.5, 3.68, 0.035),
    a.at(w * 0.5, 4.23, 2.4),
    a.at(-w * 0.5, 4.23, 2.4),
    0x615c50,
  )
  a.panel(0, 4.055, 0.028, w, 0.81, b.service ? 0x58605a : t.ink)
  if (b.service) {
    a.panel(0, 1.58, 1.0, w - 0.26, 3.12, 0x545e5b, 12)
    a.panel(doorX, 1.35, 0.94, 1.03, 2.68, 0x434d4c)
    a.panel(doorX, 1.97, 0.93, 0.69, 0.48, 0x657577)
    return
  }
  // Lightbox returns project from the shop fascia above the retractable awning.
  const warm = ['coffee', 'trattoria', 'bakery', 'noodles'].includes(t.use)
  const edge = warm ? 0xbf8854 : 0x64848a
  const lamp = warm ? t.lamp : t.use === 'records' ? 0xff7284 : 0x90dbdc
  a.panel(0, 4.44, -0.016, w - 0.04, 0.062, edge, 88)
  a.panel(0, 3.675, -0.016, w - 0.04, 0.045, edge, 88)
  a.b.quad(
    a.at(-w * 0.5, 4.47, -0.018),
    a.at(w * 0.5, 4.47, -0.018),
    a.at(w * 0.5, 4.47, 0.12),
    a.at(-w * 0.5, 4.47, 0.12),
    edge,
    88,
  )
  // Stagger the accent strip around the tenant name.
  a.panel(w * 0.347, 4.06, -0.024, w * 0.19, 0.037, lamp, 2)
  const plate = b.key % 4 === 1 && t.use !== 'records',
    nameX = plate ? -w * 0.19 : -w * 0.13
  const cap = Math.min(
    plate ? 0.46 : t.use === 'noodles' ? 0.6 : 0.56,
    ((w * 0.58) / Math.max(3, t.word.length)) * 0.92,
  )
  if (plate) {
    const sw = cap * (t.word.length + 0.94) * 0.91
    a.panel(nameX, 4.055, -0.012, sw, 0.65, t.paint, 2)
    signWriting(a, t.word, nameX, 4.065, -0.019, cap, t.ink)
  } else signWriting(a, t.word, nameX, 4.06, -0.008, cap, warm ? t.paint : lamp)
  galleryReveal(a, gallery, -w * 0.14, w * 0.68, 0.31, 2.99, 0.04, b.key)
  a.panel(w * 0.205, 1.865, 0.035, 0.102, 3.71, t.ink)
  // Opaque ajar/recessed door, real side reveal and a contrasting kick plate, not another window.
  a.panel(doorX, 1.69, 0.62, w * 0.244, 3.34, 0x465451, 22)
  a.panel(doorX, 0.29, 0.582, w * 0.244, 0.54, t.ink)
  a.panel(doorX + 0.25, 1.22, 0.56, 0.073, 0.55, bronze)
  recessedEntry(a, b, gallery)
}
function awning(a: Front, b: Bay) {
  const w = b.w * 0.61,
    cx = -b.w * 0.13,
    striped = b.t.use === 'bakery' || b.t.use === 'trattoria',
    n = striped ? 7 : 1
  const depth = striped ? 1.15 : 0.82,
    hi = 3.59,
    lo = striped ? 3.09 : 3.31
  for (let i = 0; i < n; i++) {
    const left = cx - w / 2 + (i * w) / n,
      right = left + w / n,
      shade = i % 2 === 0 ? b.t.ink : 0xb9aa83
    a.b.quad(
      a.at(left, lo, -depth),
      a.at(right, lo, -depth),
      a.at(right, hi, 0.15),
      a.at(left, hi, 0.15),
      shade,
    )
    a.panel((left + right) / 2, lo - 0.071, -depth, w / n, 0.14, shade)
  }
  for (const u of [-0.44, 0.44]) bar(a, [cx + w * u, 2.84, 0.12], [cx + w * u, lo, -depth], 0.032, bronze)
}
function streetside(a: Front, b: Bay, tier: 1 | 2 | 3) {
  // Sit in the strip along the curb, not across the continuous central walking band.
  if (b.slot !== 0 || b.shelter || b.parcel.forecourt > 0) return
  const { parcel: p } = b
  const pick =
    (p.col * 5 + p.row * 3 + p.index * 2 + ['north', 'south', 'east', 'west'].indexOf(p.side) * 7) % 12
  const z = -4.2,
    x = -Math.min(2, b.w * 0.17)
  if ([-1.5, 0, 2].some((dx) => !freeFurniture(a, x + dx, z, 0.6))) return
  if (pick === 2) {
    if (tier === 1) {
      for (const dx of [-0.98, 0.98]) a.box(x + dx, 0.26, z, 0.17, 0.49, 0.51, iron)
      a.box(x, 0.48, z, 2.41, 0.11, 0.45, wood)
      a.box(x, 0.81, z + 0.2, 2.41, 0.18, 0.067, wood)
    } else if (tier === 2) {
      for (const dx of [-0.91, 0.91]) bar(a, [x + dx, 0.45, z + 0.15], [x + dx, 0.89, z + 0.21], 0.035, zinc)
      for (const dz of [-0.095, 0.064]) a.box(x, 0.539, z + dz, 2.38, 0.012, 0.018, iron)
      a.box(x + 1.78, 0.48, z, 0.44, 0.87, 0.41, 0x4e625b)
      a.panel(x + 1.78, 0.73, z - 0.213, 0.3, 0.08, blackMetal)
    }
  } else if ((pick === 4 || pick === 9) && tier === 2) {
    // Low, masonry street planter with an irregular clipped evergreen silhouette.
    a.box(x, 0.3, z, 2.03, 0.58, 0.83, 0x686e65)
    a.box(x, 0.585, z, 2.08, 0.073, 0.9, 0x81857a)
    a.box(x, 0.625, z, 1.86, 0.035, 0.67, 0x494940)
    for (let j = 0; j < 3; j++) {
      const xx = x + (j - 1) * 0.53,
        h = 0.83 + 0.04 * ((j + b.key) % 3)
      const ring = (i: number, rx: number, rz: number, y: number) =>
        a.at(xx + rx * Math.cos((i * Math.PI) / 3), y, z + rz * Math.sin((i * Math.PI) / 3))
      for (let i = 0; i < 6; i++) {
        const c = [0x536848, 0x63784e, 0x77824e][(i + j) % 3]
        a.b.quad(
          ring(i, 0.27, 0.25, 0.64),
          ring(i + 1, 0.27, 0.25, 0.64),
          ring(i + 1, 0.34, 0.29, h),
          ring(i, 0.34, 0.29, h),
          c,
        )
        a.b.quad(
          ring(i, 0.34, 0.29, h),
          ring(i + 1, 0.34, 0.29, h),
          ring(i + 1, 0.08, 0.09, h + 0.24),
          ring(i, 0.08, 0.09, h + 0.24),
          c,
        )
      }
      // This tier-2 planter already has a clipped crown. Give every one a
      // readable leaf silhouette above the six-sided core, without moving
      // the planter or adding collision. Varied short waxy leaf sprays.
      for (let k = 0; k < 13; k++) {
        const t = k * 2.399963 + j * 0.71 + b.key * 0.019
        const level = (k % 3) / 2,
          rr = 0.17 + 0.1 * (1 - level)
        const cy = 0.73 + 0.35 * level,
          reach = 0.075 + 0.035 * (k % 4)
        const p = (along: number, side: number, dy: number) =>
          a.at(
            xx + (rr + along) * Math.cos(t) - side * Math.sin(t),
            cy + dy,
            z + (rr + along) * Math.sin(t) + side * Math.cos(t),
          )
        const col = [0x435936, 0x526940, 0x65784b, 0x6d8150][(j + k) % 4]
        a.b.quad(
          p(0, 0, -0.05),
          p(reach * 0.45, -0.048, 0.018),
          p(reach, 0, 0.067),
          p(reach * 0.45, 0.048, 0.018),
          col,
          30,
        )
      }
    }
  }
}
function parasol(a: Front, x: number, z: number) {
  const ink = 0x995f48,
    vanilla = 0xc5ae86,
    r = 1.18,
    y = 2.53
  a.box(x, y / 2, z, 0.047, y, 0.047, bronze)
  // Segmented hem and actual ribs give the central terrace one recognizable silhouette.
  const pt = (i: number, r: number, h: number) =>
    a.at(x + Math.cos((i * Math.PI) / 4 + 0.15) * r, h, z + Math.sin((i * Math.PI) / 4 + 0.15) * r)
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? ink : vanilla
    a.b.quad(
      pt(i, 0.035, y + 0.12),
      pt(i + 1, 0.035, y + 0.12),
      pt(i + 1, r, y - 0.29),
      pt(i, r, y - 0.29),
      c,
    )
    a.b.quad(pt(i, r, y - 0.29), pt(i + 1, r, y - 0.29), pt(i + 1, r, y - 0.38), pt(i, r, y - 0.38), c)
    a.b.beam(a.at(x, 2.16, z), pt(i, r * 0.76, 2.32), 0.017, bronze)
  }
}
function freeFurniture(a: Front, x: number, z: number, pad: number) {
  const p = offset(a.p, x, z)
  return !sidewalkReserved(p, pad) && alleyClearance(p) > pad
}
function furniture(a: Front, b: Bay, j: 1 | 2 | 3) {
  const shelter = b.shelter && [-2.6, 0, 2.7].every((x) => freeFurniture(a, x, -4.16, 0.78))
  const t = b.t,
    w = b.w
  streetside(a, b, j)
  const terrace = b.parcel.forecourt >= 2 && ['coffee', 'trattoria', 'bakery'].includes(t.use)
  const hostStation = terrace && t.use === 'trattoria'
  if (j === 1) {
    if (!b.service) {
      const gallery = galleryStreet(b.parcel)
      if (gallery && gallery !== 'theatre') galleryCanopy(a, b, gallery)
      else if (['coffee', 'bakery', 'trattoria', 'florist'].includes(t.use)) awning(a, b)
      else {
        const s = w * 0.59,
          x = -w * 0.13
        a.box(x, 3.61, -0.19, s, 0.1, 0.54, t.ink)
        if (t.use === 'noodles')
          for (let i = 0; i < 5; i++)
            a.panel(x + ((i - 2) * s) / 5, 3.31, -0.22, s * 0.187, 0.49, i % 2 === 0 ? 0x8b443a : 0xa45d4b)
      }
      if (b.w > 7 && (b.key % 3 === 0 || t.use === 'noodles') && !b.shelter) tenantBlade(a, b)
      else if (t.use === 'records' || t.use === 'books' || t.use === 'lighting') {
        const sx = w * 0.36,
          sign = t.use === 'records' ? 0xa28c63 : t.use === 'lighting' ? 0xc6ba97 : 0x8c9d8a
        a.box(sx, 3.61, -0.46, 0.08, 0.075, 1.03, zinc)
        a.box(sx, 3.2, -0.68, 0.13, 0.66, 0.66, t.ink)
        for (const signSide of [-1, 1]) {
          const p = offset(a.p, sx + signSide * 0.069, -0.68)
          p.yaw += (signSide * Math.PI) / 2
          const f = new Front(a.b, p, a.y)
          if (t.use === 'records') {
            const d = (i: number) =>
              f.at(0.237 * Math.cos((i * Math.PI) / 6), 3.2 + 0.237 * Math.sin((i * Math.PI) / 6), 0)
            for (let i = 0; i < 12; i += 2) a.b.quad(f.at(0, 3.2, 0), d(i), d(i + 1), d(i + 2), sign)
            f.panel(0, 3.2, -0.004, 0.08, 0.08, t.ink)
          } else {
            f.panel(0, 3.22, 0, 0.34, 0.22, sign)
            f.panel(0, 3.04, -0.003, 0.32, 0.026, sign)
          }
        }
      }
    }
    if (shelter) {
      // Street furniture stays on the kerb-side furnishing strip. The clear walk
      // between the shop edge and stop is ~2.6m. Short roof does not cover a traffic lane.
      const bx = 0,
        bz = -4.14
      for (const u of [-2.12, 2.12]) a.box(bx + u, 1.22, bz + 0.34, 0.091, 2.41, 0.098, zinc)
      a.box(bx, 2.46, bz, 4.62, 0.12, 1.27, iron)
      shelterEnd(a, b.key)
      a.box(bx, 2.38, bz + 0.55, 3.13, 0.045, 0.08, 0xe1c89e, 2)
      a.box(bx - 0.39, 0.5, bz + 0.19, 2.81, 0.11, 0.42, wood)
      for (const u of [-1.33, 0.59]) a.box(bx + u, 0.25, bz + 0.19, 0.12, 0.46, 0.25, iron)
      a.box(bx + 2.63, 1.34, bz + 0.18, 0.08, 2.67, 0.08, metalPole)
      a.box(bx + 2.63, 2.42, bz + 0.18, 0.073, 0.56, 0.4, 0x49716d)
    }
  } else if (j === 2) {
    if (terrace && b.parcel.forecourt > 5 && b.slot === 0) parasol(a, -w * 0.11, -1.72)
    if (terrace) cafeTable(a, -w * 0.11, -1.72, wood, true)
    if (shelter) {
      for (const u of [-1.26, 0.49]) {
        a.box(u, 1.33, -3.765, 1.61, 0.21, 0.04, 0x809494)
        a.box(u, 0.85, -3.765, 1.61, 0.063, 0.043, 0x718780)
      }
      a.box(1.52, 1.45, -3.78, 0.6, 1.02, 0.06, 0x425759)
      a.panel(1.52, 1.46, -3.822, 0.5, 0.91, 0xcbcbb6)
      for (let i = 0; i < 4; i++) a.panel(1.5, 1.7 - i * 0.12, -3.828, 0.33, 0.028, 0x59726f)
    }
    if (t.use === 'coffee' || t.use === 'trattoria' || t.use === 'noodles') {
      // A-frame menu on the building side of the walk; inclined legs meet at the hinge.
      const px = w * 0.16,
        pz = terrace ? -1.02 : -0.55
      for (const v of [-0.25, 0.25])
        for (const d of [-0.18, 0.18]) bar(a, [px + v, 0.025, pz + d], [px + v, 0.91, pz], 0.024, wood)
      a.b.quad(
        a.at(px - 0.24, 0.21, pz - 0.145),
        a.at(px + 0.24, 0.21, pz - 0.145),
        a.at(px + 0.24, 0.86, pz - 0.014),
        a.at(px - 0.24, 0.86, pz - 0.014),
        0x283d36,
      )
      for (let i = 0; i < 4; i++) {
        const y = 0.73 - i * 0.093
        a.panel(px, y, pz - (0.91 - y) * 0.22 - 0.013, 0.32 - i * 0.026, i === 0 ? 0.031 : 0.015, 0xc1c1a3)
      }
    }
    if (hostStation) {
      const x = w * 0.27,
        z = -1.2
      a.box(x, 0.53, z, 0.41, 1.04, 0.4, t.wood)
      a.b.quad(
        a.at(x - 0.25, 1.06, z - 0.24),
        a.at(x + 0.25, 1.06, z - 0.24),
        a.at(x + 0.25, 1.17, z + 0.24),
        a.at(x - 0.25, 1.17, z + 0.24),
        paperMenu,
      )
    }
    if (b.service) {
      const x = -w * 0.05
      a.box(x, 0.35, -0.59, 1.21, 0.13, 0.64, metalPole)
      for (const s of [-1, 1])
        for (const z of [-0.78, -0.39]) a.box(x + s * 0.43, 0.19, z, 0.14, 0.22, 0.12, iron)
      for (const z of [-0.81, -0.41]) bar(a, [x + 0.52, 0.43, z], [x + 0.61, 1.04, z], 0.025, zinc)
      a.box(x + 0.61, 1.05, -0.61, 0.056, 0.065, 0.45, zinc)
      a.box(x - 0.11, 0.65, -0.59, 0.72, 0.48, 0.54, 0x917c59)
      a.box(x - 0.09, 0.902, -0.59, 0.087, 0.024, 0.54, 0xb7a47e)
    }
  } else {
    if (terrace && b.parcel.forecourt > 5) cafeTable(a, w * 0.25, -2.62, wood, false)
    if (shelter) for (const s of [-1, 1]) a.box(1.5 + s * 0.14, 1.43, -3.834, 0.014, 0.53, 0.015, 0x7e9374)
    if ((shelter || b.service) && b.slot === 0 && freeFurniture(a, w * 0.27, -4.16, 0.5)) {
      const xx = w * 0.27
      a.box(xx, 0.47, -4.16, 0.48, 0.86, 0.43, 0x4f635c)
      a.box(xx, 0.85, -4.16, 0.52, 0.14, 0.48, 0x43534f)
      a.panel(xx, 0.77, -4.407, 0.34, 0.08, blackMetal)
    }
  }
}
const metalPole = 0x667170,
  paperMenu = 0xc1b79d,
  blackMetal = 0x303939
export function registerDistrictRetail(ctx: District, parcels: readonly RetailParcel[]) {
  const blocks = new Map<string, Bay[]>(),
    groups = new Map<string, Bay[]>()
  for (const p of parcels)
    for (const b of retailBays(p)) {
      if (!blocks.has(p.block)) blocks.set(p.block, [])
      blocks.get(p.block)!.push(b)
      // A streamed draw covers two neighboring footprints, not an entire boulevard.
      const id = p.block + '-' + p.side + '-' + Math.floor(p.index / 2)
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id)!.push(b)
    }
  for (const [id, bs] of blocks) {
    // At most 1 practical downlight per city block, + 2 at the restaurant forecourt.
    const hero =
      bs.find(
        (b) =>
          b.slot === 0 &&
          b.parcel.index === 1 &&
          b.parcel.side ===
            (['north', 'west', 'south', 'east'] as const)[(b.parcel.row + b.parcel.col * 3) % 4],
      ) ?? bs[0]
    const lit = new Set<Bay>([
      hero,
      ...bs
        .filter((b) => b.parcel.forecourt >= 2 && b.parcel.index !== hero.parcel.index && b.slot === 0)
        .slice(0, 2),
    ])
    if (ctx.light) {
      // Occupied windows get small diffuse pools on the property side of
      // the sidewalk. Orthogonal streaks follow the opening; no new analytic
      // emitter competes with traffic headlights. A dark threshold localizes spill.
      for (const b of bs) {
        const gallery = displayStyle(b)
        if (b.service || b.key % 4 === 0) continue
        const p = offset(b.front, -b.w * 0.14, -1.48)
        ctx.light.spot(
          p,
          Math.min(5.9, b.w * 0.36),
          3.65,
          galleryLight(gallery),
          galleryStreet(b.parcel) ? 0.28 : 0.16,
        )
        ctx.light.spot(offset(p, 0, 1.78), Math.min(5.4, b.w * 0.35), 0.82, b.t.ink, 0.06, 0.13)
      }
      for (const b of lit) {
        const adapted = !!galleryStreet(b.parcel) && !b.service
        const p = offset(b.front, -b.w * 0.13, adapted ? -0.39 : -0.21),
          length = Math.min(4.0, b.w * 0.44)
        ctx.light.spot(offset(p, 0, -1.35), length * 1.15, 5.9, b.t.lamp, 0.15)
        ctx.light.lamps.add(p, b.parcel.baseY + (adapted ? 3.31 : 3.51), length, 0.14, b.t.lamp)
      }
    }
    if (ctx.far) {
      const base = new Batch()
      for (const b of bs) {
        const a = pFront(base, b)
        buildRetailBayShell(a, b)
        if (lit.has(b)) {
          // A physical strip on all presets exactly matches the reflection bar.
          const cx = -b.w * 0.13,
            w = Math.min(4.0, b.w * 0.44)
          const adapted = !!galleryStreet(b.parcel) && !b.service,
            y = adapted ? 3.31 : 3.51,
            z = adapted ? -0.39 : -0.21
          a.box(cx, y + 0.05, z + 0.13, w + 0.24, 0.12, 0.44, iron)
          a.box(cx, y - 0.001, z, w, 0.046, 0.14, b.t.lamp, 2)
        }
      }
      if (base.idx.length) ctx.far(base, 'Люмен · витрины · ' + id, false, 300)
    }
  }
  for (const [cell, bs] of groups) {
    const x = bs.reduce((a, b) => a + b.front.x, 0) / bs.length,
      z = bs.reduce((a, b) => a + b.front.z, 0) / bs.length
    const radius = Math.max(...bs.map((b) => Math.hypot(x - b.front.x, z - b.front.z) + b.w / 2 + 5.4))
    for (const tier of [1, 2, 3] as const)
      ctx.detail({
        id: 'lumen-retail-' + cell + '-' + tier,
        x,
        z,
        radius,
        minTier: tier,
        reach: tier === 1 ? 160 : tier === 2 ? 92 : 52,
        build(b) {
          for (const slot of bs) {
            const a = pFront(b, slot)
            if (tier < 3 && !slot.service)
              galleryProfiles(
                a,
                displayStyle(slot),
                -slot.w * 0.14,
                slot.w * 0.68,
                0.31,
                2.99,
                0.04,
                tier === 1 ? 1 : 2,
              )
            shopFittings(a, slot, tier)
            furniture(a, slot, tier)
            lumenServiceDetail(a, slot, tier)
          }
        },
      })
  }
}
