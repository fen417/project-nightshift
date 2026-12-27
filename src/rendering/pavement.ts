import { parkingBays } from '../../shared/gardenParking'
import { furnitureLine } from '../../shared/sidewalks'
import { areaOf, crossing, ground, offset, roads } from '../../shared/roads'
import { facilityAt } from '../../shared/curbs'
import { printFace } from './scenery/streetPrints'
import { Front } from './frontage'
import { type Batch, pt } from './geometry'
import type { GroundLight } from './groundLight'
import { parkedCar } from './trafficShell'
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
  a.box(0, 1.13, 0.9, 5.24, 0.81, 0.21, 0x213048, 0, true)
  a.box(0, 2.18, 0.9, 5.24, 0.81, 0.21, 0x112436)
  a.label(0, 2.19, 0.76, 3.57, 0.69, 35)
  for (const x of [-1.8, 1.8]) a.box(x, 0.52, 0.54, 0.31, 0.56, 0.46, 0x43516b)
  for (let j = 0; j < 4; j++) a.box(0, 0.82, 0.306 + j * 0.144, 4.54, 0.105, 0.123, 0xa38152)
  for (const x of [-2.75, 2.75]) {
    a.box(x, 1.511, 0, 0.188, 0.126, 2.22, 0x445569, 88)
    a.box(x, 2.607, 0, 0.18, 0.102, 2.29, 0x959ca2, 88)
    a.box(x, 0.414, 0, 0.19, 0.105, 2.32, 0x445569, 88)
  }
  a.box(0, 2.814, -1.316, 5.966, 0.175, 0.087, 0x252e3a, 88)
  a.box(0, 2.814, -1.366, 5.793, 0.03, 0.018, 0xffc485, 2)
  for (const x of [-1.48, 0, 1.48]) a.box(x, 0.872, 0.487, 0.09, 0.155, 0.652, 0x495666, 88)
}
function bench(a: Front) {
  for (let i = 0; i < 5; i++)
    a.box(0, 0.58, -0.26 + i * 0.128, 2.64, 0.082, 0.111, i % 2 ? 0x995e3c : 0xb88359, 0, true)
  for (let i = 0; i < 3; i++)
    a.box(0, 0.767 + 0.138 * i, 0.29, 2.64, 0.118, 0.082, i % 2 ? 0x865236 : 0x9e6745)
  for (const x of [-1, 1]) {
    a.box(x, 0.34, 0, 0.18, 0.52, 0.62, 0x415364)
    a.box(x, 0.81, 0.36, 0.18, 0.69, 0.11, 0x415364)
    a.box(x, 0.714, -0.224, 0.06, 0.213, 0.058, 0x474f53, 88)
    a.box(x, 0.831, 0, 0.084, 0.049, 0.512, 0x707c81, 88)
  }
  a.box(2, 0.71, 0, 0.67, 1.2, 0.65, 0x516070, 12)
  a.box(2, 1.08, 0, 0.72, 0.23, 0.67, 0x202334)
  for (let j = -2; j <= 2; j++) a.panel(2 + j * 0.115, 0.574, -0.337, 0.044, 0.64, 0x394753)
  a.panel(2, 1.067, -0.342, 0.512, 0.149, 0x090f15)
  a.box(2, 1.218, 0, 0.758, 0.086, 0.704, 0x677782, 88)
  a.box(2, 1.296, 0, 0.622, 0.073, 0.537, 0x343c41)
}
function kiosk(a: Front, ad: number) {
  a.box(0, 0.25, 0, 2.13, 0.23, 0.63, 0x223445)
  a.box(0, 1.68, 0, 1.86, 2.7, 0.43, 0x374254, 0, true)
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

// All three modules use the existing street furniture bays. They face
// the kerb and share the block's material, atlas and draw call.
function streetServices(a: Front, district: number, slot: number) {
  const seam = 0x202f3e,
    trim = 0x94a1a3
  if (district === 9 || slot === 2) {
    // Vermilion letter chute and a bank of parcel lockers.
    const red = district === 9 ? 0xe25035 : 0xab4043
    a.box(-0.94, 0.77, 0, 0.54, 1.41, 0.55, red)
    a.box(-0.94, 1.43, 0, 0.609, 0.135, 0.63, red)
    a.panel(-0.94, 1.25, -0.284, 0.429, 0.092, seam)
    a.box(-0.94, 1.32, -0.302, 0.46, 0.049, 0.12, trim)
    a.panel(-0.94, 0.96, -0.284, 0.307, 0.17, 0xffdfad)
    a.box(0.78, 1.11, 0.09, 1.89, 2.04, 0.8, seam, 0, true)
    a.box(0.78, 2.16, 0, 2.034, 0.11, 1.051, 0x53686f)
    for (let i = 0; i < 4; i++) {
      const x = 0.09 + 0.46 * i
      for (let j = 0; j < 5; j++)
        a.panel(
          x,
          0.386 + 0.38 * j,
          -0.32,
          0.435,
          0.352,
          i === 0 && j > 1 ? red : j % 2 ? 0x647486 : 0x526276,
        )
      a.panel(x + 0.166, 1.144, -0.331, 0.055, 1.817, 0x353f4c)
    }
    a.panel(0.053, 1.515, -0.334, 0.26, 0.204, 0xffe394, 2)
    a.box(0.78, 2.091, -0.399, 1.72, 0.034, 0.064, 0xffe2a7, 2)
  } else if (slot === 8) {
    for (const x of [-0.7, 0.7]) {
      for (const d of [-1, 1]) a.box(x + 0.436 * d, 0.216, 0.18, 0.15, 0.218, 0.225, seam)
      a.box(x, 0.695, 0, 1.103, 0.865, 0.87, 0x354547, 12, true)
      a.box(x, 1.134, 0, 1.148, 0.101, 0.926, x < 0 ? 0x287b76 : 0x3d6083)
      a.box(x, 1.058, -0.466, 0.415, 0.053, 0.11, seam)
      for (let j = -2; j <= 2; j++) a.panel(x + j * 0.183, 0.682, -0.44, 0.025, 0.65, 0x18262b)
      a.panel(x, 0.763, -0.444, 0.318, 0.267, trim)
      const face = (u: number, h: number) => a.at(x + u, h, -0.452)
      printFace(a.b, [face(-0.135, 0.65), face(0.135, 0.65), face(0.135, 0.88), face(-0.135, 0.88)], 1, false)
      for (const d of [-1, 1]) a.box(x + d * 0.482, 1.014, 0.29, 0.106, 0.119, 0.276, 0x232c33)

      for (const d of [-1, 1]) a.panel(x + 0.389 * d, 0.939, -0.444, 0.123, 0.092, 0xcc9350)
    }
  } else {
    a.box(0, 0.212, 0, 2.43, 0.305, 0.921, 0x727277)
    for (const d of [-1, 1]) {
      const x = d * 0.532
      a.box(x, 0.975, 0, 1.043, 1.26, 0.74, 0x576665, 88, true)
      a.panel(x, 1, -0.382, 0.93, 1.087, 0x798582)
      a.box(x - d * 0.36, 1.044, -0.408, 0.037, 0.23, 0.061, seam, 88)
      for (let i = 0; i < 4; i++) a.panel(x, 0.588 + 0.048 * i, -0.394, 0.578, 0.021, 0x353d41)
    }
    a.box(0, 1.615, 0, 2.231, 0.074, 0.874, 0x364950, 88)
    a.panel(-0.526, 1.316, -0.396, 0.275, 0.158, 0xffc849)
  }
}

export function dressing(b: Batch, ri: number, s: number, side: number, light: GroundLight) {
  const r = roads[ri]
  const p = r.at(s, side * (r.halfWidth + 1.65 + furnitureLine(ri, s, side)))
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
  if (ri === 0 && s <= 32) {
    // Leave the hotel drop-off and the box office open to the pavement.
    for (const x of [-2.4, 0, 2.4]) {
      a.box(x, 0.52, -0.86, 0.163, 0.906, 0.167, 0x6a7981)
      a.box(x, 0.904, -0.86, 0.18, 0.079, 0.183, 0xffcd84, 2)
    }
    light.spot(p, 4.7, 3.8, 0xffb576, 0.38, 0.29)
  } else if (i % 12 === 4) {
    shelter(a)
    light.spot(p, 5, 3.86, 0xffc092, 0.5, 0.59)
  } else if (i % 6 === 0) {
    bench(a)
    light.spot(p, 4.6, 2.3, 0, 0, 0.65)
  } else if (ri === 9 || ((ri === 1 || ri === 5 || ri === 10 || ri === 13) && (i + ri + side) % 5 < 3)) {
    streetServices(a, ri, i % 12)
    light.spot(p, 3.38, 2.16, 0, 0, 0.52)
  } else {
    p.yaw += side * 0.82
    kiosk(a, [4, 6, 8, 31, 5, 10, 12][Math.floor(i / 2) % 7])
    light.spot(p, 3.6, 3.69, 0x4bafdb, 0.52, 0.42)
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
  const rail = (s: number, z: number, t: number, end: number, final = false) => {
    for (const h of [0.39, 0.84]) b.beam(p(s, z, h), p(t, end, h), 0.107, 0x768692, 88)
    for (const [u, v] of final
      ? [
          [s, z],
          [t, end],
        ]
      : [[s, z]]) {
      const yaw = road.at(u).yaw
      b.box(p(u, v, 0.49), 0.16, 0.91, 0.16, 0x475767, 88, yaw)
      b.box(p(u, v, 0.97), 0.17, 0.067, 0.17, 0xf1be62, 2, yaw)
      b.box(p(u, v, 0.2), 0.28, 0.15, 0.28, 0x364357, 88, yaw)
    }
  }
  for (const [i, { p: q, model, occupied, a, b: next }] of parkingBays.entries()) {
    const s = a.station,
      t = next.station
    b.quad(p(s, 12), p(s, 32), p(t, 32), p(t, 12), 0x505761, 10.09375, 20, s - t, 0, -1 - s)
    b.quad(p(s, 18, 0.14), p(s + 0.108, 18, 0.14), p(s + 0.108, 24, 0.14), p(s, 24, 0.14), 0xbec3c0)
    b.quad(p(s, 24, 0.14), p(t, 24, 0.14), p(t, 24.13, 0.14), p(s, 24.13, 0.14), 0xbec3c0)
    rail(s, 32, t, 32, i === parkingBays.length - 1)
    if (!i || i === parkingBays.length - 1) {
      const end = !i ? s : t
      for (let n = 0; n < 4; n++) rail(end, 14.2 + 4.45 * n, end, 14.2 + 4.45 * (n + 1))
      if (i) b.quad(p(t - 0.108, 18, 0.14), p(t, 18, 0.14), p(t, 24, 0.14), p(t - 0.108, 24, 0.14), 0xbec3c0)
    }
    if (!occupied) continue
    parkedCar(b, q, model, colors[i % colors.length])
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
