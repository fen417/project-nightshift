import { boxOffice, grandEntry } from './entrances'
import type { Parcel } from './urbanPlan'
import { streetArchitecture } from './urbanArchitecture'
import { stationWorks, viaductWorks, carriage } from './urbanTransit'
import { meridian, siteDetail } from './meridian'
import { cityLife } from './urbanLife'
import { ground, offset, roads, type Pose } from '../../../shared/roads'
import { Front } from '../frontage'
import { Batch, pt, type Point } from '../geometry'
import { Print } from '../prints'
import type { Landscape } from './kit'
import { clearance, lot as buildLot } from '../streetscape'
import { addFacadeProfiles } from './facadeProfiles'
import { urbanServiceDetail, sidewalkRailing } from './serviceStreets'
import { sidewalkReserved } from '../../../shared/sidewalks'
import { alleyClearance } from '../../../shared/serviceAlleys'

const iron = 0x283a40,
  bronze = 0x896e48,
  zinc = 0x697a85,
  stone = 0xb29b7e
const ivory = 0xffdfac,
  wood = 0x74503c
const folio = [0xc38a51, 0x918391, 0x3e7a73, 0x9c4b45, 0x998e62, 0x566e89]
type District = Pick<Landscape, 'detail'> & Partial<Pick<Landscape, 'far' | 'light'>>
export interface CityPlot {
  p: Pose
  width: number
  height: number
  kind: string
  road: number
  station: number
  side: number
  parcel?: Parcel
}
const joint = (a: Front, b: Point, c: Point, size: number, color: number) =>
  a.b.beam(a.at(...b), a.at(...c), size, color)
const ring = (a: Front, x: number, y: number, z: number, r: number, col: number) => {
  const v = (i: number) => a.at(x + r * Math.cos((i * Math.PI) / 6), y + r * Math.sin((i * Math.PI) / 6), z)
  for (let i = 0; i < 12; i += 2) a.b.quad(v(i), v(i + 1), v(i + 2), a.at(x, y, z), col)
}
function gallery(a: Front, cx: number, w: number, variant: number, fine: boolean) {
  const isBooks = variant === 0,
    isCafe = variant === 1
  const ink = isBooks ? 0x35534d : isCafe ? 0x624038 : 0x3d4152
  if (!fine) {
    // Real projecting display: open eye-line, opaque back, jamb returns and two distances of merchandise.
    a.panel(cx, 1.94, -0.175, w, 3.48, ink)
    a.panel(cx, 2.27, -0.183, w * 0.87, 2.25, isCafe ? 0x9a7150 : isBooks ? 0x909078 : 0x8f7867, 20)
    // Taper the display cheek to the window line. The bright edge and darker
    // return turn with the car instead of reading as a rectangular box.
    for (const end of [-1, 1]) {
      const outer = cx + end * w * 0.5,
        inside = outer - end * 0.24
      a.b.quad(
        a.at(outer, 0.17, -0.13),
        a.at(outer, 3.74, -0.13),
        a.at(outer, 3.74, -1.34),
        a.at(outer, 0.17, -1.34),
        ink,
        15,
        1.21,
        3.57,
      )
      a.b.quad(
        a.at(outer, 0.17, -1.34),
        a.at(outer, 3.74, -1.34),
        a.at(inside, 3.74, -1.64),
        a.at(inside, 0.17, -1.64),
        stone,
        15,
        0.38,
        3.57,
      )
      a.b.quad(
        a.at(inside, 0.17, -1.64),
        a.at(inside, 3.74, -1.64),
        a.at(inside, 3.74, -0.14),
        a.at(inside, 0.17, -0.14),
        bronze,
      )
      a.panel(inside, 1.98, -1.647, 0.065, 3.5, bronze, 88)
    }
    a.box(cx, 3.68, -0.82, w, 0.21, 1.42, ink)
    a.b.quad(
      a.at(cx - w / 2, 3.57, -1.48),
      a.at(cx + w / 2, 3.57, -1.48),
      a.at(cx + w / 2 - 0.16, 3.42, -1.27),
      a.at(cx - w / 2 + 0.16, 3.42, -1.27),
      bronze,
    )
    a.panel(cx, 3.53, -1.49, w - 0.36, 0.075, bronze, 88)
    a.box(cx, 3.447, -0.97, w * 0.69, 0.035, 0.22, ivory, 2)
    for (const end of [-1, 1]) a.box(cx + end * w * 0.23, 2.02, -1.57, 0.07, 3.04, 0.085, bronze)
    a.box(cx, 2.91, -1.57, w, 0.08, 0.082, bronze)
    if (isCafe) {
      a.box(cx, 1.049, -1.124, w * 0.82, 0.92, 0.46, wood)
      a.box(cx, 1.55, -1.124, w * 0.88, 0.08, 0.5, stone)
      for (const dx of [-0.32, 0.31]) {
        const xp = cx + dx * w
        a.box(xp, 2.88, -0.71, 0.05, 1.1, 0.05, iron)
        a.box(xp, 2.31, -0.71, 0.52, 0.13, 0.45, ivory, 2)
      }
    } else {
      for (const y of [0.85, 1.67, 2.52]) {
        a.box(cx, y, -0.52, w * 0.91, 0.09, 0.61, wood)
        for (let i = 0; i < 5; i++) {
          const xp = cx + w * (i - 2) * 0.164
          a.box(
            xp,
            y + 0.22,
            -0.47,
            w * 0.11,
            0.37 + (i % 2) * 0.18,
            0.31,
            folio[(i + Math.floor(y * 3) + variant) % folio.length],
          )
        }
      }
      // Record shop has sleeve bins near the glass rather than another shelf.
      if (!isBooks) a.box(cx, 1.14, -1.1, w * 0.8, 0.26, 0.43, wood)
    }
    // Brass trade badges cast across a dark enamel fascia; unlike a billboard they remain legible edge-on.
    a.box(cx, 0.84, -1.637, 1.51, 0.51, 0.075, bronze)
    a.panel(cx, 0.84, -1.681, 1.4, 0.4, 0x354547)
    if (isBooks) {
      for (const d of [-1, 1]) {
        a.b.quad(
          a.at(cx, 0.69, -1.705),
          a.at(cx + d * 0.36, 0.75, -1.705),
          a.at(cx + d * 0.36, 0.99, -1.705),
          a.at(cx, 0.93, -1.705),
          ivory,
        )
      }
    } else if (isCafe) {
      a.panel(cx - 0.04, 0.84, -1.705, 0.4, 0.2, ivory)
      a.panel(cx + 0.19, 0.85, -1.706, 0.1, 0.1, bronze)
      a.panel(cx - 0.01, 0.7, -1.705, 0.61, 0.037, ivory)
    } else {
      ring(a, cx, 0.84, -1.705, 0.17, bronze)
      ring(a, cx, 0.84, -1.713, 0.064, ivory)
    }
  } else {
    if (isCafe) {
      for (let i = 0; i < 4; i++) {
        const x = cx + (i - 1.5) * w * 0.18
        a.box(x, 1.68, -1.09, 0.14, 0.18, 0.15, i % 2 ? stone : 0xa2b7b5)
        a.box(x + 0.078, 1.68, -1.09, 0.054, 0.07, 0.05, ivory)
      }
      a.panel(cx, 2.53, -0.21, w * 0.31, 0.64, 0x262d2a)
      for (let i = 0; i < 4; i++)
        a.panel(cx, 2.74 - i * 0.124, -0.23, w * (i % 2 ? 0.18 : 0.23), 0.025, 0xdfcca1)
    } else {
      if (isBooks) a.box(cx, 1.187, -1.017, w * 0.765, 0.068, 0.63, wood)
      for (let j = 0; j < 6; j++) {
        const xp = cx + (j - 2.5) * w * 0.127
        a.box(xp, 1.47, -1.04, 0.32, 0.5, 0.07, folio[(j + variant) % folio.length])
        a.panel(xp, 1.53, -1.085, 0.2, 0.025, ivory)
      }
    }
  }
}
function escape(a: Front, x: number, levels: number) {
  // Continuous alternating stairs, both stringers and landing connections are physical geometry.
  for (let i = 0; i < levels; i++) {
    const y = 6.54 + i * 3.24,
      dir = i % 2 ? 1 : -1,
      xp = x + dir * 1.58
    a.box(xp, y, -0.87, 1.27, 0.15, 1.85, iron)
    joint(a, [xp - 0.51, y - 1.02, 0.19], [xp - 0.51, y, -1.62], 0.07, iron)
    joint(a, [xp + 0.51, y - 1.02, 0.19], [xp + 0.51, y, -1.62], 0.07, iron)
    a.box(xp, y + 0.87, -1.78, 1.27, 0.069, 0.065, zinc)
    for (const t of [-0.55, 0.55]) a.box(xp + t, y + 0.45, -1.78, 0.061, 0.85, 0.068, iron)
    a.panel(xp, y + 1.02, -0.19, 0.83, 1.91, 0x242e32)
    if (i === levels - 1) break
    const start = x + dir * 1.03,
      end = x - dir * 1.03
    for (const z of [-0.33, -1.56]) {
      joint(a, [start, y + 0.06, z], [end, y + 3.24, z], 0.076, iron)
      joint(a, [start, y + 0.97, z], [end, y + 4.15, z], 0.042, zinc)
    }
    for (let t = 0; t < 13; t++)
      a.box(
        start + ((end - start) * (t + 0.5)) / 13,
        y + 0.14 + (t / 13) * 3.24,
        -0.947,
        0.23,
        0.085,
        1.29,
        zinc,
      )
  }
}
function roof(a: Front, p: CityPlot, fine: boolean) {
  if (p.kind === 'conservatory' || p.kind === 'hotel') return
  const top =
    p.kind === 'cinema'
      ? 13.9
      : p.kind === 'terminal'
        ? 17.25
        : p.kind === 'loft'
          ? 17.11
          : p.kind === 'studio'
            ? Math.max(16, p.height) + 0.31
            : p.kind === 'arcade'
              ? Math.min(21, p.height) + 0.22
              : p.kind === 'parkade'
                ? 14.255
                : p.height + 0.425
  const cx = p.kind === 'frontage' || p.kind === 'bazaar' ? p.width * 0.36 : -p.width * 0.255
  const z = p.kind === 'loft' ? 21.61 : p.kind === 'parkade' ? 4.5 : p.kind === 'cinema' ? 13.9 : 11.6
  if (!fine) {
    const isTall = p.height > 43 && p.kind === 'studio'
    if (isTall) {
      for (let j = 0; j < 3; j++) {
        const size = p.width * (0.62 - j * 0.134),
          y = top + 1.55 + j * 3.1
        a.box(0, y, 13, size, 3.1, size * 0.92, j % 2 ? 0x566064 : 0x727578)
        a.box(0, y + 1.49, 13, size + 0.32, 0.2, size * 0.92 + 0.32, stone)
        for (const s of [-1, 1])
          a.panel(s * size * 0.31, y, 13 - size * 0.46 - 0.016, size * 0.12, 2.27, 0xe4aa68, 2)
      }
      a.box(0, top + 10.9, 13, 0.14, 3.2, 0.14, zinc)
      a.box(0, top + 12.54, 13, 0.18, 0.2, 0.18, 0xe13e36, 2)
    } else {
      a.box(cx, top + 0.19, z, 2.18, 0.38, 3.17, 0x383c42)
      a.box(cx, top + 0.81, z, 1.98, 0.88, 2.94, 0x6e7a7b)
      for (const dx of [-0.52, 0.52]) a.box(cx + dx, top + 1.29, z, 0.77, 0.1, 2.37, iron)
      a.box(cx, top + 0.51, z + 2.15, 0.78, 0.61, 1.73, zinc)
    }
  } else if (!(p.height > 43 && p.kind === 'studio')) {
    for (let i = 0; i < 7; i++) a.box(cx, top + 0.49 + i * 0.102, z - 1.49, 1.58, 0.039, 0.05, zinc)
  }
}
// Chamfered metal/stone oriel. Opaque inset glazing, independent reveals and a real sill give the
// floors parallax and a planted silhouette even when wet windows are dark. Work stays above the shop fascia.
function oriel(a: Front, p: CityPlot) {
  const x = p.side * p.width * 0.211,
    start = 8.3,
    levels = Math.min(4, Math.floor((p.height - start - 0.76) / 3.36))
  if (levels < 1) return
  const edge = [
    [-2.5, -0.18],
    [-1.85, -1.24],
    [1.85, -1.24],
    [2.5, -0.18],
  ]
  for (let i = 0; i < levels; i++) {
    const h = start + i * 3.36
    for (let k = 1; k < edge.length; k++) {
      const [x0, z0] = edge[k - 1],
        [x1, z1] = edge[k]
      const at = (t: number, y: number, d = 0) => a.at(x + x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t - d)
      const band = (lo: number, hi: number, c: number, d = 0, material = 0) =>
        a.b.quad(
          at(0, lo, d),
          at(1, lo, d),
          at(1, hi, d),
          at(0, hi, d),
          c,
          material,
          Math.hypot(x1 - x0, z1 - z0),
          hi - lo,
        )
      band(h - 0.2, h + 0.38, stone)
      band(h + 0.38, h + 2.86, 0x26383a)
      const warm = (i + ((p.station / 24) % 4) + k) % 5 < 2
      a.b.quad(
        at(0.07, h + 0.56, 0.014),
        at(0.93, h + 0.56, 0.014),
        at(0.93, h + 2.72, 0.014),
        at(0.07, h + 2.72, 0.014),
        warm ? 0xa38058 : 0x394d52,
        warm ? 2 : 22,
      )
      band(h + 2.79, h + 3.16, bronze)
      band(h + 2.05, h + 2.13, iron, 0.035)
      if (k === 2)
        for (const t of [0.34, 0.66]) a.b.beam(at(t, h + 0.38, 0.032), at(t, h + 2.86, 0.032), 0.048, bronze)
      for (const t of [0, 1]) a.b.beam(at(t, h + 0.35, 0.018), at(t, h + 2.85, 0.018), 0.067, stone)
    }
    // Floor and ceiling returns close the shell at top/bottom.
    const cap = (y: number) =>
      a.b.quad(
        a.at(x - 2.5, y, -0.18),
        a.at(x - 1.85, y, -1.24),
        a.at(x + 1.85, y, -1.24),
        a.at(x + 2.5, y, -0.18),
        stone,
      )
    if (!i) cap(h - 0.2)
    cap(h + 3.16)
  }
}
function porchFurniture(a: Front, p: CityPlot) {
  const x = -p.side * p.width * 0.405
  // Meter and letter box are wall-mounted, clear of sidewalks and launch/gas areas.
  a.box(x, 1.39, -0.64, 0.6, 0.84, 0.4, 0x385d55)
  a.box(x, 1.51, -0.12, 0.44, 0.27, 0.72, iron, 88)
  a.panel(x, 1.62, -0.862, 0.42, 0.056, 0x192c2c)
  a.box(x, 1.81, -0.62, 0.64, 0.08, 0.5, 0x496b60)
  a.box(x + 0.82, 2.18, -0.44, 0.36, 0.54, 0.19, 0x596563)
  a.panel(x + 0.82, 2.23, -0.548, 0.21, 0.16, 0x273631)
  a.box(x + 0.82, 2.16, -0.077, 0.16, 0.14, 0.62, iron, 88)
  joint(a, [x + 0.82, 1.93, -0.39], [x + 0.82, 0.42, -0.39], 0.033, zinc)
}

function facade(a: Front, p: CityPlot, tier: number) {
  streetArchitecture(a, p, tier)
  const slot = p.station / 24,
    variant = (slot + p.road + (p.side > 0 ? 1 : 0)) % 3
  if (tier === 1) {
    roof(a, p, false)
    return
  }
  if (tier === 3) {
    roof(a, p, true)
  }
  if (['frontage', 'loft', 'studio'].includes(p.kind)) {
    // Select the commercial bay, not the building's centre door. No figures outdoors or obstacles on the road.
    const x = p.width * (p.side > 0 ? 0.245 : -0.245)
    gallery(a, x, p.width * 0.36, variant, tier === 3)
    if (tier === 2 && p.kind === 'frontage' && ![5, 9, 13].includes(p.road)) oriel(a, p)
    if (tier === 3) porchFurniture(a, p)
    if (tier === 2 && p.kind === 'loft') escape(a, -x, 3)
  }
  if (p.kind === 'cinema' && tier === 2) {
    boxOffice(a)
    for (const s of [-1, 1])
      a.label(s * 2.88, 1.19, -0.28, 1.25, 0.52, s < 0 ? Print.Eclipse : Print.Tide, 16)
  }
  if (p.kind === 'hotel' && tier === 2) {
    grandEntry(a)
    for (const s of [-1, 1]) {
      a.box(s * 2.94, 1.03, -2.59, 1.01, 1.51, 0.65, wood)
      a.box(s * 2.94, 1.83, -2.59, 1.16, 0.11, 0.81, bronze)
      a.box(s * 2.94, 2.02, -2.58, 0.29, 0.26, 0.21, stone)
    }
  }
  if (p.kind === 'terminal' && tier === 2) {
    for (const s of [-1, 1]) {
      a.box(s * p.width * 0.23, 0.78, -1.06, 3.15, 0.15, 0.62, wood)
      for (const dx of [-1.14, 1.14]) {
        a.box(s * p.width * 0.23 + dx, 0.52, -1.04, 0.13, 0.41, 0.49, iron)
      }
    }
    ring(a, 0, 6.2, -0.44, 0.84, bronze)
    ring(a, 0, 6.2, -0.47, 0.73, 0xd7bb8b)
    joint(a, [0, 6.2, -0.49], [0.07, 6.7, -0.49], 0.034, iron)
    joint(a, [0, 6.2, -0.49], [-0.32, 6.01, -0.49], 0.044, iron)
  }
}

// Geometry uses the actual railway centreline; a change in the underlying curve moves every plate and tie.
const track = roads[2],
  deck = 11.2
const rt = (s: number, x: number, y: number) => pt(track.at(s, x), deck + y)
const trackStrip = (b: Batch, s: number, t: number, l: number, r: number, y: number, c: number) => {
  b.quad(rt(s, l, y), rt(t, l, y), rt(t, r, y), rt(s, r, y), c)
}
function railway(b: Batch, from: number, to: number, fine: boolean) {
  for (let s = from; s < to; s += 4) {
    const t = Math.min(to, s + 4)
    for (const side of [-1, 1]) {
      if (!fine) {
        for (const h of [-1.21, -0.16]) b.beam(rt(s, 3.12 * side, h), rt(t, 3.12 * side, h), 0.087, zinc)
        b.beam(rt(s, 3.13 * side, -1.16), rt(t, 3.13 * side, -0.24), 0.071, iron)
        if (s % 8 === 0) b.beam(rt(s, 3.13 * side, -1.2), rt(s, 3.13 * side, -0.18), 0.095, zinc)
      } else {
        if (s % 8 === 0) {
          const a = new Front(b, track.at(s), deck)
          a.box(side * 3.19, -0.69, 0, 0.09, 0.96, 0.33, bronze)
          for (const h of [-1, -0.4]) a.box(side * 3.25, h, 0, 0.07, 0.086, 0.086, zinc)
        }
        b.beam(rt(s, 3.21 * side, -0.39), rt(t, 3.21 * side, -0.39), 0.033, 0x454647)
      }
    }
    if (fine) {
      for (let j = s; j < t; j += 1) {
        const a = new Front(b, track.at(j), deck)
        a.box(0, -0.165, 0, 2.56, 0.076, 0.22, 0x7d6557)
      }
    }
  }
}
function station(b: Batch, s: number, side: number, fine: boolean) {
  const near = 2.22 * side,
    far = 5.85 * side,
    floor = 0.57
  for (let t = s - 16; t < s + 16; t += 4) {
    const a = new Front(b, track.at(t + 2), deck)
    if (!fine) {
      trackStrip(b, t, t + 4, near, far, floor, 0x9d9b8f)
      trackStrip(b, t, t + 4, 2.44 * side, 2.63 * side, floor + 0.018, 0xe1b46b)
      for (const x of [near, far])
        b.quad(rt(t, x, floor), rt(t + 4, x, floor), rt(t + 4, x, -0.09), rt(t, x, -0.09), 0x5c646b)
      if (t % 8 === 0) {
        const x = 5.42 * side
        a.box(x, 2.39, 0, 0.155, 3.64, 0.23, iron)
        a.box(x, 0.71, 0, 0.54, 0.28, 0.52, 0x688189)
        joint(a, [x, 3.05, 0], [2.81 * side, 4.14, 0], 0.09, iron)
        joint(a, [x, 3.18, 0], [5.77 * side, 4.37, 0], 0.115, iron)
        a.box(3.88 * side, 3.97, 0, 0.33, 0.1, 1.48, 0xdde7e9, 2)
        // Existing deck carries the platform extensions via steel triangular outrigger frames.
        joint(a, [2.77 * side, -1.02, 0], [5.65 * side, -0.11, 0], 0.15, iron)
        a.box(4.31 * side, -0.11, 0, 3.18, 0.21, 0.24, zinc)
      }
      for (const z of [0, 0.16]) {
        b.quad(
          rt(t, 2.51 * side, 4.13 + z),
          rt(t + 4, 2.51 * side, 4.13 + z),
          rt(t + 4, 6.03 * side, 4.42 + z),
          rt(t, 6.03 * side, 4.42 + z),
          z ? 0x718185 : 0x47575a,
        )
      }
      b.beam(rt(t, 6.05 * side, 4.51), rt(t + 4, 6.05 * side, 4.51), 0.096, zinc)
    } else {
      // Platform edge lamps and independent benches follow each local tangent, even through bends.
      if (t === s - 8 || t === s + 4) {
        a.box(4.59 * side, 1.08, 0, 0.5, 0.11, 2.6, wood)
        a.box(4.82 * side, 1.37, 0, 0.08, 0.49, 2.6, wood)
        for (const z of [-0.87, 0.87]) a.box(4.61 * side, 0.8, z, 0.42, 0.42, 0.11, iron)
      }
      if (t < s + 8) {
        b.beam(rt(t, 5.81 * side, 1.75), rt(t + 4, 5.81 * side, 1.75), 0.045, zinc)
        a.box(5.81 * side, 1.16, 0, 0.068, 1.18, 0.068, iron)
      }
      if (t === s) {
        // Hanging two-sided sign, one face for each approach to the platform.
        a.box(4.1 * side, 3.66, 0, 1.65, 0.72, 0.12, iron)
        a.label(4.1 * side, 3.66, -0.079, 1.5, 0.53, Print.North, 16)
        for (const x of [-0.62, 0.62]) a.box(4.1 * side + x, 4.04, 0, 0.042, 0.33, 0.042, iron)
      }
    }
  }
}
const platforms = [[64, 1], [352, -1], [544, 1]] as const
// Keep the ground-level stairs in the permanent street batch on every
// preset. A streamed upper platform must never leave an invisible obstacle.
export function stationStairs(b: Batch, chunk: number) {
  for (const [s, side] of platforms) if (s >= chunk && s < chunk + 128) stationStair(b,s,side)
}
function stationStair(b: Batch, s: number, side: number) {
  // Check the complete footprint against all road edges before reserving a sidewalk stair.
  const x = side * (track.halfWidth + 3.45),
    begin = s - 10
  const half = 0.94,
    gaps = [-half, half]
  const height = (d: number) => ground(track.at(begin + d, x).x, track.at(begin + d, x).z)
  const lo = height(0) + 0.18,
    hi = deck + 0.57
  if (
    hi < lo + 3 ||
    Array.from({ length: 28 }, (_, i) => i).some((d) =>
      gaps.some((f) => clearance(track.at(begin + d, x + f)) < 0.65),
    )
  )
    return
  const steps = Math.ceil((hi - lo) / 0.192),
    run = Math.min(22, steps * 0.31)
  const stair = (t: number, l: number, y: number) =>
    pt(track.at(begin + t * run, x + l), lo + (hi - lo) * t + y)
  for (let j = 0; j < steps; j++) {
    const t = (j + 1) / steps
    const q = track.at(begin + (run * (j + 0.5)) / steps, x)
    const top = lo + (hi - lo) * t, base = ground(q.x, q.z)
    const thick = top - base < 2.25 ? top - base : 0.15
    b.box(pt(q, top - thick/2), 2 * half, thick, run / steps + 0.026, 0x747c7d, 0, q.yaw, thick > 0.15)
  }
  for (const f of gaps) {
    for (let j = 0; j < steps; j += 4) {
      const t = j / steps,
        u = Math.min(j + 4, steps) / steps
      b.beam(stair(t, f, -0.11), stair(u, f, -0.11), 0.1, iron)
      b.beam(stair(t, f, 1.03), stair(u, f, 1.03), 0.043, zinc)
      b.beam(stair(t, f, 0), stair(t, f, 1.03), 0.042, zinc)
    }
  }
  // Landing extends from sidewalk to rear of platform well above the existing traffic envelope.
  const end = begin + run,
    outer = x + side * half,
    inner = side * 5.72
  trackStrip(b, end, end + 2.1, outer, inner, 0.57, 0x8b8e87)
  b.beam(rt(end, outer, 0.38), rt(end, inner, 0.38), 0.16, iron)
  b.beam(rt(end + 2.1, outer, 0.38), rt(end + 2.1, inner, 0.38), 0.16, iron)
}
export function trainTrimBody() {
  const b = new Batch(),
    a = new Front(b, { x: 0, z: 0, yaw: 0 }, 0)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const z = j * 1.72 - 6.02
      // Moulded split pane, gasket and midnight-blue transom sit proud of original lit glass.
      a.box(side * 1.83, 2.55, z, 0.035, 0.065, 1.43, 0x545b5a)
      a.box(side * 1.835, 2.24, z - 0.16, 0.035, 1.1, 0.053, 0x465250)
    }
    for (const z of [-4.32, 4.32]) {
      a.box(side * 1.857, 1.76, z, 0.065, 2.7, 1.4, zinc)
      for (const j of [-1, 1]) {
        const d = z + j * 0.342
        a.box(side * 1.897, 2.33, d, 0.026, 0.88, 0.53, 0x3b464a)
        a.box(side * 1.919, 2.34, d, 0.022, 0.68, 0.38, 0xba9e77, 2)
      }
      a.box(side * 1.918, 1.76, z, 0.029, 2.63, 0.045, iron)
      a.box(side * 1.856, 0.38, z, 0.22, 0.12, 1.42, iron)
    }
    for (const z of [-5.1, 5.1]) {
      a.box(side * 1.31, 0.4, z, 0.52, 0.55, 2.89, iron)
      for (const dz of [-0.84, 0.84]) a.box(side * 1.52, 0.37, z + dz, 0.23, 0.56, 0.56, 0x45535a)
    }
    a.box(side * 1.45, 3.46, 0, 0.18, 0.14, 13.61, zinc)
  }
  for (const z of [-4.05, 3.04]) {
    a.box(0, 3.9, z, 1.45, 0.3, 2.42, zinc)
    for (let i = 0; i < 6; i++) a.box(0, 4.075, z - 0.81 + i * 0.32, 1.13, 0.04, 0.12, iron)
  }
  carriage(a)
  return b
}
export function registerCityDetail(l: District) {
  const sections = new Map<string, CityPlot[]>()
  for (let n = 20; n < track.length - 24; n += 64) {
    const end = Math.min(n + 64, track.length - 24),
      p = track.at((n + end) * 0.5)
    for (const tier of [1, 3] as const)
      l.detail({
        id: 'north-track-' + n + '-' + tier,
        x: p.x,
        z: p.z,
        radius: 40,
        minTier: tier,
        reach: tier === 1 ? 260 : 105,
        build(b) {
          railway(b, n, end, tier === 3)
          viaductWorks(b, n, end, tier === 3)
        },
      })
  }
  for (const [s, dir] of platforms) {
    const p = track.at(s)
    for (const tier of [1, 2] as const)
      l.detail({
        id: 'north-platform-' + s + '-' + tier,
        x: p.x,
        z: p.z,
        radius: 28,
        minTier: tier,
        reach: tier === 1 ? 310 : 168,
        build(b) {
          station(b, s, dir, tier === 2)
          stationWorks(b, s, dir, tier === 2)
        },
      })
  }
  return (p: CityPlot) => {
    const { road, station } = p
    if (road < 0 || road >= 14) return
    if (p.kind === 'worksite' && l.far && l.light) meridian({ far: l.far, light: l.light }, p)
    // Share a batch per 96 m run, including the links between the old city and
    // the outer districts. The lot callback excludes all yards, woods and piers.
    for (const tier of [1, 2, 3] as const) {
      const id = 'liora-' + road + '-' + Math.floor(station / 96) + '-' + tier
      const list = sections.get(id)
      if (list) {
        list.push(p)
        continue
      }
      const plots = [p]
      sections.set(id, plots)
      const roadPoint = roads[road].at(Math.min(roads[road].length, (Math.floor(station / 96) + 0.5) * 96))
      l.detail({
        id,
        x: roadPoint.x,
        z: roadPoint.z,
        radius: 74,
        minTier: tier,
        reach: tier === 1 ? 285 : tier === 2 ? 165 : 85,
        build(b) {
          for (const lot of plots) {
            const start = b.pos.length
            const front = new Front(b, lot.p)
            if (lot.kind === 'worksite') siteDetail(front, tier)
            else {
              facade(front, lot, tier)
              cityLife(front, lot, tier)
              urbanServiceDetail(front, lot, tier)
              if (
                tier === 1 &&
                [0, 1, 2].includes(lot.road) &&
                ['frontage', 'studio', 'loft'].includes(lot.kind)
              ) {
                const w = Math.min(7, lot.width * 0.36)
                const x = lot.side * lot.width * 0.24
                const z = -3.32
                if (
                  [-w / 2, 0, w / 2].every((dx) => {
                    const p = offset(lot.p, x + dx, z)
                    return clearance(p) > 1.3 && !sidewalkReserved(p, 0.4) && alleyClearance(p) > 1.5
                  })
                )
                  sidewalkRailing(front, x, z, w)
              }
            }
            lot.parcel?.conform(b, start)
            // Rebuild only the original shell in this optional recipe. Its
            // positions already include parcel conform(), so the matching
            // physical joinery must not be conformed a second time.
            if (tier < 3 && lot.kind !== 'worksite') {
              const shell = new Batch()
              buildLot(shell, lot.road, lot.station, lot.side)
              addFacadeProfiles(b, shell, lot.p, 24, tier === 1 ? 1 : 2)
            }
          }
        },
      })
    }
  }
}
