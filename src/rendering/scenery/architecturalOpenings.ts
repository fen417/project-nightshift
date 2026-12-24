import type { Front } from '../frontage'
import { articulatedWall } from './facadeVolumes'

// Visible architecture, not a decal laid over a cube. The lintel and the
// recessed returns use separate faces and preserve a clear central eye-line.
// Every shop has a real back and a metal/wood frame, while slots vary by use.
export function deepShop(a: Front, w: number, variant: number, light: number) {
  const half = w * 0.5,
    rim = Math.min(0.28, w * 0.055),
    front = 0.035,
    inner = 0.41,
    back = 2.28,
    y0 = 0.51,
    y1 = 3.66
  const family = variant % 4
  const wood = [0x805e46, 0x6c534b, 0x566254, 0x78664b][family]
  const steel = [0x4a514f, 0x62615a, 0x3a494b, 0x52564c][family]
  const tile = [0x8c8171, 0x8d7669, 0x767e74, 0x8a7c62][family]
  const warm = [0xffd5a0, 0xffc58a, 0xf8d9ae, 0xefcb90][family]
  // The foundation wall behind these rooms is physically set back 2.45 m.
  a.panel(0, 2.16, back, w, 4.32, wood)
  a.b.quad(
    a.at(-half, y0, front),
    a.at(half, y0, front),
    a.at(half, y0, back),
    a.at(-half, y0, back),
    tile,
    10,
    w,
    back,
  )
  a.b.quad(a.at(-half, y1, front), a.at(half, y1, front), a.at(half, y1, back), a.at(-half, y1, back), wood)
  for (const side of [-1, 1]) {
    const x = side * half,
      u = side * (half - rim)
    a.b.quad(
      a.at(x, y0, front),
      a.at(x, y1, front),
      a.at(u, y1, inner),
      a.at(u, y0, inner),
      tile,
      23,
      0.46,
      y1 - y0,
    )
    a.b.quad(a.at(u, y0, inner), a.at(u, y1, inner), a.at(u, y1, back), a.at(u, y0, back), wood)
    // Thin reveal at the window edge, with real metal lip rather than thick posts.
    a.panel(u, (y0 + y1) / 2, inner - 0.018, 0.074, y1 - y0, steel, 88)
  }
  a.panel(0, 0.27, front - 0.012, w, 0.49, wood, 23)
  a.panel(0, y0 - 0.014, front - 0.04, w + 0.08, 0.11, tile)
  // Chamfered header, darker transom and narrow header light.
  a.b.quad(
    a.at(-half, y1 + 0.15, front),
    a.at(half, y1 + 0.15, front),
    a.at(half - rim, y1, inner),
    a.at(-half + rim, y1, inner),
    tile,
  )
  a.panel(0, y1 - 0.18, inner + 0.02, w - rim * 2, 0.33, 0x647473, 22)
  a.panel(0, y1 - 0.36, inner - 0.01, w - rim * 2, 0.075, steel, 88)
  a.box(0, y1 - 0.03, 1.12, w * 0.8, 0.035, 0.17, warm, 2)
  const n = Math.max(2, Math.min(4, Math.round(w / 2.5)))
  for (let j = 1; j < n; j++) {
    const u = -half + rim + ((w - rim * 2) * j) / n
    a.panel(u, (y0 + y1 - 0.36) / 2, inner - 0.024, 0.068, y1 - y0 - 0.36, steel, 88)
    a.b.quad(
      a.at(u + 0.034, y0, inner - 0.024),
      a.at(u + 0.034, y0, inner + 0.096),
      a.at(u + 0.034, y1 - 0.36, inner + 0.096),
      a.at(u + 0.034, y1 - 0.36, inner - 0.024),
      steel,
      88,
    )
  }
  // The illuminated back is actual room furniture/paneling. Never repeat
  // an oversized atlas poster as a replacement for the display interior.
  for (let j = 0; j < n; j++) {
    const x = w * ((j + 0.5) / n - 0.5),
      ww = w / n - 0.18
    const occupied = (variant + j) % 4 !== 0
    a.panel(
      x,
      2.1,
      back - 0.024,
      ww,
      2.51,
      // Near street batches do not add the distant +32 bit. Raw tag 20
      // is an Orbit cabin vertex-motion marker, never static glazing here.
      // A muted emissive palette keeps the same warm rear-wall wash.
      occupied ? [0x70573d, 0x654937, 0x616149, 0x766b53][family] : 0x454a42,
      occupied ? 2 : 0,
    )
    a.panel(x, 2.95, back - 0.03, ww * 0.89, 0.045, warm, 2)
    for (const [y, h, c] of [
      [0.94, 0.16, wood],
      [1.44, 0.061, steel],
    ] as const) {
      a.panel(x, y, back - 0.42, ww * 0.94, h, c)
      a.b.quad(
        a.at(x - ww * 0.47, y + h / 2, back - 0.42),
        a.at(x + ww * 0.47, y + h / 2, back - 0.42),
        a.at(x + ww * 0.47, y + h / 2, back - 0.04),
        a.at(x - ww * 0.47, y + h / 2, back - 0.04),
        c,
      )
    }
    if (occupied) {
      // A counter front or display at a distinct depth, with empty areas.
      for (let i = 0; i < 3; i++) {
        const px = x + (i - 1) * ww * 0.24
        a.panel(px, 1.12, back - 0.27, ww * 0.14, 0.31, [0xb59c78, 0xa97650, 0x728074][(variant + i + j) % 3])
      }
    }
  }
  // Offset entrance hardware; enough room behind the window for parallax.
  const door = w * 0.33
  a.panel(door, 1.67, 1.05, 0.57, 2.29, 0x4f5a53, 22)
  a.box(door + 0.19, 1.35, 1.0, 0.045, 0.52, 0.065, 0xaca087, 88)
  a.panel(door, 2.92, 0.99, 0.52, 0.08, light, 2)
}

/** The shallow foundation is open at the street-facing shop band. Most of
 * the rear mass stays one box; the two end piers and upper slab provide the
 * same silhouette/terrain footing without an opaque face behind the glass. */
export function shopPodium(
  a: Front,
  w: number,
  d: number,
  bottom: number,
  top: number,
  color: number,
  tag: number,
) {
  const sill = 4.78,
    back = 2.46,
    end = d + 0.31
  a.box(0, (top + sill) / 2, (end + 0.31) / 2, w, top - sill, d, color, tag)
  // Side elevations are actual walls with a shallow recessed return shop at
  // the street-end. The old stock box left an enormous blank side wall at
  // every corner. No surface crosses the previous footprint.
  const l = -w / 2,
    r = w / 2,
    nearEnd = Math.min(end - 1, back + 7.4)
  const pt = (x: number, y: number, z: number) => a.at(x, y, z)
  for (const zz of [back, end])
    a.b.quad(
      pt(l, bottom, zz),
      pt(r, bottom, zz),
      pt(r, sill, zz),
      pt(l, sill, zz),
      color,
      tag,
      w,
      sill - bottom,
    )
  a.b.quad(pt(l, sill, back), pt(r, sill, back), pt(r, sill, end), pt(l, sill, end), color)
  a.b.quad(pt(l, bottom, back), pt(r, bottom, back), pt(r, bottom, end), pt(l, bottom, end), color)
  for (const sign of [-1, 1]) {
    const x = (sign * w) / 2
    // Outward orientation is consistent with the parent mass's polygon.
    const A: [number, number] = [x, sign > 0 ? back : nearEnd],
      B: [number, number] = [x, sign > 0 ? nearEnd : back]
    const C: [number, number] = [x, sign > 0 ? nearEnd : end],
      D: [number, number] = [x, sign > 0 ? end : nearEnd]
    articulatedWall(a, A, B, bottom, 0.23, color, 23, 0, 0)
    articulatedWall(a, A, B, 0.23, sill, color, tag, sign > 0 ? 0 : 2, 1)
    articulatedWall(a, C, D, bottom, sill, color, 23, 0, 0)
  }
  for (const s of [-1, 1])
    a.box(
      s * (w / 2 - 0.24),
      (sill + bottom) / 2,
      (back + 0.31) / 2,
      0.48,
      sill - bottom,
      back - 0.31,
      color,
      tag,
    )
}
