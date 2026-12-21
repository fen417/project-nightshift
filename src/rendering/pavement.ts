import { areaOf, crossing, ground, offset, roads, type Pose } from '../../shared/roads'
import { facilityAt } from '../../shared/curbs'
import { Front } from './frontage'
import { type Batch, pt } from './geometry'
import type { GroundLight } from './groundLight'
import { clearance } from './streetscape'

function shelter(a: Front) {
  a.box(0, 0.18, 0, 5.8, 0.27, 2.6, 0x434c5b)
  a.box(0, 2.84, 0, 5.96, 0.22, 2.62, 0x485466)
  a.box(0, 2.68, 0, 5.56, 0.11, 0.25, 0xffdaa1, 2)
  for (const x of [-2.69, 2.69]) {
    a.box(x, 1.52, 0.88, 0.17, 2.62, 0.21, 0x747d8f)
    a.box(x, 1.52, -0.88, 0.17, 2.62, 0.21, 0x747d8f)
    a.blade(x, 1.61, 0, 1.61, 1.92, x < 0 ? 1 : 6)
  }
  a.box(0, 1.13, 0.9, 5.24, 0.81, 0.21, 0x213048)
  a.box(0, 2.18, 0.9, 5.24, 0.81, 0.21, 0x112436)
  a.label(0, 2.19, 0.76, 3.57, 0.69, 35)
  for (const x of [-1.8, 1.8]) a.box(x, 0.52, 0.54, 0.31, 0.56, 0.46, 0x43516b)
  a.box(0, 0.82, 0.52, 4.54, 0.105, 0.57, 0xa38152)
}
function bench(a: Front) {
  a.box(0, 0.58, 0, 2.64, 0.14, 0.68, 0x977859)
  a.box(0, 0.94, 0.29, 2.64, 0.37, 0.1, 0x806142)
  for (const x of [-1, 1]) {
    a.box(x, 0.34, 0, 0.18, 0.52, 0.62, 0x415364)
    a.box(x, 0.81, 0.36, 0.18, 0.69, 0.11, 0x415364)
  }
  a.box(2, 0.71, 0, 0.67, 1.2, 0.65, 0x516070, 12)
  a.box(2, 1.08, 0, 0.72, 0.23, 0.67, 0x202334)
}
function kiosk(a: Front, ad: number) {
  a.box(0, 0.25, 0, 2.13, 0.23, 0.63, 0x223445)
  a.box(0, 1.68, 0, 1.86, 2.7, 0.43, 0x374254)
  for (const side of [-1, 1]) {
    const face = offset(a.p, 0, side * 0.23)
    if (side === 1) face.yaw += Math.PI
    const k = new Front(a.b, face, a.y)
    k.panel(0, 1.64, 0, 1.71, 2.47, 0x112741)
    k.label(0, 2.48, -0.035, 1.61, 0.48, ad)
    k.label(0, 1.67, -0.035, 1.61, 0.97, 44 + (ad % 7), 8)
    for (let j = 0; j < 3; j++) k.panel(-0.079, 0.97 - 0.161 * j, -0.04, 1.39 - j * 0.27, 0.05, 0x578daa, 2)
  }
  a.box(0, 3.05, 0, 1.74, 0.06, 0.28, 0x84e5ff, 2)
}

export function dressing(b: Batch, ri: number, s: number, side: number, light: GroundLight) {
  const r = roads[ri]
  const p = r.at(s, side * (r.halfWidth + 2.35))
  if (
    crossing(p, 9) ||
    facilityAt(ri, s, side, 24) ||
    areaOf(ri, s) > 1 ||
    ri === 2 ||
    ri === 6 ||
    (ri === 0 && s > 675)
  )
    return
  const i = Math.floor(s / 16) + ri * 5 + (side === 1 ? 3 : 0)
  if (i % 2 === 1 || clearance(p) < 1.91) return
  p.yaw += side * Math.PI * 0.5
  if ([-3.1, 3.1].some((x) => clearance(offset(p, x)) < 1.76)) return
  const a = new Front(b, p)
  if (i % 12 === 4) {
    shelter(a)
    light.spot(p, 5, 3.86, 0xffc092, 0.5, 0.59)
  } else if (i % 6 === 0) {
    bench(a)
    light.spot(p, 4.6, 2.3, 0, 0, 0.65)
  } else {
    p.yaw += side * 0.82
    kiosk(a, [4, 6, 8, 31, 5, 10, 12][Math.floor(i / 2) % 7])
    light.spot(p, 3.6, 3.69, 0x4bafdb, 0.52, 0.42)
  }
}

function parked(b: Batch, p: Pose, c: number) {
  const a = new Front(b, p)
  a.box(0, 0.49, 0, 1.91, 0.69, 4.4, c)
  const glass = 0x152738
  b.quad(
    a.at(-0.87, 0.81, -1.73),
    a.at(0.87, 0.81, -1.73),
    a.at(0.74, 1.39, -0.91),
    a.at(-0.74, 1.39, -0.91),
    glass,
  )
  b.quad(
    a.at(-0.87, 0.81, 1.43),
    a.at(0.87, 0.81, 1.43),
    a.at(0.74, 1.39, 0.6),
    a.at(-0.74, 1.39, 0.6),
    glass,
  )
  a.box(0, 1.386, -0.12, 1.56, 0.09, 1.63, c)
  for (const x of [-1, 1]) {
    b.quad(
      a.at(0.86 * x, 0.81, -1.73),
      a.at(0.86 * x, 0.81, 1.43),
      a.at(0.74 * x, 1.39, 0.62),
      a.at(0.74 * x, 1.39, -0.91),
      glass,
    )
    a.box(x * 0.65, 0.66, -2.21, 0.48, 0.173, 0.033, 0xa62329, 2)
    for (const z of [-1.38, 1.38]) a.box(0.86 * x, 0.35, z, 0.27, 0.69, 0.628, 0x0e131c)
  }
}

// Lay out the bays by distance along the street so the slab and its markings
// follow the slope and turn of the public car park by the observation wheel.
export function parking(b: Batch, light: GroundLight) {
  const road = roads[5]
  const p = (x: number, z: number, h = 0.11) => {
    const q = road.at(x, -z)
    return pt(q, ground(q.x, q.z) + h)
  }
  const colors = [0x872d3b, 0x4c7582, 0xbcbab1, 0x263750, 0x656679]
  for (let i = 0; i < 11; i++) {
    const s = 581 + i * 5.2
    b.quad(p(s, 12), p(s + 5.2, 12), p(s + 5.2, 32), p(s, 32), 0x273647)
    b.quad(p(s, 18, 0.14), p(s + 0.14, 18, 0.14), p(s + 0.14, 24, 0.14), p(s, 24, 0.14), 0xa6b8bf)
    if (i % 4 === 1 || i === 9) continue
    const q = road.at(s + 2.61, -21)
    q.yaw -= Math.PI / 2
    parked(b, q, colors[i % colors.length])
    light.spot(q, 2.76, 4.34, 0, 0, 1)
  }
  for (const s of [582, 608, 634]) {
    const q = road.at(s, -27)
    const a = new Front(b, q)
    a.box(0, 3.68, 0, 0.22, 7.51, 0.21, 0x6a7987)
    a.box(0, 7.46, 0, 3.87, 0.31, 0.87, 0x597383)
    a.box(0, 7.25, 0, 3.51, 0.18, 0.57, 0xacd4ff, 2)
    a.label(0, 4.7, -0.19, 4.16, 1.26, 9)
    light.spot(q, 10, 17, 0xa6d2ff, 0.97)
  }
}
