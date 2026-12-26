import type { Front } from '../frontage'

export type PlanPoint = [number, number]
const palette = (rgb: number, gain: number) => {
  const c = (n: number) => Math.min(255, Math.round(n * gain))
  return (c((rgb >> 16) & 255) << 16) | (c((rgb >> 8) & 255) << 8) | c(rgb & 255)
}
const stone = [0x857a6b, 0xa49b8b, 0x8b8171, 0x929292]
const dark = [0x39454b, 0x415b65, 0x414945, 0x3d4656]

/** Construct real recessed windows in a vertical facade face. The front wall
 * is NOT left behind the glazing. A sill, lintel, jamb returns and the pane
 * occupy separate distances. Above the near floors the same shell continues
 * with metre-scaled window material, keeping skyline and resident cost sane. */
export function articulatedWall(
  a: Front,
  A: PlanPoint,
  B: PlanPoint,
  lo: number,
  hi: number,
  color: number,
  tag: number,
  variant: number,
  floorsMax = 3,
) {
  const dx = B[0] - A[0],
    dz = B[1] - A[1],
    w = Math.hypot(dx, dz)
  if (w <= 0.01 || hi <= lo) return
  const p = (u: number, y: number, depth = 0) =>
    a.at(A[0] + (dx * u) / w - (dz * depth) / w, y, A[1] + (dz * u) / w + (dx * depth) / w)
  const plane = (x: number, r: number, bottom: number, top: number, c: number, k: number, depth = 0) => {
    if (r - x < 0.006 || top - bottom < 0.006) return
    a.b.quad(
      p(x, bottom, depth),
      p(r, bottom, depth),
      p(r, top, depth),
      p(x, top, depth),
      c,
      k,
      r - x,
      top - bottom,
      0,
      bottom,
    )
  }
  const span = hi - lo
  if (w < 1.75 || span < 2.6 || floorsMax === 0) {
    plane(0, w, lo, hi, color, tag)
    return
  }
  const style = variant & 3
  const trim = stone[style],
    glass = dark[style]
  const pitch = style === 1 ? 3.62 : style === 2 ? 3.3 : 3.48
  // Fit whole storeys into a short projecting bay. A 6.95 m bay once got
  // one 3.62 m floor and a solid 3.33 m concrete cap over the next row.
  const courses = Math.max(1, Math.round(span / pitch))
  const floors = Math.min(floorsMax, courses)
  const floor = courses <= floorsMax ? span / courses : pitch
  const bays = Math.max(1, Math.min(7, Math.round(w / (style === 1 ? 3.25 : 2.82))))
  const bw = w / bays
  // Exactly one wall surface per range. Actual 30cm reveals at every occupied
  // opening, with alternating continuous/protruding bay rhythm in plan.
  for (let i = 0; i < floors; i++) {
    const y = lo + i * floor,
      cap = Math.min(hi, y + floor)
    const bottom = y + (style === 2 ? 0.68 : 0.45),
      top = cap - (style === 1 ? 0.34 : 0.47)
    const t = style === 1 ? 0x677278 : trim
    plane(0, w, y, bottom, i % 2 === 0 ? t : palette(t, 0.91), 15)
    plane(0, w, top, cap, color, tag === 13 ? 23 : 15)
    for (let j = 0; j < bays; j++) {
      const x = j * bw,
        end = x + bw
      const gap = Math.min(0.28, bw * 0.16),
        l = x + gap,
        r = end - gap
      const reveal = Math.min(0.13, (r - l) * 0.09),
        depth = style === 1 ? 0.19 : style === 2 ? 0.34 : 0.26

      // Sloped sides catch actual edge light when viewed from a moving car.
      // Back panel is inside the shell and remains a static material.
      a.b.quad(
        p(x, bottom),
        p(x, top),
        p(l + reveal, top - 0.06, depth),
        p(l + reveal, bottom + 0.06, depth),
        trim,
        15,
        0.31,
        top - bottom,
      )
      a.b.quad(
        p(end, bottom),
        p(r - reveal, bottom + 0.06, depth),
        p(r - reveal, top - 0.06, depth),
        p(end, top),
        palette(trim, 0.74),
        15,
        0.31,
        top - bottom,
      )
      a.b.quad(
        p(x, bottom),
        p(l + reveal, bottom + 0.06, depth),
        p(r - reveal, bottom + 0.06, depth),
        p(end, bottom),
        palette(trim, 1.08),
        15,
        r - l,
        0.31,
      )
      a.b.quad(
        p(x, top),
        p(end, top),
        p(r - reveal, top - 0.06, depth),
        p(l + reveal, top - 0.06, depth),
        palette(trim, 0.72),
        15,
        r - l,
        0.31,
      )
      // Each physical opening gets one normalized pane. Metric curtain-wall
      // coordinates used to cut through this glass mid-storey.
      const address = Math.floor(a.p.x * 1.7 + a.p.z * 2.9)
      const lit = Math.abs(address + variant * 7 + i * 17 + j * 3) % 11
      const tone = lit < 4 ? (lit === 0 ? 0x849cab : 0x927f67) : palette(glass, 0.69)
      const x0 = l + reveal,
        x1 = r - reveal,
        y0 = bottom + 0.06,
        y1 = top - 0.06
      a.b.quad(p(x0, y0, depth), p(x1, y0, depth), p(x1, y1, depth), p(x0, y1, depth), tone, 22.25, 1, 1)
    }
  }
  plane(0, w, lo + floors * floor, hi, color, tag)
}

/** Rounded or chamfered building footprint, with real faceted window bays
 * over the street-facing side. Families differ in the placement of recesses,
 * radii and upper volumes, not merely in their wall colour. */
export function facadePlan(
  w: number,
  d: number,
  z: number,
  variant: number,
  depthScale = 1,
): { points: PlanPoint[]; frontEnd: number } {
  const style = variant & 3,
    radius = Math.min(w * 0.17, d * 0.17, style === 1 ? 2.9 : style === 0 ? 1.66 : style === 2 ? 0.82 : 1.32)
  const l = -w / 2,
    r = w / 2,
    t = z,
    b = z + d,
    x0 = l + radius,
    x1 = r - radius
  const n = style === 1 ? 3 : style === 2 ? 4 : 3,
    step = (x1 - x0) / n
  const p: PlanPoint[] = [[x0, t]]
  for (let i = 0; i < n; i++) {
    const left = x0 + i * step,
      right = left + step,
      edge = Math.min(0.22, step * 0.08)
    const inset =
      (style === 0
        ? i === 1
          ? 0.18
          : 1.08
        : style === 1
          ? i === 1
            ? 0.96
            : 0.18
          : style === 2
            ? i % 2
              ? 0.89
              : 0.18
            : i === 0
              ? 1.28
              : i === 1
                ? 0.68
                : 0.14) * depthScale
    p.push(
      [left + edge, t],
      [left + edge + 0.27, t + inset],
      [right - edge - 0.27, t + inset],
      [right - edge, t],
    )
  }
  p.push([x1, t])
  const frontEnd = p.length - 1
  // Three chords are enough for a continuous curved silhouette without
  // the staircase appearance of several stacked rectangular boxes.
  const steps = style === 1 ? 4 : style === 0 ? 3 : 2
  const arc = (cx: number, cz: number, start: number) => {
    for (let i = 1; i <= steps; i++) {
      const th = start + (i * Math.PI) / (2 * steps)
      p.push([cx + radius * Math.cos(th), cz + radius * Math.sin(th)])
    }
  }
  arc(r - radius, t + radius, -Math.PI / 2)
  p.push([r, b - radius])
  arc(r - radius, b - radius, 0)
  p.push([l + radius, b])
  arc(l + radius, b - radius, Math.PI / 2)
  p.push([l, t + radius])
  for (let i = 1; i < steps; i++) {
    const th = Math.PI + (i * Math.PI) / (2 * steps)
    p.push([l + radius + radius * Math.cos(th), t + radius + radius * Math.sin(th)])
  }
  return { points: p, frontEnd }
}

/** Exact triangulation of a simple concave footprint. In particular the roof
 * must not bridge a recessed facade notch, even if the building is convex
 * behind that notch. Keep the emitted vertex storage in four-vertex groups
 * for BlockShells; only the three nondegenerate indices of each ear remain. */
export function roofTriangles(loop: readonly PlanPoint[]): [number, number, number][] {
  const cross = (i: number, j: number, k: number) =>
    (loop[j][0] - loop[i][0]) * (loop[k][1] - loop[i][1]) -
    (loop[j][1] - loop[i][1]) * (loop[k][0] - loop[i][0])
  const ids = loop.map((_, i) => i),
    out: [number, number, number][] = []
  const area = loop.reduce(
    (sum, p, i) => sum + p[0] * loop[(i + 1) % loop.length][1] - p[1] * loop[(i + 1) % loop.length][0],
    0,
  )
  if (area < 0) ids.reverse()
  // Suppress collinear frontage ledges. Their vertices are already present
  // on the walls, and removing them here does not change the roof outline.
  let cut = true
  while (cut && ids.length > 3) {
    cut = false
    for (let m = 0; m < ids.length; m++) {
      const a = ids[(m + ids.length - 1) % ids.length],
        b = ids[m],
        c = ids[(m + 1) % ids.length]
      if (Math.abs(cross(a, b, c)) < 1e-8) {
        ids.splice(m, 1)
        cut = true
        break
      }
    }
  }
  while (ids.length > 3) {
    let ear = -1
    for (let i = 0; i < ids.length; i++) {
      const a = ids[(i + ids.length - 1) % ids.length],
        b = ids[i],
        c = ids[(i + 1) % ids.length]
      if (cross(a, b, c) <= 1e-8) continue
      if (
        ids.some(
          (k) =>
            k !== a &&
            k !== b &&
            k !== c &&
            cross(a, b, k) >= -1e-8 &&
            cross(b, c, k) >= -1e-8 &&
            cross(c, a, k) >= -1e-8,
        )
      )
        continue
      out.push([a, b, c])
      ear = i
      break
    }
    if (ear < 0) throw new Error('invalid facade roof polygon')
    ids.splice(ear, 1)
  }
  if (ids.length === 3 && Math.abs(cross(ids[0], ids[1], ids[2])) > 1e-8) out.push([ids[0], ids[1], ids[2]])
  return out
}

function mass(
  a: Front,
  w: number,
  d: number,
  z: number,
  lo: number,
  hi: number,
  shade: number,
  style: number,
  windowTag: number,
  realFloors: number,
  depthScale = 1,
) {
  if (hi - lo < 0.15) return
  const { points, frontEnd } = facadePlan(w, d, z, style, depthScale)
  for (let i = 0; i < points.length; i++) {
    const A = points[i],
      B = points[(i + 1) % points.length],
      len = Math.hypot(B[0] - A[0], B[1] - A[1])
    if (len < 0.005) continue
    const pier = len < 1.57
    const tag = pier ? 15 : windowTag
    // Front bays are real, upper floors retain their window shader and all
    // plan-level sculpting. Short bevel returns are solid stone.
    const side = realFloors > 0 && len > 7 && Math.abs(B[0] - A[0]) < 0.05
    if (side) {
      const t = Math.min(0.67, 7.1 / len),
        forward = B[1] > A[1]
      const split: PlanPoint = [
        A[0] + (B[0] - A[0]) * (forward ? t : 1 - t),
        A[1] + (B[1] - A[1]) * (forward ? t : 1 - t),
      ]
      articulatedWall(
        a,
        A,
        split,
        lo,
        hi - 0.27,
        shade,
        tag,
        style + i,
        forward ? Math.min(2, realFloors) : 0,
      )
      articulatedWall(
        a,
        split,
        B,
        lo,
        hi - 0.27,
        shade,
        tag,
        style + i,
        forward ? 0 : Math.min(2, realFloors),
      )
    } else
      articulatedWall(
        a,
        A,
        B,
        lo,
        hi - 0.27,
        pier ? stone[style & 3] : shade,
        tag,
        style + i,
        i < frontEnd && !pier ? realFloors : 0,
      )
    a.b.quad(
      a.at(A[0], hi - 0.27, A[1]),
      a.at(B[0], hi - 0.27, B[1]),
      a.at(B[0], hi, B[1]),
      a.at(A[0], hi, A[1]),
      stone[style & 3],
      15,
      len,
      0.27,
    )
  }
  for (const triangle of roofTriangles(points)) {
    const [A, B, C] = triangle.map((i) => a.at(points[i][0], hi, points[i][1]))
    a.b.quad(A, B, C, C, 0x3c474b)
    a.b.idx.splice(-3)
  }
}

/** The major silhouette is now a composed group of faceted volumes, not a
 * rectangular building with props applied on top. All setbacks are inwards
 * relative to the original width/depth; roof machinery retains its datum. */
export function streetMassing(
  a: Front,
  w: number,
  d: number,
  lo: number,
  hi: number,
  shade: number,
  variant: number,
  glazed: boolean,
  home = false,
) {
  const style = variant & 3,
    tag = glazed ? 22 : home ? 13 : 1,
    span = hi - lo,
    z = 0.34
  if (span < 7.2) {
    mass(a, w, d, z, lo, hi, shade, style, tag, 2)
    return
  }
  const first = lo + span * (style === 0 ? 0.56 : style === 1 ? 0.68 : style === 2 ? 0.74 : 0.47)
  mass(a, w, d, z, lo, first, shade, style, tag, 4)
  const inset = Math.min(w * 0.065, style === 0 ? 1.23 : style === 1 ? 0.86 : style === 2 ? 0.63 : 1.43)
  const depth = Math.min(d * 0.07, style === 3 ? 1.5 : 1.04)
  if (span > 21) {
    const second = lo + span * (style === 0 ? 0.82 : style === 1 ? 0.86 : style === 2 ? 0.9 : 0.77)
    mass(a, w - 2 * inset, d - 2 * depth, z + depth, first, second, palette(shade, 0.91), style, tag, 1, 0.8)
    const capInset = Math.min(w * 0.075, inset + 0.26)
    mass(
      a,
      w - 2 * capInset,
      d - 2 * depth - 0.43,
      z + depth + 0.215,
      second,
      hi,
      palette(shade, 0.86),
      style,
      tag,
      0,
      0.72,
    )
  } else mass(a, w - 2 * inset, d - 2 * depth, z + depth, first, hi, palette(shade, 0.92), style, tag, 1, 0.8)
}
