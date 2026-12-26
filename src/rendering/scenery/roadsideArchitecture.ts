import { printFace } from './streetPrints'
import { bayNumber } from './depotFacades'
import { roofPlant } from './cityElevations'
import { offset, random } from '../../../shared/roads'
import { Front } from '../frontage'
import { Print } from '../prints'
import { sign } from '../cityAtlas'
import { circle, duct, lathe } from './kit'

const metal = 0x34434a,
  dark = 0x252b2e,
  stone = 0x928577,
  concrete = 0x7f8580
const masonry = [0x805143, 0x92735d, 0x625a53, 0x9a8870, 0x777b76]
const signIds = [
  Print.Bakery,
  Print.Copper,
  Print.Studio,
  Print.Botanic,
  Print.Grand,
  Print.Bazaar,
  32,
]
const shopPal = [0x6d3f31, 0x36574e, 0x344b61, 0x654d4a, 0x493c33]
const warm = [0xeebd8a, 0xe0d0b3, 0xafd7df, 0xf0ac77, 0xf1cda1]
const scale = (c: number, f: number) =>
  [16, 8, 0].reduce((a, b) => a | (Math.min(255, Math.round(((c >> b) & 255) * f)) << b), 0)

// A wall with an actual opening: no opaque polygon behind the display. Frames,
// jambs and sill are close to realistic sizes (centimetres, not metres).
function display(
  a: Front,
  cx: number,
  z: number,
  w: number,
  h: number,
  col: number,
  seed: number,
  closed = false,
) {
  const rim = 0.15,
    lo = 0.28,
    hi = h - 0.27,
    glass = z + 0.25
  a.box(cx, lo * 0.5, z + 0.08, w, lo, 0.46, 0x655d53, 23)
  a.box(cx, (hi + h) * 0.5, z + 0.08, w, h - hi, 0.46, col, 23)
  for (const s of [-1, 1]) {
    a.box(cx + s * (w / 2 - rim * 0.5), h * 0.5, z + 0.08, rim, h, 0.45, col, 23)
    a.box(cx + s * (w / 2 - rim - 0.04), (lo + hi) * 0.5, glass - 0.04, 0.075, hi - lo, 0.08, metal)
  }
  if (closed) {
    a.panel(cx, (lo + hi) * 0.5, glass, w - 2 * rim, hi - lo, 0x5d6669, 12)
    a.box(cx, hi - 0.17, glass - 0.08, w - 2 * rim, 0.16, 0.15, metal)
    a.panel(cx, (lo + hi) * 0.5, glass - 0.002, 0.12, hi - lo, 0x353c40)
  } else {
    // Parallax storefront atlas, full height, furniture visible behind mullions.
    a.label(cx, (lo + hi) * 0.5, glass, w - 2 * rim, hi - lo, 36 + (seed % 16), 8)
    const n = Math.max(2, Math.round(w / 1.35))
    for (let j = 1; j < n; j++)
      a.box(cx + w * (j / n - 0.5), (lo + hi) * 0.5, glass - 0.035, 0.065, hi - lo, 0.08, metal)
    a.box(cx, hi - 0.43, glass - 0.04, w - 2 * rim, 0.075, 0.09, metal)
    a.box(cx, lo + 0.055, glass - 0.04, w - 2 * rim, 0.075, 0.12, metal)
    a.box(cx + w * 0.23, 1.25, glass - 0.09, 0.045, 0.42, 0.07, 0xb6a18b)
    a.panel(cx - w * 0.27, 1.54, glass - 0.018, 0.25, 0.22, warm[seed % 5], 2)
  }
  a.box(cx, lo, z - 0.05, w + 0.06, 0.08, 0.65, stone)
}
function windowOpening(
  a: Front,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  seed: number,
  arch: boolean,
  trim: number,
) {
  const bottom = y - h / 2,
    top = y + h / 2,
    inside = z + 0.17
  a.b.quad(
    a.at(x - w * 0.5, bottom, inside),
    a.at(x + w * 0.5, bottom, inside),
    a.at(x + w * 0.5, top, inside),
    a.at(x - w * 0.5, top, inside),
    seed % 4 === 0 ? 0xc79964 : seed % 5 === 0 ? 0x9aaca8 : 0x405462,
    22.25,
  )

  a.box(x, bottom - 0.06, z - 0.065, w + 0.18, 0.13, 0.32, trim, 15)
  for (const s of [-1, 1]) a.panel(x + s * (w * 0.5 + 0.025), y, z - 0.02, 0.095, h + 0.12, trim)
  a.panel(x, y, z + 0.11, 0.062, h, metal)
  a.panel(x, y + h * 0.14, z + 0.11, w, 0.05, metal)
  if (arch) {
    // Segmented brick voussoirs (an arched head, rather than a flat billboard).
    const r = w * 0.5
    for (let j = 0; j < 7; j++) {
      const t = (j * Math.PI) / 7,
        u = ((j + 1) * Math.PI) / 7,
        pt = (th: number, rr: number) =>
          a.at(x + Math.cos(th) * rr, top + Math.sin(th) * rr * 0.53, z - 0.055)
      a.b.quad(pt(t, r), pt(u, r), pt(u, r + 0.13), pt(t, r + 0.13), j === 3 ? scale(trim, 1.12) : trim, 23)
      a.b.quad(
        a.at(x + Math.cos(t) * r, top, z + 0.023),
        a.at(x + Math.cos(u) * r, top, z + 0.023),
        pt(u, r),
        pt(t, r),
        0x38494e,
        22,
      )
    }
  } else a.box(x, top + 0.075, z - 0.045, w + 0.19, 0.1, 0.21, trim)
}
function sillRail(a: Front, x: number, y: number, z: number, w: number) {
  a.box(x, y, z, w, 0.15, 0.92, 0x8a8071, 15)
  a.box(x, y + 0.84, z - 0.42, w, 0.065, 0.075, metal)
  a.box(x, y + 0.19, z - 0.42, w, 0.05, 0.055, metal)
  for (let k = 0; k < 6; k++) a.panel(x + w * (k / 5 - 0.5), y + 0.515, z - 0.42, 0.038, 0.65, metal)
  for (const s of [-1, 1]) {
    a.b.beam(
      a.at(x + s * w * 0.5, y + 0.84, z - 0.42),
      a.at(x + s * w * 0.5, y + 0.84, z + 0.48),
      0.028,
      metal,
    )
    a.b.beam(
      a.at(x + s * w * 0.48, y - 0.06, z + 0.32),
      a.at(x + s * w * 0.48, y - 0.47, z + 0.44),
      0.055,
      stone,
    )
  }
}
function vent(a: Front, x: number, y: number, z: number, w: number) {
  a.box(x, y, z, w, 0.41, 0.31, 0x737c79, 12)
  for (let i = 0; i < 4; i++) a.panel(x, y - 0.13 + i * 0.086, z - 0.16, w * 0.83, 0.026, dark)
}
function rainPipe(a: Front, x: number, z: number, h: number, seed: number) {
  duct(a.b, a.at(x, 0.22, z), a.at(x, h, z), 0.049, seed % 2 ? 0x54666a : 0x695b4d, 6)
  for (const y of [1.2, h * 0.48, h - 0.32]) a.box(x, y, z, 0.16, 0.08, 0.18, metal)
}
function ledge(a: Front, w: number, d: number, z: number, y: number, t: number, col: number) {
  a.box(0, y, z + d * 0.5, w + 0.16, t, d + 0.1, col, 15)
  a.box(0, y + t * 0.54, z + d * 0.5, w + 0.32, 0.07, d + 0.22, scale(col, 0.71))
}

/** Four architecture families, with genuinely separated ground-floor shops,
 * occupied flats, lofts, terraces and corner glazing, at audited dimensions. */
export function finishedTownhouse(a: Front, w: number, d: number, seed: number, lumen: boolean) {
  const style = seed % 4,
    W = w - 1.9,
    D = d - 3.1,
    z = 1.35
  const floors = 2 + (seed % 3) + (lumen ? 1 : 0),
    fy = 2.8 + (seed % 3) * 0.16,
    podium = 3.68,
    H = podium + floors * fy
  const col = masonry[(seed >>> 3) % 5],
    trim = style === 2 ? 0xb4a48b : scale(col, 1.23),
    accent = shopPal[(seed >>> 9) % 5],
    ink = warm[seed % 5]
  const wall = style === 1 || style === 3 ? 15 : 23
  const bays = W > 13 ? 4 : 3,
    bw = W / bays
  // Raised entrance apron with paving and a row of real recessed stores.
  a.box(0, 0.12, z + D / 2, W, 0.24, D, 0x655f55, 15)
  const bodyZ = z + 1.02
  a.box(0, podium * 0.5, bodyZ + D * 0.39, W, podium, D * 0.78, col, wall)
  for (let j = 0; j < bays; j++) {
    const x = (j - (bays - 1) / 2) * bw
    display(a, x, z + 0.12, bw - 0.18, 3.1, accent, seed + j * 43, (seed + j * 7) % 6 === 0)
    a.box(x - bw * 0.5 + 0.1, 1.68, z + 0.02, 0.18, 3.36, 0.43, trim, 15)
    if ((j + seed) % 3 === 0) {
      a.box(x, 3.21, z - 0.12, bw * 0.89, 0.18, 0.81, accent)
      a.box(x, 3.15, z - 0.46, bw * 0.83, 0.058, 0.07, ink, 2)
    }
  }
  a.box(W * 0.5 - 0.11, 1.68, z + 0.02, 0.22, 3.36, 0.43, trim, 15)
  a.box(0, 3.35, z + 0.03, W, 0.84, 0.37, accent)
  a.label(0, 3.36, z - 0.18, Math.min(W * 0.48, 4.3), 0.76, signIds[seed % signIds.length])
  // Upper mass is physically split into bay fronts and side elevations. Three
  // families use brick/stone, one alternating shallow projecting glass bays.
  const wz = z + 0.17,
    upperD = D - 0.39,
    rear = wz + upperD
  a.box(0, (H + podium) / 2, rear - 0.21, W, H - podium, 0.42, col, wall)
  for (const s of [-1, 1]) {
    const side = new Front(
      a.b,
      { ...offset(a.p, s * (W / 2 - 0.04), wz + upperD * 0.5), yaw: a.p.yaw + (s * Math.PI) / 2 },
      a.y,
    )
    const sideN = Math.max(2, Math.round(upperD / 3.2)),
      sw = upperD / sideN
    // Continue the shop podium around the corner: service entrance, glass
    // return, lettering, stone sill, and one downlight instead of bare brick.
    const g = new Front(
      a.b,
      { ...offset(a.p, s * W * 0.5, z + D * 0.5), yaw: a.p.yaw + (s * Math.PI) / 2 },
      a.y,
    )
    const g0 = -s * D * 0.25
    g.box(g0, 1.63, 0.055, Math.min(2.05, D * 0.29), 2.91, 0.13, metal)
    g.label(g0, 1.63, 0.127, Math.min(1.88, D * 0.27), 2.72, 36 + ((seed + (s === 1 ? 3 : 7)) % 16), 8)
    g.panel(g0, 1.63, 0.136, 0.055, 2.72, metal)
    g.box(g0, 3.16, 0.08, Math.min(2.3, D * 0.33), 0.21, 0.29, accent)
    g.box(g0, 3.09, 0.22, Math.min(1.9, D * 0.28), 0.045, 0.05, ink, 2)
    g.box(-g0, 1.4, 0.055, 0.9, 2.42, 0.13, 0x454c4a, 12)
    g.box(-g0 + 0.27, 1.29, 0.15, 0.06, 0.31, 0.07, 0xb5a58d)
    g.panel(-g0, 2.8, 0.14, 0.72, 0.22, 0xbfa58a)
    g.box(0, 0.24, 0.03, D * 0.92, 0.43, 0.1, 0x655e55, 23)
    a.box(s * (W * 0.5 - 0.16), (H + podium) / 2, wz + upperD * 0.5, 0.32, H - podium, upperD, col, wall)
    for (let f = 0; f < floors; f++)
      for (let j = 0; j < sideN; j++) {
        const x = (j - (sideN - 1) / 2) * sw,
          y = podium + (f + 0.48) * fy,
          winW = sw * (style === 1 ? 0.72 : 0.51)
        // Side panels extend outside the supporting wall by only 10cm.
        side.panel(x, y, 0.052, winW, fy * 0.62, 0x354650, 22)
        side.box(x, y - fy * 0.34, 0.08, winW + 0.17, 0.12, 0.2, trim)
        side.panel(x, y, 0.065, 0.06, fy * 0.62, metal)
      }
  }
  for (let f = 0; f < floors; f++) {
    // Top floor retreats towards the rear, with projecting terraces beneath.
    const set = f === floors - 1 && style !== 2 ? 0.54 : 0,
      y0 = podium + f * fy,
      y = y0 + fy * 0.48
    for (let j = 0; j < bays; j++) {
      const x = (j - (bays - 1) / 2) * bw,
        zz = wz + set + (style === 1 && j % 2 ? 0.46 : 0)
      const ww = bw * (style === 1 ? 0.77 : style === 3 ? 0.67 : 0.53),
        wh = fy * (style === 2 ? 0.49 : 0.65)
      const btm = y - wh / 2,
        top = y + wh / 2,
        pier = (bw - ww) * 0.5
      const front = zz - 0.05,
        inlay = zz + 0.13
      for (const s of [-1, 1]) {
        a.panel(x + s * (ww * 0.5 + pier * 0.5), y0 + fy * 0.5, front, pier, fy, col, wall)
        const edge = x + s * ww * 0.5
        a.b.quad(
          a.at(edge, btm, front),
          a.at(edge, btm, inlay),
          a.at(edge, top, inlay),
          a.at(edge, top, front),
          scale(trim, 0.73),
          15,
          0.18,
          wh,
        )
        // Side returns close the projecting bay at the unit boundary.
        const ex = x + s * bw * 0.5
        a.b.quad(
          a.at(ex, y0, front),
          a.at(ex, y0, wz + 0.6),
          a.at(ex, y0 + fy, wz + 0.6),
          a.at(ex, y0 + fy, front),
          col,
          wall,
          0.65,
          fy,
        )
      }
      a.panel(x, (y0 + btm) * 0.5, front, ww, btm - y0, col, wall)
      a.panel(x, (top + y0 + fy) * 0.5, front, ww, y0 + fy - top, col, wall)
      a.b.quad(
        a.at(x - ww * 0.5, btm, front),
        a.at(x + ww * 0.5, btm, front),
        a.at(x + ww * 0.5, btm, inlay),
        a.at(x - ww * 0.5, btm, inlay),
        trim,
        15,
        ww,
        0.18,
      )
      a.b.quad(
        a.at(x - ww * 0.5, top, inlay),
        a.at(x + ww * 0.5, top, inlay),
        a.at(x + ww * 0.5, top, front),
        a.at(x - ww * 0.5, top, front),
        scale(trim, 0.64),
        15,
        ww,
        0.18,
      )
      windowOpening(a, x, y, zz - 0.06, ww, wh, seed + j + f * bayHash, style === 2, trim)
      if (set > 0 || (style === 0 && (f + j + seed) % 3 === 0)) {
        sillRail(a, x, y0 + 0.18, zz - 0.55, ww + 0.19)
      }
      if (style === 3 && j === 0 && f % 2 === 0) vent(a, x + bw * 0.32, y0 + 0.78, zz + 0.02, 0.58)
    }
    // Distinct horizontal masonry bands with shallow shadow/reveal.
    ledge(a, W, upperD, wz, y0 + 0.02, 0.13, style === 1 ? metal : trim)
  }
  ledge(a, W, upperD, wz, H, 0.35, trim)
  // Roofline: sloping mansard, parapet with mechanical enclosure, or open terrace.
  if (style === 0 || style === 2) {
    const yr = H + 0.27,
      rise = style === 2 ? 2.05 : 1.45,
      rx = W * 0.5 - 0.18,
      rz = upperD * 0.5 - 0.15,
      cz = wz + upperD * 0.5
    const ring = (i: number, t: number) =>
      a.at(
        (i === 0 || i === 3 ? -1 : 1) * rx * (1 - t * 0.36),
        yr + rise * t,
        cz + (i < 2 ? -1 : 1) * rz * (1 - t * 0.44),
      )
    for (let i = 0; i < 4; i++)
      a.b.quad(ring(i, 0), ring((i + 1) % 4, 0), ring((i + 1) % 4, 1), ring(i, 1), 0x45545d, 12)
    a.b.quad(ring(0, 1), ring(1, 1), ring(2, 1), ring(3, 1), 0x34434a, 12)
    if (W > 13)
      for (const s of [-1, 1]) {
        a.box(s * W * 0.22, H + 0.91, wz + 1.25, 1.35, 1.1, 0.75, trim, 23)
        a.panel(s * W * 0.22, H + 0.94, wz + 0.86, 0.84, 0.65, 0x40505e, 22)
        a.box(s * W * 0.22, H + 1.49, wz + 1.25, 1.49, 0.13, 0.87, dark)
      }
  } else {
    a.box(0, H + 0.47, wz + upperD * 0.5, W * 0.61, 0.92, upperD * 0.6, scale(col, 0.7), 23)
    a.box(0, H + 0.97, wz + upperD * 0.5, W * 0.63, 0.13, upperD * 0.62, metal)
    roofPlant(a,0,H+1.026,wz+upperD*.5,Math.min(W,upperD)*.236,seed)
    for (const s of [-1, 1])
      a.box(s * (W * 0.5 - 0.19), H + 0.36, wz + upperD * 0.5, 0.28, 0.65, upperD, col, wall)
  }
  rainPipe(a, -W * 0.5 + 0.26, z - 0.05, H, seed)
  for (const s of [-1, 1]) {
    // Copper downlights and restrained planters. Use atlas canopy as low hedge.
    a.box(s * W * 0.43, 2.67, z - 0.13, 0.2, 0.48, 0.18, metal)
    a.box(s * W * 0.43, 2.53, z - 0.25, 0.14, 0.2, 0.06, ink, 2)
    a.box(s * W * 0.4, 0.3, 0.64, 0.98, 0.56, 0.77, scale(col, 0.64), 23)
    a.box(s * W * 0.4, 0.6, 0.64, 0.88, 0.08, 0.67, 0x39483a, 14)
    for (let j = 0; j < 2; j++)
      sign(
        a.b,
        { ...offset(a.p, s * W * 0.4, 0.64), yaw: a.p.yaw + (j * Math.PI) / 2 },
        a.y + 0.88,
        0.67,
        54,
        0.72,
        9,
      )
  }
  return ink
}
const bayHash = 13

// Avoid the zero normal of a four-vertex roof face with its first and
// fourth corners coincident. Keep the exact shape and physical UV scale.
function gable(
  a: Front,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  H: number,
  z: number,
  col: number,
  wall: number,
) {
  const A = a.at(x0, H, z),
    B = a.at(x1, H, z),
    C = a.at(x1, y1, z),
    D = a.at(x0, y0, z)
  const dh = Math.max(y0 - H, y1 - H)
  if (dh < 0.0001) return
  if (Math.abs(y0 - H) < 0.0001) {
    a.b.quad(A, B, C, C, col, wall, x1 - x0, dh)
    a.b.idx.splice(-3)
  } else if (Math.abs(y1 - H) < 0.0001) {
    a.b.quad(A, B, D, D, col, wall, x1 - x0, dh)
    a.b.idx.splice(-3)
  } else a.b.quad(A, B, C, D, col, wall, x1 - x0, dh)
}
// Recessed café/shop front, projecting canopy and distinct pavement furniture.
export function finishedArcade(a: Front, w: number, d: number, seed: number, coast: boolean) {
  const W = w - 2.1,
    D = d - 2.8,
    z = 1.65,
    co = shopPal[seed % 5],
    col = masonry[(seed >>> 3) % 5],
    ink = warm[seed % 5]
  const H = coast ? 4.1 : 5.2 + (seed % 3) * 0.65,
    style = seed % 3,
    bays = W > 12 ? 4 : 3,
    bw = W / bays
  const wall = coast ? 15 : 23
  a.box(0, H * 0.5, z + D * 0.64, W, H, D * 0.63, col, wall)
  for (const s of [-1, 1]) {
    a.box(s * (W * 0.5 - 0.13), H * 0.5, z + D * 0.5, 0.26, H, D, col, wall)
    const side = new Front(
      a.b,
      { ...offset(a.p, s * W * 0.5, z + D * 0.5), yaw: a.p.yaw + (s * Math.PI) / 2 },
      a.y,
    )
    const n = Math.max(2, Math.floor(D / 3)),
      bw = D / n
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) * 0.5) * bw
      side.box(x, H * 0.43, 0.04, bw * 0.74, H * 0.58, 0.14, metal)
      side.label(x, H * 0.43, 0.121, bw * 0.69, H * 0.54, 36 + ((seed + i + 3) % 16), 8)
      side.panel(x, H * 0.43, 0.133, 0.07, H * 0.54, metal)
      side.box(x, H * 0.13, 0.1, bw * 0.77, 0.11, 0.24, stone)
      side.box(x + bw * 0.47, H * 0.43, 0.07, 0.18, H * 0.8, 0.23, col, wall)
    }
    side.box(0, H * 0.76, 0.1, D, 0.12, 0.3, co)
    side.box(0, H * 0.77, 0.26, D * 0.82, 0.044, 0.07, ink, 2)
  }
  for (let i = 0; i < bays; i++) {
    const x = (i - (bays - 1) / 2) * bw
    display(a, x, z + 0.45, bw - 0.22, H * 0.68, co, seed + i * 3, (seed + i) % 9 === 0)
    const px = x - bw * 0.47
    a.box(px, H * 0.39, z + 0.21, 0.22, H * 0.78, 0.48, col, wall)
    a.box(px, 0.32, z + 0.15, 0.32, 0.64, 0.58, stone, 15)
    const top = H * 0.76
    const k = style === 1 ? 5 : 3
    for (let j = 0; j < k; j++) {
      const x0 = x - bw * 0.46 + (j * bw * 0.92) / k,
        x1 = x - bw * 0.46 + ((j + 1) * bw * 0.92) / k
      const cc = style === 0 ? (j % 2 ? 0x9b7451 : co) : style === 1 ? (j % 2 ? 0x9c8270 : 0x74453c) : co
      a.b.quad(
        a.at(x0, top, z + 0.49),
        a.at(x1, top, z + 0.49),
        a.at(x1, top - 0.38, 0.48),
        a.at(x0, top - 0.38, 0.48),
        cc,
        15,
        (bw * 0.92) / k,
        z,
      )
      a.panel((x0 + x1) * 0.5, top - 0.49, 0.47, (bw * 0.92) / k, 0.21, cc)
    }
    a.box(x, top - 0.12, z + 0.32, bw * 0.72, 0.055, 0.16, ink, 2)
    if (i % 2 === 0) a.b.beam(a.at(px, top - 0.72, z + 0.4), a.at(px, top - 0.38, 0.5), 0.031, metal)
  }
  const band = H * 0.9
  a.box(0, band, z + 0.2, W, .88, 0.35, scale(co, 1.3))
  a.label(
    0,
    band,
    z - 0.01,
    Math.min(5, W * 0.64),
    0.8,
    coast ? (seed % 2 ? Print.Pier : Print.Ferry) : signIds[seed % signIds.length],
  )
  a.box(0, H, z + D * 0.5, W + 0.3, 0.22, D + 0.25, stone, 15)
  // Curved canopy / hipped copper roof / triangular gable silhouette.
  const roof = style === 1 ? 0x485f58 : 0x3b505c,
    R = style === 2 ? 1.9 : 1.17,
    n = style === 0 ? 8 : 2
  for (let j = 0; j < n; j++) {
    const x0 = -W * 0.5 + (W * j) / n,
      x1 = -W * 0.5 + (W * (j + 1)) / n,
      y0 = H + 0.12 + R * Math.sin((Math.PI * j) / n),
      y1 = H + 0.12 + R * Math.sin((Math.PI * (j + 1)) / n)
    a.b.quad(a.at(x0, y0, z), a.at(x0, y0, z + D), a.at(x1, y1, z + D), a.at(x1, y1, z), roof, 12, D, W / n)
    gable(a, x0, x1, y0, y1, H, z, col, wall)
    a.b.beam(a.at(x0, y0, z), a.at(x0, y0, z + D), 0.044, metal)
  }
  for (const s of [-1, 1]) rainPipe(a, s * (W * 0.5 - 0.08), z - 0.03, H - 0.12, seed)
  return ink
}

/** Industrial kit: actual loading dock opening, lintel, roller shutter,
 * steel column flanges, diagonal braces, ventilation, pallet and cargo. */
function cargo(a: Front, x: number, z: number, w: number, d: number, h: number, c: number, seed: number) {
  a.box(x, h * 0.5, z, w, h, d, c, 11)
  a.box(x, h + 0.04, z, w + 0.08, 0.08, d + 0.08, scale(c, 0.75))
  for (const s of [-1, 1]) {
    a.box(x + s * (w * 0.5 - 0.04), h * 0.5, z - d * 0.5 - 0.025, 0.08, h, 0.1, metal)
    a.box(x + s * w * 0.24, h * 0.5, z - d * 0.5 - 0.04, 0.065, h * 0.88, 0.065, scale(c, 1.3))
  }
  a.panel(x, h * 0.72, z - d * 0.5 - 0.09, w * 0.3, 0.16, seed % 2 ? 0xd5b89b : 0xaec7c4)
  a.box(x, h * 0.27, z - d * 0.5 - 0.055, w * 0.83, 0.045, 0.045, metal)
}
function pallet(a: Front, x: number, z: number, seed: number) {
  for (const dz of [-0.32, 0, 0.32]) a.box(x, 0.11, z + dz, 1.24, 0.12, 0.13, 0x78654b, 12)
  for(let j=-2;j<=2;j++)a.box(x+j*.258,.202,z,.214,.071,.826,0xa98056)
  const h = 0.58 + (seed % 3) * 0.18
  for (const s of [-1, 1]) {
    a.box(x + s * 0.28, 0.24 + h * 0.5, z, 0.49, h, 0.72, seed % 2 ? 0x8c7656 : 0x76685a, 12)
    const p=(u:number,v:number)=>a.at(x+s*.28+u,.24+h*.6+v,z-.373)
    printFace(a.b,[p(-.107,-.104),p(.107,-.104),p(.107,.104),p(-.107,.104)],1,false)
    a.box(x+s*.46,.24+h*.5,z,.042,h+.018,.751,0x374740,88)
    a.box(x+s*.28,h+.25,z,.492,.014,.093,0xc5ac80)

  }
}
function shutter(a: Front, x: number, z: number, w: number, h: number, seed: number) {
  a.box(x, h * 0.5, z, w, h, 0.24, seed % 2 ? 0x56656d : 0x747970, 12)
  for (const s of [-1, 1]) {
    a.box(x + s * (w * 0.5 - 0.07), h * 0.5, z - 0.14, 0.13, h, 0.15, metal)
    a.box(x + s * w * 0.32, 0.81, z - 0.15, 0.1, 0.24, 0.13, 0xb8a979)
  }
  a.box(x, h - 0.03, z - 0.17, w, 0.14, 0.29, metal)
  a.panel(x, h * 0.48, z - 0.13, w * 0.89, 0.075, 0x879296)
}
function dock(
  a: Front,
  x: number,
  z: number,
  w: number,
  H: number,
  seed: number,
  open: boolean,
  ink: number,
) {
  const h = H * 0.72
  a.box(x, 0.18, z - 0.15, w + 0.04, 0.36, 0.91, 0x76726a, 15)
  if (open) {
    // Dark interior set well behind the open door. Structural side returns
    // and cantilever canopy make the garage read correctly from an oblique angle.
    a.label(x, h * 0.5, z + 2.1, w, h, seed%2 ? 38:46,8)
    a.b.quad(
      a.at(x - w * 0.5, 0.3, z),
      a.at(x - w * 0.5, 0.3, z + 2.1),
      a.at(x - w * 0.5, h, z + 2.1),
      a.at(x - w * 0.5, h, z),
      0x444b47,
      23,
    )
    a.b.quad(
      a.at(x + w * 0.5, 0.3, z + 2.1),
      a.at(x + w * 0.5, 0.3, z),
      a.at(x + w * 0.5, h, z),
      a.at(x + w * 0.5, h, z + 2.1),
      0x444b47,
      23,
    )
    a.box(x, h * 0.89, z + 0.04, w, h * 0.25, 0.2, 0x707b7a, 12)
    a.box(x, h * 0.84, z + 0.79, w * 0.77, 0.07, 0.12, ink, 2)
    a.box(x - w * 0.26, 0.76, z + 1.47, w * 0.41, 1.42, 0.58, 0x6e5e43, 12)
    a.panel(x - w * 0.24, 0.89, z + 1.15, w * 0.29, 0.13, 0xb59b69)
    a.box(x + w * 0.22, 0.55, z + 0.85, 0.74, 1.1, 0.74, 0x825d4e, 11)
  } else shutter(a, x, z + 0.27, w, h, seed)
  // Measured steel dock shelter, recessed bumpers and contrasting loading stripe.
  a.box(x, h + 0.15, z - 0.12, w + 0.26, 0.24, 0.66, 0x39464d)
  a.box(x, h + 0.02, z - 0.38, w * 0.77, 0.07, 0.09, ink, 2)
  for (const s of [-1, 1]) {
    a.box(x + s * (w * 0.5 + 0.07), h * 0.5, z - 0.05, 0.17, h, 0.35, 0x8a8b7d, 15)
    a.box(x + s * w * 0.4, 0.57, z - 0.56, 0.135, 1.04, 0.14, 0x9e7536)
    a.box(x + s * w * 0.4, 0.84, z - 0.56, 0.145, 0.11, 0.15, 0x34383b)
  }
}
export function finishedFreight(
  a: Front,
  w: number,
  d: number,
  seed: number,
  hangar: boolean,
  lumen: boolean,
) {
  const W = w - 1.9,
    D = d - 3.4,
    z = 1.7,
    H = hangar ? 7.05 : 5.3 + (seed % 3) * 0.52,
    style = seed % 4,
    ink = hangar ? 0xb6ddf1 : 0xf1ba80
  const brick = !hangar && (style === 0 || style === 3 || lumen),
    wall = brick ? 23 : 11,
    col = brick ? masonry[(seed >>> 4) % 5] : [0x64777e, 0x5c696a, 0x7a7e78, 0x69737b][style]
  const roofCol = style === 3 ? 0x596345 : 0x465c68,
    bays = hangar ? 2 : W > 13 ? 3 : 2,
    bw = W / bays
  // A genuine open bay in the front, metal/brick return sides, ribbed roof.
  a.box(0, H * 0.5, z + D - 0.16, W, H, 0.32, col, wall)
  for (const s of [-1, 1]) {
    a.box(s * (W * 0.5 - 0.17), H * 0.5, z + D * 0.5, 0.34, H, D, col, wall)
    const f = new Front(
      a.b,
      { ...offset(a.p, (s * W) / 2, z + D * 0.5), yaw: a.p.yaw + (s * Math.PI) / 2 },
      a.y,
    )
    const n = Math.max(2, Math.floor(D / 3))
    for (let j = 0; j < n; j++) {
      const x = ((j - (n - 1) / 2) * D) / n
      f.box(x, H * 0.5, 0.025, 0.15, H, 0.18, 0x828e8c)
      f.box(x, H * 0.72, 0.06, (D / n) * 0.68, 1.13, 0.13, metal)
      f.panel(x, H * 0.72, 0.137, (D / n) * 0.62, 1.03, 0x3e585f, 22)
      f.panel(x, H * 0.72, 0.143, 0.055, 1.03, 0x939d98)
      if (brick) f.box(x, H * 0.17, 0.025, (D / n) * 0.72, 0.1, 0.16, stone)
    }
    // Long structural gutter/cable trunk, grounded side foundation and pipe.
    f.box(0, H - 0.12, 0.05, D + 0.08, 0.16, 0.22, 0x3b4950)
    f.box(0, 0.21, 0.04, D, 0.42, 0.16, concrete, 15)
    rainPipe(f, D * 0.4, 0.11, H, seed)
  }
  for (let j = 0; j < bays; j++) {
    const x = (j - (bays - 1) / 2) * bw
    dock(a, x, z, bw - 0.41, H, seed + j, !hangar && (seed + j) % 3 === 0, ink)
    bayNumber(a,x-bw*.264,H*.61,z-.32,(seed%89)+j,.42,ink)
    a.box(
      x - bw * 0.5 + 0.1,
      H * 0.5,
      z + 0.04,
      0.21,
      H,
      0.58,
      brick ? scale(col, 1.16) : 0x89928d,
      brick ? 23 : 15,
    )
    a.box(x, H * 0.85, z + 0.07, bw - 0.47, H * 0.3, 0.3, col, wall)
    if (!hangar) {
      a.panel(x, H * 0.88, z - 0.095, bw * 0.64, 0.68, 0x425d66, 22)
      a.panel(x, H * 0.88, z - 0.108, 0.055, 0.68, metal)
      a.box(x, H * 0.81, z - 0.13, bw * 0.67, 0.065, 0.18, stone)
    }
    if (!hangar && w >= 17) {
      for (const s of [-1, 1])
        a.b.quad(
          a.at(x + s * bw * 0.39, 0.026, 0.25),
          a.at(x + s * bw * 0.39 + 0.075, 0.026, 0.25),
          a.at(x + s * bw * 0.39 + 0.075, 0.026, z - 0.73),
          a.at(x + s * bw * 0.39, 0.026, z - 0.73),
          0xbaa46b,
        )
    }
  }
  a.box(W * 0.5 - 0.1, H * 0.5, z + 0.04, 0.21, H, 0.58, 0x89928d, 15)
  const n = hangar ? 10 : style === 1 ? 2 : style === 2 ? 4 : 2,
    R = hangar ? 3.1 : style === 1 ? 0.85 : 2.05
  const yAt = (i: number) =>
    H +
    (hangar ? Math.sin((Math.PI * i) / n) : style === 2 ? (i % 2 ? 1 : 0) : 1 - Math.abs((i / n) * 2 - 1)) * R
  const xx = (i: number) => -W * 0.5 + (W * i) / n
  for (let i = 0; i < n; i++) {
    a.b.quad(
      a.at(xx(i), yAt(i), z - 0.09),
      a.at(xx(i), yAt(i), z + D + 0.07),
      a.at(xx(i + 1), yAt(i + 1), z + D + 0.07),
      a.at(xx(i + 1), yAt(i + 1), z - 0.09),
      roofCol,
      12,
      D,
      W / n,
    )
    for (const zz of [z - 0.09, z + D + 0.07])
      gable(a, xx(i), xx(i + 1), yAt(i), yAt(i + 1), H, zz, col, wall)
    a.b.beam(
      a.at(xx(i), yAt(i) + 0.055, z - 0.09),
      a.at(xx(i), yAt(i) + 0.055, z + D + 0.07),
      0.045,
      0x89918e,
    )
  }
  // Struts on gable and recognisable loading canopy, not a row of decorative stripes.
  for (const s of [-1, 1]) {
    a.b.beam(a.at(s * W * 0.48, H, z - 0.16), a.at(s * W * 0.22, H + R * 0.45, z - 0.16), 0.06, metal)
    a.b.beam(a.at(s * W * 0.22, H + R * 0.45, z - 0.16), a.at(0, H + 0.09, z - 0.16), 0.045, metal)
  }
  a.box(0, H - 0.22, z - 0.21, Math.min(W * 0.69, 7.4), 1.24, 0.25, metal)
  a.label(
    0,
    H - 0.22,
    z - 0.36,
    Math.min(W * 0.62, 6.9),
    1.13,
    hangar ? Print.Airport : seed % 2 ? Print.Foundry : Print.Mill,
  )
  if (!hangar) {
    const px = W * 0.32
    lathe(a, px, z + D * 0.74, H + 0.25, H + 2.41, 0.23, 0.23, 0x7e8b8e, 11, 10)
    lathe(a, px, z + D * 0.74, H + 2.39, H + 2.58, 0.34, 0.34, 0x5b6263, 0, 10)
    vent(a, -px, H + 0.35, z + D * 0.78, 1.28)
    if (w >= 17) pallet(a, -W * 0.39, 0.67, seed)
  } else a.box(0, H + R + 0.14, z + 0.24, 0.21, 0.25, 0.21, 0xe34c37, 2)
  return ink
}

export function yardFinish(a: Front, w: number, d: number, seed: number, airport: boolean) {
  const ink = airport ? 0xb6d1dd : 0xe6ad72,
    W = w - 1.2
  const materials = [0x62747a, 0x8d6c4e, 0x796653, 0x536468],
    co = materials[seed % 4]
  // Layered wire fence with galvanised posts and diagonal tension members.
  for (const s of [-1, 1]) {
    const x = s * W * 0.5
    for (let i = 0; i <= 4; i++) {
      const p = 0.65 + ((d - 1.3) * i) / 4
      a.box(x, 0.99, p, 0.105, 1.98, 0.13, metal)
      a.box(x, 0.1, p, 0.22, 0.2, 0.22, concrete, 15)
      if (i < 4) {
        const next = 0.65 + ((d - 1.3) * (i + 1)) / 4
        for (let j = 1; j <= 4; j++) {
          const y = j * 0.35
          a.b.beam(a.at(x, y, p), a.at(x, y, next), 0.012, 0x838f8b)
        }
        a.b.beam(a.at(x, 0.25, p), a.at(x, 1.65, next), 0.023, 0x697371)
      }
    }
    a.b.beam(a.at(x, 1.95, 0.65), a.at(x, 1.95, d - 0.65), 0.032, 0x8b9993)
  }
  const x = -W * 0.22
  cargo(a, x, d * 0.69, W * 0.43, d * 0.45, 2.58, co, seed)
  const r = 1.0,
    zz = d * 0.66,
    cx = W * 0.25
  // Cylindrical equipment with real conical top and access pipe.
  if (seed % 3 === 0) {
    lathe(a, cx, zz, 0.16, 2.85, r, r, 0x6d7f80, 11, 12)
    lathe(a, cx, zz, 2.85, 3.37, r, 0.23, 0x929d96, 0, 12)
    lathe(a, cx, zz, 0.19, 0.34, r + 0.07, r + 0.07, metal, 0, 12)
    duct(a.b, a.at(cx, 1.8, zz - 1), a.at(cx, 1.8, zz - 1.54), 0.085, 0xa48959, 8)
    duct(a.b, a.at(cx, 1.8, zz - 1.54), a.at(cx, 0.28, zz - 1.54), 0.085, 0xa48959, 8)
  } else {
    for (let j = 0; j < 3; j++)
      cargo(
        a,
        cx,
        d * 0.41 + j * d * 0.17,
        Math.min(2.45, W * 0.27),
        1.23,
        0.96,
        materials[(seed + j) % 4],
        seed + j,
      )
  }
  // Front office/security canopy and loading apron; no new collision geometry.
  a.box(x, 2.54, d * 0.465, W * 0.45, 0.17, 0.61, metal)
  a.label(x, 2.42, d * 0.465 - 0.34, Math.min(W * 0.3, 2.8), 0.33, airport ? Print.Vector : Print.Customs)
  a.panel(x, 1.65, d * 0.465 - 0.08, W * 0.17, 0.64, 0x415b64, 22)
  a.box(x, 1.59, d * 0.465 - 0.11, 0.056, 0.66, 0.07, metal)
  if (w >= 17) pallet(a, W * 0.19, d * 0.22, seed)
  for (const s of [-1, 1]) {
    const p = s * W * 0.43
    a.box(p, 0.49, 0.65, 0.14, 0.98, 0.14, 0xb39856)
    a.box(p, 0.67, 0.65, 0.15, 0.11, 0.15, metal)
  }
  return ink
}

export function parkFinish(a: Front, w: number, d: number, seed: number, coast: boolean) {
  const r = random(seed),
    pave = coast ? 0x9c947d : 0x84918a,
    green = 0x465941
  // A curved pedestrian path across planted beds and an articulated low stone
  // border, rather than an empty monochrome square.
  const path = (t: number) => Math.sin(t * Math.PI) * w * 0.12
  for (let i = 0; i < 8; i++) {
    const t0 = i / 8,
      t1 = (i + 1) / 8,
      z0 = 0.62 + t0 * (d - 1.24),
      z1 = 0.62 + t1 * (d - 1.24),
      x0 = path(t0),
      x1 = path(t1),
      half = 1.07
    a.b.quad(
      a.at(x0 - half, 0.045, z0),
      a.at(x0 + half, 0.045, z0),
      a.at(x1 + half, 0.045, z1),
      a.at(x1 - half, 0.045, z1),
      pave,
      10,
      2.14,
      z1 - z0,
    )
    for (const s of [-1, 1])
      a.b.beam(a.at(x0 + s * half, 0.1, z0), a.at(x1 + s * half, 0.1, z1), 0.075, 0x969386)
  }
  // Dense irregular planting, small stone seat walls and green hedges; cards
  // use independent yaw/size to avoid a row of identical flat cutouts.
  for (const s of [-1, 1]) {
    const xx = s * w * 0.34
    a.box(xx, 0.19, d * 0.53, w * 0.26, 0.38, d * 0.78, 0x746e5e, 23)
    a.box(xx, 0.41, d * 0.53, w * 0.24, 0.07, d * 0.75, green, 14)
    for (let j = 0; j < 5; j++) {
      const z = d * 0.16 + j * d * 0.155,
        x = xx + (r() - 0.5) * w * 0.08,
        h = 0.78 + r() * 0.48,
        p = offset(a.p, x, z)
      for (let i = 0; i < 2; i++)
        sign(
          a.b,
          { ...p, yaw: a.p.yaw + i * Math.PI * 0.5 + r() * 0.35 },
          a.y + 0.39 + h * 0.47,
          h * 1.12,
          54 + (j % 2),
          h,
          9,
        )
    }
    // Low fence on the outer edge, spaced piers and warm low-level fixtures.
    const x = s * (w * 0.5 - 0.49)
    for (let j = 0; j < 4; j++) {
      const z = 0.6 + (j * (d - 1.2)) / 3
      a.box(x, 0.36, z, 0.26, 0.72, 0.26, 0x706f64, 23)
      a.box(x, 0.75, z, 0.27, 0.09, 0.27, stone)
      if (j < 3) a.b.beam(a.at(x, 0.53, z), a.at(x, 0.53, z + (d - 1.2) / 3), 0.041, metal)
    }
    a.box(s * w * 0.39, 0.44, d * 0.18, 0.33, 0.87, 0.33, metal)
    a.box(s * w * 0.39, 0.69, d * 0.18, 0.34, 0.15, 0.34, 0xe2c399, 2)
  }
  // Landmark fountain in wider parks. Bevel tiers and water inset.
  if (w >= 17 && seed % 4 === 0) {
    const z = d * 0.74
    lathe(a, 0, z, 0.0, 0.31, 1.51, 1.44, stone, 23, 16)
    lathe(a, 0, z, 0.31, 0.45, 1.44, 1.35, 0x797b72, 15, 16)
    for (let i = 0; i < 16; i++) {
      const pt = (j: number, r: number) =>
        a.at(Math.cos((j * circle) / 16) * r, 0.37, z + Math.sin((j * circle) / 16) * r)
      a.b.quad(pt(i, 1.33), pt(i + 1, 1.33), a.at(0, 0.37, z), a.at(0, 0.37, z), 0x476e76, 22)
    }
    lathe(a, 0, z, 0.39, 0.95, 0.23, 0.13, 0x888e80, 15, 10)
  }
}
