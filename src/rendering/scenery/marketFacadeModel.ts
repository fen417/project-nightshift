import type { Front } from '../frontage'
import type { Point } from '../geometry'

type Palette = {
  skin: number
  trim: number
  reveal: number
  iron: number
  glass: number
  sill: number
  tag: number
}
const periods: Palette[] = [
  // The old brick merchants' row: dark baked clay, pale sandstone reveals.
  {
    skin: 0x97604b,
    trim: 0xc9a27e,
    reveal: 0x81674f,
    iron: 0x374b47,
    glass: 0x596d65,
    sill: 0xa08c74,
    tag: 23,
  },
  // Lime stucco shophouses: cream architraves and dark green joinery.
  {
    skin: 0x9a8772,
    trim: 0xc8b59b,
    reveal: 0x837963,
    iron: 0x415b51,
    glass: 0x526c70,
    sill: 0xb8a98e,
    tag: 0,
  },
  // Converted market workshops: glazed steel and brown/red brick stretchers.
  {
    skin: 0x855348,
    trim: 0xb08b73,
    reveal: 0x675a50,
    iron: 0x47555c,
    glass: 0x6c7475,
    sill: 0x9a8778,
    tag: 23,
  },
]
type Face = (x: number, y: number, z: number) => Point

/** Horizontal projecting moulding: bevel/rake, fascia and underside are true
 * model surfaces rather than an emissive panel. Extrusions stay within the
 * previously reserved facade width and relief depth. */
function cornice(
  a: Front,
  at: Face,
  l: number,
  r: number,
  y: number,
  z: number,
  depth: number,
  color: number,
) {
  const section = [
    [y - 0.16, z],
    [y - 0.08, z - depth * 0.46],
    [y - 0.025, z - depth],
    [y + 0.09, z - depth],
    [y + 0.138, z - depth * 0.54],
    [y + 0.16, z],
  ]
  for (let i = 1; i < section.length; i++) {
    const [h0, p0] = section[i - 1],
      [h1, p1] = section[i]
    a.b.quad(at(l, h0, p0), at(r, h0, p0), at(r, h1, p1), at(l, h1, p1), color)
  }
}

function facePlane(
  a: Front,
  at: Face,
  l: number,
  r: number,
  lo: number,
  hi: number,
  z: number,
  color: number,
  tag = 0,
) {
  if (r - l < 0.001 || hi - lo < 0.001) return
  a.b.quad(at(l, lo, z), at(r, lo, z), at(r, hi, z), at(l, hi, z), color, tag, r - l, hi - lo, l, lo)
}

/** One genuinely recessed upper opening. The brick/stucco surface stops at
 * the jambs, then the window head is a segmented masonry arch. Its return
 * folds into a reveal 45cm behind the wall; there is no wall in the aperture.
 * Shopfronts below retain their established glass/insets and awnings. */
function opening(
  a: Front,
  at: Face,
  x: number,
  bay: number,
  lo: number,
  hi: number,
  p: Palette,
  family: number,
  seed: number,
  detail: boolean,
) {
  const z = 0.31
  const mid = (lo + hi) / 2
  const floor = hi - lo
  const half = bay * (family === 2 ? 0.365 : family === 1 ? 0.32 : 0.305)
  const base = lo + Math.min(0.48, floor * 0.16)
  const spring = hi - (family === 1 ? 0.46 : 0.78)
  const arch = Math.min(family === 1 ? 0.14 : family === 2 ? 0.32 : 0.49, floor * 0.21)
  const n = family === 1 || !detail ? 4 : 6
  const l = x - half,
    r = x + half
  const lit = Math.abs(seed * 13 + Math.floor(x * 7)) % 7 > 1
  // Side masonry and lower spandrel are actual faces around the opening.
  facePlane(a, at, x - bay / 2, l, lo, hi, z, p.skin, p.tag)
  facePlane(a, at, r, x + bay / 2, lo, hi, z, p.skin, p.tag)
  facePlane(a, at, l, r, lo, base, z, p.skin, p.tag)
  const head = (j: number, depth: number, expand = 0): Point => {
    const t = (j * Math.PI) / n
    return at(x - (half + expand) * Math.cos(t), spring + (arch + expand) * Math.sin(t), depth)
  }
  for (let j = 0; j < n; j++) {
    const front = head(j, z),
      next = head(j + 1, z)
    // The masonry wedge above the curved arch, with individually dimensioned
    // joints, meets the end pier and the underside of the continuous sill band.
    a.b.quad(
      front,
      next,
      [next[0], at(0, hi, z)[1], next[2]],
      [front[0], at(0, hi, z)[1], front[2]],
      p.skin,
      p.tag,
    )
    // Face of cut-stone arch trim and bevelled inner soffit into the window.
    a.b.quad(
      head(j, z - 0.19),
      head(j + 1, z - 0.19),
      head(j + 1, z - 0.19, 0.15),
      head(j, z - 0.19, 0.15),
      j === n / 2 - 1 || j === n / 2 ? p.trim : p.sill,
    )
    a.b.quad(head(j, z - 0.19), head(j + 1, z - 0.19), head(j + 1, z + 0.43), head(j, z + 0.43), p.reveal)
    // Recessed glass fan follows the arch rather than a rectangular texture.
    const q = head(j, z + 0.43),
      u = head(j + 1, z + 0.43)
    a.b.quad(
      q,
      u,
      [u[0], at(0, spring, z + 0.43)[1], u[2]],
      [q[0], at(0, spring, z + 0.43)[1], q[2]],
      lit ? p.glass : 0x37484c,
      22,
    )
    if (detail && j > 0 && j < n && j % 2 === 0)
      a.b.beam(head(j, z + 0.41), at(x, spring, z + 0.41), 0.035, p.iron)
  }
  for (const side of [-1, 1]) {
    const q = x + side * half
    // Bevelled trim and a true perpendicular side jamb.
    facePlane(a, at, side < 0 ? q - 0.155 : q, side < 0 ? q : q + 0.155, base, spring, z - 0.19, p.trim)
    a.b.quad(
      at(q, base, z - 0.19),
      at(q, base, z + 0.43),
      at(q, spring, z + 0.43),
      at(q, spring, z - 0.19),
      p.reveal,
    )
    const back = q - side * 0.065
    facePlane(a, at, back - 0.04, back + 0.04, base, spring, z + 0.405, p.iron, 11)
  }
  facePlane(a, at, l, r, base, spring, z + 0.43, lit ? p.glass : 0x35434a, 22)
  // Window pane frame is physically in front of the glazing. For an old
  // converted warehouse the many thin glazing bars are shadowed steel.
  const bars = family === 2 ? 3 : family === 0 ? 1 : 2
  for (let i = 1; i <= bars; i++) {
    const xx = l + ((r - l) * i) / (bars + 1)
    facePlane(a, at, xx - 0.038, xx + 0.038, base, spring, z + 0.407, p.iron, 11)
  }
  for (const y of [base + 0.07, spring - 0.06, family === 2 ? mid + 0.05 : base + (spring - base) * 0.67])
    facePlane(a, at, l, r, y - 0.035, y + 0.035, z + 0.405, p.iron, 11)
  a.b.quad(
    at(l - 0.13, base - 0.025, z - 0.29),
    at(r + 0.13, base - 0.025, z - 0.29),
    at(r + 0.13, base - 0.025, z + 0.43),
    at(l - 0.13, base - 0.025, z + 0.43),
    p.sill,
  )
  cornice(a, at, l - 0.13, r + 0.13, base - 0.12, z, 0.28, p.sill)
  if (detail && family === 1 && Math.abs(seed) % 2 === 0) {
    // Shallow forged Juliet rail: real bars and a solid moulded balcony lip,
    // not an opaque painted band. Its 0.40m projection stays within old eaves.
    const rail = z - 0.39,
      y = base + 0.92
    a.b.beam(at(l - 0.09, base - 0.05, rail), at(r + 0.09, base - 0.05, rail), 0.055, p.iron)
    a.b.beam(at(l - 0.09, y, rail), at(r + 0.09, y, rail), 0.048, p.iron)
    for (let j = 0; j <= 5; j++) {
      const q = l - 0.09 + ((2 * half + 0.18) * j) / 5
      a.b.beam(at(q, base - 0.04, rail), at(q, y, rail), 0.024, p.iron)
    }
    for (const s of [-1, 1])
      a.b.beam(at(x + s * (half + 0.09), y, rail), at(x + s * (half + 0.09), y, z), 0.035, p.iron)
  }
}

function quoin(a: Front, at: Face, x: number, lo: number, hi: number, p: Palette, width: number) {
  const n = Math.max(1, Math.floor((hi - lo) / 0.6))
  for (let j = 0; j < n; j++) {
    const w = width * (j % 2 === 0 ? 1 : 0.65),
      lower = lo + ((hi - lo) * j) / n + 0.018,
      upper = lo + ((hi - lo) * (j + 1)) / n - 0.018
    const cx = x + (x < 0 ? 0.5 : -0.5) * (width - w)
    facePlane(a, at, cx - w / 2, cx + w / 2, lower + 0.045, upper - 0.045, 0.12, p.trim)
    a.b.quad(
      at(cx - w / 2, lower, 0.31),
      at(cx + w / 2, lower, 0.31),
      at(cx + w / 2, lower + 0.045, 0.12),
      at(cx - w / 2, lower + 0.045, 0.12),
      p.sill,
    )
    for (const s of [-1, 1])
      a.b.quad(
        at(cx + (s * w) / 2, lower, 0.31),
        at(cx + (s * w) / 2, upper, 0.31),
        at(cx + (s * w) / 2, upper - 0.045, 0.12),
        at(cx + (s * w) / 2, lower + 0.045, 0.12),
        p.reveal,
      )
    a.b.quad(
      at(cx - w / 2, upper - 0.045, 0.12),
      at(cx + w / 2, upper - 0.045, 0.12),
      at(cx + w / 2, upper, 0.31),
      at(cx - w / 2, upper, 0.31),
      p.trim,
    )
  }
}

/** Replace the former upper solid box with a real facade volume in precisely
 * the same building parcel. Main elevation and near corner returns have
 * actual recessed windows, floors and trim; distant rear walls are static.
 * The low-cost roof/cap and the independent ground-floor shop remain. */
export function marketFacadeModel(
  a: Front,
  w: number,
  h: number,
  d: number,
  shade: number,
  index: number,
  ri: number,
) {
  const y0 = 4.9,
    family = Math.abs(Math.floor(index / 2) + ri) % 3
  const p = { ...periods[family] }
  // Restrained variation of mortar/plaster shade from one property to the next.
  const channel = (shift: number) =>
    Math.min(255, Math.floor(((p.skin >> shift) & 255) * 0.79 + ((shade >> shift) & 255) * 0.21))
  p.skin = (channel(16) << 16) | (channel(8) << 8) | channel(0)
  const count = Math.max(1, Math.round((h - y0) / 3.3))
  const floor = (h - y0) / count
  const face: Face = (x, y, z) => a.at(x, y, z)
  const margin = 0.52
  const spans = family === 2 ? 4 : family === 1 ? 5 : 5
  const bay = (w - 2 * margin) / spans
  for (let k = 0; k < count; k++) {
    const lo = y0 + floor * k,
      hi = y0 + floor * (k + 1)
    // A modest roof band and projecting stringcourse, not a bright strip.
    const top = hi - 0.21
    for (let j = 0; j < spans; j++)
      opening(
        a,
        face,
        -w / 2 + margin + bay * (j + 0.5),
        bay,
        lo + 0.18,
        top,
        p,
        family,
        index + k * 19 + j,
        true,
      )
    facePlane(a, face, -w / 2, w / 2, lo, lo + 0.18, 0.31, p.skin, p.tag)
    facePlane(a, face, -w / 2, w / 2, top, hi, 0.31, p.skin, p.tag)
    for (const s of [-1, 1])
      facePlane(
        a,
        face,
        s < 0 ? -w / 2 : w / 2 - margin,
        s < 0 ? -w / 2 + margin : w / 2,
        lo,
        hi,
        0.31,
        p.skin,
        p.tag,
      )
    cornice(a, face, -w / 2, w / 2, lo + 0.05, 0.31, 0.33, p.sill)
    if (k === count - 1) cornice(a, face, -w / 2, w / 2, hi - 0.15, 0.31, 0.45, p.trim)
    // Close the window head to the side facade on both visible corners.
    // Face coordinates are expressed across depth from the street edge.
    for (const s of [-1, 1]) {
      const near = family === 2 ? 9.2 : 8.1
      const sideFace: Face = (x, y, z) => a.at(s * (w / 2 + 0.31 - z), y, x + 0.31)
      const n = 2,
        bw = near / n
      for (let j = 0; j < n; j++)
        opening(a, sideFace, (j + 0.5) * bw, bw, lo + 0.18, top, p, family, index + k * 13 + j, false)
      facePlane(a, sideFace, 0, near, lo, lo + 0.18, 0.31, p.skin, p.tag)
      facePlane(a, sideFace, 0, near, top, hi, 0.31, p.skin, p.tag)
      facePlane(a, sideFace, near, d, lo, hi, 0.31, p.skin, p.tag)
      cornice(a, sideFace, 0, d, lo + 0.05, 0.31, 0.27, p.sill)
      if (k === count - 1) cornice(a, sideFace, 0, d, hi - 0.15, 0.31, 0.31, p.trim)
    }
  }
  for (const s of [-1, 1]) quoin(a, face, s * (w / 2 - 0.32), y0 + 0.18, h - 0.31, p, 0.48)
  // Full rear mass is maintained but no opaque wall is inserted immediately
  // behind the actual apertures. A partial internal mass is recessed 1.25m.
  a.box(0, (h + y0) / 2, d / 2 + 1.15, w - 1.7, h - y0, d - 2, p.skin, p.tag)
  // Side/back wall from the previous parcel envelope remains a proper model.
  facePlane(a, face, -w / 2, w / 2, y0, h, d + 0.31, p.skin, p.tag)
  a.b.quad(
    a.at(-w / 2, h, 0.31),
    a.at(w / 2, h, 0.31),
    a.at(w / 2, h, d + 0.31),
    a.at(-w / 2, h, d + 0.31),
    0x514b48,
  )
}

/** Canvas on rolled and curved projecting ribs, replacing the old flat
 * trapezoid. Retains the exact depth and original vendor supports/counters. */
export function marketAwning(a: Front, w: number, index: number) {
  const ink = [0xc2604b, 0x476c65, 0x8b4e5d, 0xc48342][Math.abs(index) % 4],
    cream = 0xd8cbb0
  const lines = [
    [4.13, -1.38],
    [3.94, -1.89],
    [3.63, -2.45],
    [3.26, -2.99],
    [3.04, -3.24],
  ]
  const n = 14
  for (let j = 0; j < n; j++) {
    const l = w * (j / n - 0.5),
      r = w * ((j + 1) / n - 0.5)
    const col = j % 2 ? cream : ink
    for (let k = 0; k < lines.length - 1; k++) {
      const [y, z] = lines[k],
        [v, u] = lines[k + 1]
      a.b.quad(a.at(l, y, z), a.at(r, y, z), a.at(r, v, u), a.at(l, v, u), col)
    }
    // Rounded hanging hem: each stripe has its own slightly scalloped edge,
    // not fourteen rectangular flaps. Curved valance is above existing stall.
    for (let k = 0; k < 4; k++) {
      const f = (i: number) => i / 4,
        x = (i: number) => l + (r - l) * f(i),
        hem = (i: number) => 2.87 - 0.085 * Math.sin(Math.PI * f(i))
      a.b.quad(
        a.at(x(k), 3.04, -3.24),
        a.at(x(k + 1), 3.04, -3.24),
        a.at(x(k + 1), hem(k + 1), -3.24),
        a.at(x(k), hem(k), -3.24),
        col,
      )
    }
    // Narrow dark rolled seam across the front, readable only as construction.
    if (j % 2 === 0) a.b.beam(a.at(l, 3.039, -3.24), a.at(r, 3.039, -3.24), 0.021, 0x806f62)
  }
}
