import { roadLuminaire } from './nightPhotometry'
import { sidewalkOffset, walkLane } from '../../shared/sidewalks'
import { isLumenRoad } from '../../shared/lumen'
import { areaOf, crossing, offset, roads, type Pose } from '../../shared/roads'
import { facilityAt } from '../../shared/curbs'
import { Front } from './frontage'
import { type Batch, pt } from './geometry'
import type { GroundLight } from './groundLight'
import { Print } from './prints'
import { clearance } from './streetscape'

const steel = 0x556a80,
  iron = 0x273541,
  brass = 0xb28053
function glow(b: Batch, p: Pose, y: number, w: number, color: number, road = false) {
  b.quad(
    pt(p, y - w * 0.5, -w * 0.5),
    pt(p, y - w * 0.5, w * 0.5),
    pt(p, y + w * 0.5, w * 0.5),
    pt(p, y + w * 0.5, -w * 0.5),
    color,
    road ? 4.0625 : 4,
  )
}

function globe(a: Front, x: number, y: number, z: number, r: number, color: number, shade: boolean) {
  const ring = (j: number, rad: number, dy: number) =>
    a.at(x + rad * Math.cos((j * Math.PI) / 3), y + dy, z + rad * Math.sin((j * Math.PI) / 3))
  const shape = shade
    ? [
        [0.79, -1.13],
        [1, -0.56],
        [1, 0.58],
        [0.79, 1.13],
      ]
    : [
        [0.54, -1],
        [1, 0.99],
        [0.9, 1.13],
        [0.12, 1.83],
      ]
  for (let j = 0; j < 6; j++)
    for (let i = 1; i < shape.length; i++) {
      const [lo, h] = shape[i - 1],
        [hi, t] = shape[i]
      const cap = !shade && i > 1
      a.b.quad(
        ring(j, r * lo, r * h),
        ring(j + 1, r * lo, r * h),
        ring(j + 1, r * hi, r * t),
        ring(j, r * hi, r * t),
        cap ? iron : color,
        cap ? 0 : shade ? 2 : 2.0625,
      )
    }
  a.box(x, y - r * 1.12, z, r * 1.11, 0.109, r * 1.14, shade ? iron : brass)
  if (shade) a.box(x, y + r * 1.12, z, r * 1.22, 0.118, r * 1.24, iron)
}

export function streetLamp(b: Batch, halo: Batch, light: GroundLight, ri: number, i: number, side: number) {
  const r = roads[ri],
    p = r.at(i, side * (r.halfWidth + sidewalkOffset(ri,i,side) + 0.51))
  if (crossing(r.at(i), 4) || facilityAt(ri, i, side, 27) || clearance(p) < 0.28) return
  const a = new Front(b, p),
    district = areaOf(ri, i)
  const lamp = (x: number, y: number, z: number, color: number, size: number, power: number) => {
    glow(halo, offset(p, x, z), a.y + y, size, color, true)
    light.lamps.add(
      offset(p, x, z),
      a.y + y,
      ri === 5 || ri === 6 || ri === 11 ? 0.62 : 1.9,
      ri === 5 || ri === 6 || ri === 11 ? 0.38 : 0.23,
      roadLuminaire(color),
    )
    light.spot(offset(p, x - side * 1.69, z), size * 1.26, size * 1.63, roadLuminaire(color), power)
  }
  light.spot(p, 2.72, 2.55, 0, 0, 0.78)
  if (isLumenRoad(ri)) {
    // Human-scale service streets and brushed-metal boulevard lanterns rather
    // than the industrial quay floodlights from the surrounding territory.
    const avenue = r.halfWidth >= 10
    const h = avenue ? 8.2 : 5.5
    const x = avenue ? -side * 1.65 : -side * 0.32
    const ink = avenue ? 0xd2e7fc : 0xe9ddcc
    a.box(0, 0.5, 0, 0.27, 0.99, 0.27, 0x404348)
    a.box(0, h * 0.5, 0, 0.129, h, 0.129, 0x545a60)
    a.box(0, 1.04, 0, 0.21, 0.09, 0.21, brass)
    if (avenue) {
      a.b.beam(a.at(0, h - 0.34, 0), a.at(x, h + 0.16, 0), 0.095, steel)
      a.box(x, h + 0.14, 0, 1.34, 0.15, 0.56, iron)
      a.box(x, h + 0.048, 0, 1.08, 0.047, 0.4, ink, 2.0625)
      // A lower warm pedestrian arm gives the pavement a separate pool of light.
      a.b.beam(a.at(0, h - 2.9, 0), a.at(side * 0.89, h - 2.61, 0), 0.071, iron)
      a.box(side * 0.93, h - 2.63, 0, 0.61, 0.16, 0.3, brass)
      a.box(side * 0.93, h - 2.735, 0, 0.43, 0.051, 0.22, 0xffd39a, 2.0625)
      light.spot(offset(p, side * 3.2), 4, 7, roadLuminaire(0xffbb76), 0.25)
    } else {
      a.box(x, h, 0, 0.74, 0.075, 0.74, iron)
      a.box(x, h - 0.2, 0, 0.32, 0.36, 0.32, ink, 2.0625)
      a.box(x, h - 0.42, 0, 0.49, 0.075, 0.49, iron)
    }
    lamp(x, h - (avenue ? 0 : 0.21), 0, ink, avenue ? 10.5 : 7.5, avenue ? 0.56 : 0.48)
  } else if (ri === 5 || ri === 6 || ri === 11) {
    // Pairs of lanterns light the pavements of the older district.
    a.box(0, 2.73, 0, 0.163, 5.51, 0.163, iron)
    a.box(0, 0.72, 0, 0.312, 1.37, 0.312, iron)
    a.box(0, 1.41, 0, 0.33, 0.071, 0.33, brass)
    a.box(0, 4.53, 0, 0.15, 0.13, 2.2, iron)
    for (const s of [-1, 1]) {
      a.b.beam(a.at(0, 3.75, 0), a.at(0, 4.51, s * 0.94), 0.063, brass)
      globe(a, 0, 4.93, s * 0.944, 0.338, 0xffc480, false)
      lamp(0, 4.93, s * 0.944, 0xffab5e, 6.4, 0.37)
    }
  } else if (district === 3) {
    // Taller quayside floodlights with paired luminaires and hazard bands.
    a.box(0, 6.44, 0, 0.232, 13.05, 0.237, steel)
    a.box(0, 1.01, 0, 0.38, 2.08, 0.381, iron)
    for (const y of [0.62, 1.27, 1.92]) a.box(0, y, 0, 0.39, 0.25, 0.39, 0xffab29)
    a.box(0, 12.56, 0, 0.34, 0.29, 3.92, steel)
    for (const s of [-1, 1]) {
      a.box(0, 12.58, 1.13 * s, 1.39, 0.47, 1.53, iron)
      a.box(-side * 0.314, 12.294, 1.13 * s, 0.98, 0.132, 1.36, 0xaaffdf, 2.0625)
    }
    lamp(-side * 1.79, 12.14, 0, i % 96 === 0 ? 0xff9035 : 0x65e3ca, 12.8, 0.69)
  } else if (district === 2) {
    a.box(0, 3.62, 0, 0.211, 7.32, 0.22, 0x6b594b)
    a.b.beam(a.at(0, 5.42, 0), a.at(-side * 1.73, 6.66, 0), 0.075, steel)
    a.box(-side * 1.18, 6.69, 0, 2.81, 0.151, 0.25, steel)
    a.box(-side * 2.24, 6.54, 0, 1.39, 0.34, 0.79, iron)
    a.box(-side * 2.28, 6.34, 0, 1.14, 0.12, 0.6, 0xccefc3, 2.0625)
    lamp(-side * 2.27, 6.31, 0, i % 96 ? 0x76deb0 : 0xffa65c, 9.3, 0.66)
  } else if (district === 1) {
    a.box(0, 4.45, 0, 0.18, 9.03, 0.18, steel)
    a.b.beam(a.at(0, 8.58, 0), a.at(-side * 2.3, 9.47, 0), 0.14, steel)
    a.box(-side * 2.71, 9.46, 0, 1.9, 0.19, 0.63, 0x555d6a)
    a.box(-side * 2.73, 9.33, 0, 1.7, 0.16, 0.59, 0xffe6bd, 2.0625)
    lamp(-side * 2.73, 9.27, 0, 0xffa651, 10, 0.77)
  } else {
    a.box(0, 4.19, 0, 0.18, 8.49, 0.204, iron)
    a.box(0, 0.78, 0, 0.321, 1.57, 0.314, steel)
    a.b.beam(a.at(0, 7.29, 0), a.at(-1.73 * side, 8.32, 0), 0.078, steel)
    a.box(-side * 1.51, 8.36, 0, 3.53, 0.223, 0.263, steel)
    a.box(-side * 2.13, 8.21, 0, 2.13, 0.085, 0.291, ri === 10 ? 0xffcaa1 : ri === 9 ? 0xe0cfff : i % 96 ? 0xffd9ad : 0xa2e4ef, 2.0625)
    a.box(-side * 0.096, 5.67, 0, 0.052, 4.98, 0.101, ri === 10 ? 0xff8c5b : 0xf14e91, 2)
    lamp(
      -side * 2.13,
      8.2,
      0,
      ri === 10 ? 0xff905b : ri === 9 ? 0xbca0ed : i % 96 ? 0xe9b98a : 0x8ad3e0,
      10.49,
      0.77,
    )
  }
}

// These open frames and wires do not create a rain shelter. All overhead
// elements are above truck height. Check both feet against other roads.
export function spanStreet(b: Batch, halo: Batch, light: GroundLight, ri: number, i: number) {
  const market = ri === 6
  // The original 40m bazaar gate has its eastern foot in the hidden Copper
  // passage. Retreat four metres to a clear, still visible approach rather
  // than deleting a landmark or leaving a post on the driving surface.
  if (market ? i !== 36 && (i < 60 || i > 140 || i % 20 !== 0) : ri !== 8 || (i !== 56 && i !== 176)) return false
  const road = roads[ri],
    p = road.at(i),
    w = road.halfWidth + walkLane + 1.17
  if (crossing(p, 8) || [-1, 1].some((s) => facilityAt(ri, i, s, 16) || clearance(offset(p, s * w)) < 0.86))
    return false
  const a = new Front(b, p)
  if (market) {
    for (const s of [-1, 1]) {
      a.box(s * w, 4.77, 0, 0.176, 9.69, 0.176, iron)
      a.box(s * w, 1.19, 0, 0.319, 2.47, 0.319, 0x87262a)
      a.box(s * w, 9.63, 0, 0.31, 0.2, 0.31, brass)
    }
    const wire = (u: number) => 8.01 + 1.39 * u * u
    for (let j = -6; j < 6; j++)
      a.b.beam(a.at((j * w) / 6, wire(j / 6), 0), a.at(((j + 1) * w) / 6, wire((j + 1) / 6), 0), 0.041, iron)
    const gateway = i === 36 || i === 140
    if (gateway) {
      a.box(0, 7.04, 0, 6.78, 1.91, 0.35, 0x451721)
      a.box(0, 8.13, 0, 7.38, 0.28, 0.82, iron)
      for (const f of [-1, 1]) {
        a.box(f * 3.21, 8.26, 0, 0.111, 0.84, 0.11, iron)
        const center = offset(p, 0, f * 0.201)
        if (f > 0) center.yaw += Math.PI
        new Front(b, center, a.y).label(0, 7.04, 0, 6.59, 1.76, Print.Bazaar)
      }
    }
    for (let j = -5; j <= 5; j++) {
      if (gateway && Math.abs(j) < 3) continue
      const x = (j * w) / 6,
        y = wire(j / 6)
      const amber = (j + i / 20) % 3 === 0
      a.box(x, y - 0.43, 0, 0.033, 0.86, 0.033, iron)
      globe(a, x, y - 0.91, 0, 0.352, amber ? 0xffac40 : 0xf63526, true)
      glow(halo, offset(p, x), a.y + y - 0.91, 3.5, amber ? 0xff7d28 : 0xff2216)
    }
    light.lamps.add(p, a.y + 7.37, 10, 0.28, 0xff6532)
    light.spot(p, 10.21, 13.18, 0xff6f45, 0.52)
  } else {
    for (const side of [-1, 1]) {
      for (const z of [-1.45, 1.45]) {
        a.box(side * w, 5, z, 0.563, 10.25, 0.565, steel)
        for (const h of [0.38, 1, 1.62]) a.box(side * w, h, z, 0.581, 0.334, 0.592, 0xff8d22)
      }
      a.box(side * w, 10.24, 0, 1.17, 0.38, 4.21, steel)
      a.box(side * 4.28, 8.013, 0, 4.15, 0.153, 0.78, 0xaceaff, 2)
      light.spot(offset(p, side * 4.28), 8.18, 8.22, 0x7ee5fc, 0.84)
    }
    a.box(0, 8.47, 0, 2 * w + 0.7, 0.69, 3.89, iron)
    a.box(0, 9.34, 0, 2 * w, 0.62, 0.71, 0xaa5631)
    for (const s of [-1, 1]) {
      a.box(0, 9.84, 1.47 * s, 2 * w, 0.132, 0.119, steel)
      for (let j = -4; j <= 4; j++) a.box(j * 2.47, 9.23, 1.47 * s, 0.116, 1.43, 0.117, steel)
      const panel = offset(p, 0, s * 2.02)
      if (s > 0) panel.yaw += Math.PI
      const f = new Front(b, panel, a.y)
      f.box(0, 8.58, 0, 8.46, 2.13, 0.32, iron)
      f.label(0, 8.58, -0.18, 8.31, 1.99, Print.Customs)
    }
  }
  return true
}
// Skywalk, maintenance catwalk and service crossing share the footprint of
// the existing covered spans. Only the structural finish changes.
export function overpass(b: Batch, p: Pose, station: number, area: number, tint: number) {
  const a = new Front(b, p),
    showcase = station === 40
  for (const side of [-1, 1]) {
    a.box(side * (13 + walkLane), 3.8, 0, 2.13, 8.84, 8.19, 0x3b4259)
    a.box(side * (12.94 + walkLane), 7.36, 0, 3.16, 0.78, 9.46, steel)
    for (const z of [-3.51, 3.51]) {
      a.b.beam(a.at(side * (12.72 + walkLane), 4.15, z), a.at(side * 9.69, 7.92, z), 0.352, steel)
      a.box(side * (11.91 + walkLane), 3.17, z, 0.131, 6.21, 0.151, tint, 2)
    }
    a.box(side * 5.67, 7.71, 0, 0.46, 0.076, 8.07, showcase ? 0xa4ebff : 0xffb264, 2)
  }
  a.box(0, 8.07, 0, 105, 0.61, 11, 0x374259)
  a.box(0, 9.04, 0, 105, 1.38, 10.81, showcase ? 0x416e8e : 0x363e52, showcase ? 22 : 12)
  a.box(0, 9.82, 0, 104, 0.29, 11.31, tint, 2)
  if (showcase) {
    a.box(0, 11.09, 0, 33, 2.38, 10.43, 0x386078, 22)
    a.box(0, 12.47, 0, 33.3, 0.41, 10.77, 0x2e3b59)
    for (const s of [-1, 1])
      for (let j = -5; j <= 5; j++) a.box(j * 2.93, 11.073, s * 5.256, 0.11, 2.3, 0.136, iron)
  }
  for (const dir of [-1, 1]) {
    const face = offset(p, 0, dir * 5.57)
    if (dir > 0) face.yaw += Math.PI
    const front = new Front(b, face, a.y)
    for (const side of [-1, 1])
      for (let j = 0; j < 4; j++) {
        const x = side * (6.4 + j * 2.42)
        front.b.beam(front.at(x, 8.26, -0.06), front.at(x + side * 2.42, 9.76, -0.06), 0.143, steel)
        if (showcase) front.b.beam(front.at(x, 8, -0.18), front.at(x + side * 1.46, 8, -0.18), 0.061, tint, 2)
      }
    front.box(0, 8.87, -0.13, 13.45, 3.26, 0.44, iron)
    front.label(0, 8.87, -0.39, 13, 2.87, showcase ? 0 : 26 + area)
  }
}
