import type { Front } from '../frontage'
import type { LumenParcel } from '../../../shared/lumenParcels'
import { articulatedWall } from './facadeVolumes'

// Additive close-range work: it never replaces, or floats in front of, a
// missing coarse silhouette. Metre-scaled opaque surfaces share streetLight.
const ink = 0x2b3640,
  zinc = 0x7b8791,
  bronze = 0xa6825a
const limestone = [0xb0a391, 0x999f98, 0xb09a86, 0x979496]
const stone = (p: LumenParcel) => limestone[(p.seed >> 3) % 4]
const beam = (
  a: Front,
  x: number,
  y: number,
  z: number,
  u: number,
  v: number,
  d: number,
  r: number,
  col: number,
) => a.b.beam(a.at(x, y, z), a.at(u, v, d), r, col)
const pier = (
  a: Front,
  x: number,
  front: number,
  bottom: number,
  top: number,
  w: number,
  d: number,
  col: number,
  k = 0,
) => a.box(x, (bottom + top) / 2, front + d / 2, w, top - bottom, d, col, k)

// A shallow, glazed bay with physically angled returns and a deep underside.
// The view peels off the reveal when turning a corner instead of a flat label.
function oriel(
  a: Front,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  relief: number,
  trim: number,
) {
  const path = [
    [-w * 0.5, z + 0.08],
    [-w * 0.37, z - relief],
    [w * 0.37, z - relief],
    [w * 0.5, z + 0.08],
  ] as const
  const front = path.map(([u, v]) => [x + u, v] as const)
  for (let j = 0; j < 3; j++) {
    const [x0, z0] = front[j],
      [x1, z1] = front[j + 1]
    const face = (lo: number, hi: number, c: number, k = 0) => {
      a.b.quad(
        a.at(x0, lo, z0),
        a.at(x1, lo, z1),
        a.at(x1, hi, z1),
        a.at(x0, hi, z0),
        c,
        k,
        Math.hypot(x1 - x0, z1 - z0),
        hi - lo,
        0,
        lo,
      )
    }
    face(y, y + 0.17, trim)
    face(y + 0.17, y + h - 0.21, 0x385369, 22)
    face(y + h - 0.21, y + h, trim)
    if (j === 1) beam(a, x, y + 0.17, z - relief - 0.014, x, y + h - 0.19, z - relief - 0.014, 0.045, trim)
  }
  for (const yy of [y, y + h])
    a.b.quad(
      a.at(front[0][0], yy, front[0][1]),
      a.at(front[1][0], yy, front[1][1]),
      a.at(front[2][0], yy, front[2][1]),
      a.at(front[3][0], yy, front[3][1]),
      trim,
    )
}
// Parapet has a real foot, top rail and side returns. It encloses the terrace
// already present on Low; it is not an isolated balcony hanging off the wall.
function balustrade(a: Front, x: number, y: number, z: number, w: number, depth: number) {
  const x0 = x - w / 2,
    x1 = x + w / 2
  for (const xx of [x0, x, x1]) pier(a, xx, z - 0.038, y, y + 0.96, 0.072, 0.076, zinc)
  a.box(x, y + 0.955, z, w + 0.085, 0.076, 0.095, zinc)
  a.box(x, y + 0.47, z, w, 0.49, 0.062, 0x405459, 12)
  for (const xx of [x0, x1]) {
    a.box(xx, y + 0.955, z + depth / 2, 0.079, 0.076, depth, zinc)
    pier(a, xx, z + depth - 0.025, y, y + 0.96, 0.071, 0.061, zinc)
  }
}
// The stone rim and its soffit are different faces; the infill glazing lies
// behind the crown rather than being drawn coplanar with it.
function fanlight(a: Front, x: number, y: number, z: number, r: number, col: number) {
  const n = 9
  const at = (j: number, radius: number, front: number) =>
    a.at(x + Math.cos((j * Math.PI) / n) * radius, y + Math.sin((j * Math.PI) / n) * radius, front)
  for (let j = 0; j < n; j++) {
    a.b.quad(at(j, r, z), at(j + 1, r, z), at(j + 1, r - 0.22, z), at(j, r - 0.22, z), col)
    a.b.quad(
      at(j, r - 0.22, z),
      at(j + 1, r - 0.22, z),
      at(j + 1, r - 0.22, z + 0.25),
      at(j, r - 0.22, z + 0.25),
      ink,
    )
  }
  a.box(x, y - 0.045, z + 0.06, r * 2 + 0.15, 0.16, 0.48, col)
  for (let i = 1; i < 5; i++) {
    const ang = (i * Math.PI) / 5
    beam(
      a,
      x,
      y,
      z + 0.095,
      x + Math.cos(ang) * (r - 0.25),
      y + Math.sin(ang) * (r - 0.25),
      z + 0.095,
      0.034,
      bronze,
    )
  }
}

export function lumenFacadeDetail(a: Front, p: LumenParcel, t: 1 | 2 | 3) {
  const { width: w, depth: d, height: h, style, seed } = p,
    s = seed % 2 === 0 ? -1 : 1,
    col = stone(p),
    z = d * 0.52,
    toned = seed % 2 ? 0x9a785b : 0x637681
  const crown = style === 'lantern' || style === 'blade'
  const lintel = crown ? 12.25 : style === 'court' ? 8.38 : style === 'loft' ? 6.57 : 8.8
  if (t === 1) {
    // Deep entry overhang is the floor slab. Break its junction with the old
    // masonry and articulate an upper-storey rhythm without filling shop bays.
    // The main cornice follows the shaped podium wall; use a shallow stone
    // bevel rather than an outsized shelf obscuring the mezzanine openings.
    a.b.quad(
      a.at(-w * 0.48, 4.74, 0.095),
      a.at(w * 0.48, 4.74, 0.095),
      a.at(w * 0.48, 4.89, 0.24),
      a.at(-w * 0.48, 4.89, 0.24),
      toned,
      15,
      w * 0.96,
      0.21,
    )
    for (const k of [-1, 1]) {
      pier(a, k * (w * 0.5 - 0.65), 0.024, 5.13, lintel - 0.25, 0.44, 0.49, col)
    }
    if (style === 'lantern') {
      for (let i = -2; i <= 2; i++) {
        const x = i * w * 0.136,
          top = h * 0.67 - Math.abs(i) * 0.99,
          face = z - (d * 0.76) / 2 - 0.24
        pier(a, x, face, 12.25, top, i === 0 ? 0.69 : 0.38, 0.4, col)
        if (!i) a.panel(x, (top + 13.2) / 2, face - 0.01, 0.089, top - 13.2, 0xcf9c68, 2)
      }
    } else if (style === 'blade') {
      const x = -s * w * 0.102,
        face = z + d * 0.017 - (d * 0.78) / 2
      for (const k of [-1, 1])
        pier(
          a,
          x + k * w * 0.219,
          face - 0.21,
          12.25,
          h - (0.5 + (k * 0.219 * s) / 0.64) * 7.3 - 0.37,
          0.24,
          0.39,
          zinc,
          11,
        )
      const sx = s * w * 0.322,
        sz = z + d * 0.075 - (d * 0.65) / 2
      for (const k of [-1, 1]) pier(a, sx + k * w * 0.073, sz - 0.1, 13, h * 0.77 - 0.35, 0.26, 0.28, col)
    } else if (style === 'terrace') {
      for (let i = 0; i < 2; i++)
        balustrade(
          a,
          s * w * 0.054 * i,
          [h * 0.57, h * 0.78][i] + 0.31,
          z + d * 0.053 * i - d * [0.89, 0.7][i] * 0.5 + 0.21,
          w * [0.73, 0.61][i],
          0.89,
        )
    } else if (style === 'weave') {
      const x = s * w * 0.145,
        face = z - d * 0.025 - d * 0.76 * 0.5
      for (let i = 0; i < 4; i++) {
        const yy = lintel + ((h - lintel) * (i + 0.45)) / 4
        a.box(x, yy, face + 0.1, w * 0.34, 0.32, 0.88, toned)
      }
    } else if (style === 'court') {
      for (const k of [-1, 1]) {
        const x = k * w * 0.364,
          face = d * (0.48 - 0.77 / 2)
        for (let j = 0; j < 2; j++) oriel(a, x, lintel + 0.87 + j * 3.55, face, w * 0.17, 2.67, 0.58, col)
      }
    } else if (style === 'exchange') {
      const face = z - (d * 0.85) / 2
      for (const u of [-0.35, -0.19, 0.19, 0.35])
        pier(a, w * u, face - 0.245, lintel + 0.12, h - 2.44, 0.43, 0.48, col)
      a.box(0, h - 3.0, face + 0.07, w * 0.87, 0.19, 0.56, col)
    } else {
      const face = z - (d * 0.86) / 2
      for (const u of [-0.41, -0.2, 0, 0.2, 0.41])
        pier(a, u * w, face - 0.265, lintel + 0.03, h - 2.3, 0.59, 0.55, 0x976a53, 23)
      a.box(0, h - 2.2, face + 0.12, w * 0.91, 0.34, 0.59, toned)
    }
    return
  }
  if (t === 2) {
    // Another true layer of faceted bays at High, in front of the actual
    // primary shell and behind existing balcony railings. Keep Low at its
    // single resident recessed floor; this two-storey wall shares the
    // existing streamed batch, with no additional recipe or draw.
    const frame = (
      cx: number,
      width: number,
      face: number,
      low: number,
      high: number,
      shade: number,
      family: number,
    ) => {
      const front = Math.max(0.025, face - 0.47)
      if (high - low < 2.6 || face - front < 0.35) return
      articulatedWall(
        a,
        [cx - width / 2, front],
        [cx + width / 2, front],
        low,
        Math.min(high, low + 6.95),
        shade,
        15,
        family,
        2,
      )
    }
    if (style === 'exchange') {
      // Central fanlight and outer pilasters already occupy the lower bay.
      frame(0, w * 0.62, z - (d * 0.85) / 2, lintel + 2.9, h - 2.7, col, 0)
    } else if (style === 'terrace') {
      frame(s * w * 0.19, w * 0.31, z - (d * 0.89) / 2, lintel + 0.22, h * 0.57 - 0.3, col, 1)
    } else if (style === 'weave') {
      frame(-s * w * 0.145, w * 0.35, z + d * 0.075 - (d * 0.64) / 2, lintel + 0.22, h * 0.86 - 0.3, col, 3)
    } else if (style === 'court') {
      // The two oriels already provide two projecting floors; extend only
      // above their top so the facade is not a pile of overlapping boxes.
      for (const k of [-1, 1])
        frame(k * w * 0.364, w * 0.15, d * 0.48 - (d * 0.77) / 2, lintel + 7, h - 1.9, col, 2)
    } else if (style === 'loft') {
      frame(0, w * 0.36, z - (d * 0.86) / 2, lintel + 0.25, h - 2.6, col, 2)
    } else if (style === 'lantern') {
      frame(0, w * 0.61, z - (d * 0.76) / 2, lintel + 1.3, h * 0.68 - 0.4, col, 1)
    } else if (style === 'blade') {
      frame(-s * w * 0.102, w * 0.43, z + d * 0.017 - (d * 0.78) / 2, lintel + 1.3, h * 0.59 - 0.45, col, 1)
    }
    // The visible mezzanine has paired bay lights at usable architectural
    // heights. Limited to the driver-facing wall; rear windows remain shaded.
    for (const u of [-0.26, 0.26]) {
      const size = Math.min(w * 0.25, 7.4)
      if (style === 'court' || style === 'loft') {
        oriel(a, u * w, 5.49, 0.425, size, Math.min(1.02, lintel - 5.6), 0.352, toned)
      }
    }
    if (style === 'terrace' || style === 'weave') {
      // Driver-side projecting balcony doors and side returns, not a line
      // painted across the tower. Outer projection remains inside the lot.
      const terrace = style === 'terrace',
        x = terrace ? -s * w * 0.22 : s * w * 0.145
      const face = terrace ? z - (d * 0.89) / 2 : z - d * 0.025 - (d * 0.76) / 2
      const depth = Math.min(0.98, face - 0.08)
      const floors = terrace
        ? Math.min(4, Math.floor((h * 0.57 - lintel - 0.42) / 3.45))
        : Math.min(5, Math.floor((h - lintel - 0.6) / 3.45))
      for (let i = 0; i < floors; i++) {
        const y = lintel + 0.42 + i * 3.45
        a.box(x, y, face - depth * 0.43, w * 0.23, 0.2, depth * 1.08, col)
        balustrade(a, x, y + 0.1, face - depth * 0.84, w * 0.217, depth * 0.77)
      }
    } else if (style === 'exchange') {
      const face = z - (d * 0.85) / 2
      fanlight(a, 0, lintel + 0.32, face - 0.32, Math.min(w * 0.119, 2.43), col)
    } else if (style === 'loft') {
      const face = z - (d * 0.86) / 2
      for (const u of [-0.3, 0.3]) oriel(a, w * u, lintel + 0.69, face, w * 0.14, 3.12, 0.53, toned)
    } else if (style === 'blade') {
      const face = z + d * 0.017 - d * 0.78 * 0.5 - 0.27,
        x = -s * w * 0.102
      // Exposed braces only on two bays in the deep mid-height service belt.
      for (let i = 0; i < 2; i++) {
        const xx = x + (i - 0.5) * w * 0.19,
          y = h * 0.59
        beam(a, xx - w * 0.085, y + 0.1, face, xx + w * 0.085, y + 1.08, face, 0.068, zinc)
      }
    } else if (style === 'lantern') {
      const x = s * w * 0.114,
        face = z + d * 0.051 - (d * 0.34) / 2 - 0.03
      for (const u of [-0.062, 0, 0.062])
        pier(a, x + w * u, face, h * 0.935 + 0.18, h - 0.21, 0.08, 0.12, bronze)
    } else if (style === 'court') {
      // Masonry retaining edges of a planted inner terrace can be seen
      // through the U-shaped court from street level.
      a.box(0, lintel + 0.38, d * 0.544, w * 0.33, 0.66, 0.81, 0x786e60, 23)
      a.box(0, lintel + 0.77, d * 0.544, w * 0.3, 0.27, 0.64, 0x43604a, 14)
    }
    return
  }
  // Ultra: fixture boxing, dressed cap profiles and selective hardware.
  // A large black/noisy vent on every property would look less physical than
  // occasional rooftop equipment, so its roof placement follows its own mast.
  for (const k of [-1, 1]) {
    const u = k * (w * 0.5 - 0.64)
    a.box(u, lintel - 0.43, 0.21, 0.69, 0.12, 0.36, toned)
    a.box(u, 5.255, 0.21, 0.64, 0.14, 0.38, col)
    if (crown) {
      a.box(u, 7.3, 0.15, 0.21, 0.76, 0.24, ink)
      a.panel(u, 7.32, 0.026, 0.137, 0.51, 0xdfbc8b, 2)
    }
  }
  let yy: number, xx: number, zz: number
  if (style === 'lantern') {
    yy = h * 0.68 + 0.08
    xx = -s * w * 0.29
    zz = z + d * 0.2
  } else if (style === 'blade') {
    yy = h * 0.81
    xx = s * w * 0.322
    zz = z + d * 0.075
  } else if (style === 'terrace') {
    yy = h + 0.32
    xx = s * w * 0.1
    zz = z + d * 0.106
  } else if (style === 'weave') {
    yy = h * 0.86
    xx = -s * w * 0.23
    zz = z + d * 0.075
  } else if (style === 'court') {
    yy = h + 0.13
    xx = s * w * 0.364
    zz = d * 0.48
  } else if (style === 'exchange') {
    yy = h + 0.72
    xx = w * 0.1
    zz = z
  } else {
    yy = h - 2.26
    xx = s * w * 0.39
    zz = z + d * 0.405
  }
  // Saw roofs have a narrow perimeter: use only a short vent riser on it.
  if (style === 'loft') {
    a.box(xx, yy + 0.52, zz, 0.45, 0.99, 0.3, 0x586368, 11)
    a.box(xx, yy + 1.02, zz, 0.55, 0.1, 0.42, zinc)
  } else {
    const wd = Math.min(1.52, w * 0.07)
    a.box(xx, yy + 0.17, zz, wd + 0.22, 0.32, 1.5, ink)
    a.box(xx, yy + 0.59, zz, wd, 0.53, 1.32, zinc, 11)
    for (let i = 0; i < 3; i++) a.panel(xx, yy + 0.43 + i * 0.135, zz - 0.67, wd * 0.85, 0.045, ink)
    a.box(xx, yy + 0.89, zz, wd + 0.09, 0.09, 1.4, toned)
  }
}
