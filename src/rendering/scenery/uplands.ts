import { radioMarker } from './streetLandmarks'
import { type Pose, ground, angle, areaOf, crossing, offset, random, roads } from '../../../shared/roads'
import { facilityAt, yardAt } from '../../../shared/curbs'
import { Batch, type Point } from '../geometry'
import { Front } from '../frontage'
import { clearance } from '../streetscape'
import { ridgeSilhouettes, terrainBed as bed } from './taigaTerrain'
import { roadsideGroundCover } from './taigaVerge'
import { hillDeck, timberShell, timberJoinery } from './taigaLodge'
import { circle, duct, type Landscape } from './kit'
import { terrainRock } from './terrainFinish'

export { bed as terrainBed }

type SiteKind = 'wood' | 'cut' | 'cabin' | 'lookout' | 'quarry' | 'yard' | 'drain'
interface Site {
  p: Pose
  kind: SiteKind
  seed: number
  ri: number
}
const campus = [
  [155, 1272, 95],
  [-259, 1297, 83],
  [481, 1251, 84],
  [731, 231, 39],
  [670, 355, 31],
]
function site(ri: number, s: number, side: number, kind: SiteKind, seed: number) {
  const r = roads[ri],
    wide = kind === 'drain' ? 5 : kind === 'quarry' ? 23 : kind === 'cut' ? 17 : kind === 'wood' ? 15 : 11
  if (s < 0 || s > r.length || yardAt(ri, s, side, 90) || facilityAt(ri, s, side, 90)) return
  // Keep drainage works on open, downhill verge sections (the old headwall strip occupies uphill bends).
  if (kind === 'drain' && ri !== 19)
    for (const t of [s - 4, s, s + 4]) {
      const edge = r.at(t, side * (r.halfWidth + 1.16)),
        mid = r.at(t)
      if (
        ground(edge.x, edge.z) > ground(mid.x, mid.z) ||
        angle(r.at(t + 15).yaw - r.at(t - 15).yaw) * side > 0.085
      )
        return
    }
  const p = r.at(
    s,
    side *
      (r.halfWidth +
        (kind === 'drain'
          ? 8.0
          : ri === 3
            ? 50
            : kind === 'quarry'
              ? 49
              : kind === 'cut'
                ? 34
                : kind === 'wood'
                  ? 43
                  : 48)),
  )
  if (
    crossing(p, wide + 13) ||
    clearance(p) < wide + (kind === 'drain' ? 0.45 : 3) ||
    campus.some(([x, z, radius]) => Math.hypot(p.x - x, p.z - z) < radius + wide)
  )
    return
  // Local +Z faces out from the road; self-contained lots never extend into a driving lane.
  p.yaw += (side * Math.PI) / 2
  return { ri, p, kind, seed }
}
export function uplandSites(): Site[] {
  const out: Site[] = []
  const add = (ri: number, s: number, side: number, k: SiteKind, seed: number) => {
    const q = site(ri, s, side, k, seed)
    if (q && out.every((v) => Math.hypot(v.p.x - q.p.x, v.p.z - q.p.z) > 38)) out.push(q)
  }
  // Independently placed landmarks; keep the framed plateau and the old ridge's dome vistas open.
  for (const [s, side, k] of [
    [315, -1, 'cabin'],
    [809, -1, 'lookout'],
    [2624, 1, 'lookout'],
    [3863, -1, 'cabin'],
  ] as const)
    add(15, s, side, k, s)
  for (const [road, s, side] of [
    [19, 93, 1],
    [19, 466, 1],
    [15, 445, 1],
    [15, 1186, 1],
    [15, 2875, -1],
    [15, 3391, 1],
  ])
    add(road, s, side, 'drain', s * 19)
  for (let s = 119, i = 0; s < roads[15].length - 90; s += 179 + (i++ % 3) * 21)
    add(
      15,
      s + (i === 1 ? -7 : i === 17 ? 18 : 0),
      i % 2 ? 1 : -1,
      i % 4 === 1 ? 'cut' : 'wood',
      751 + i * 851,
    )
  for (const [s, side, k] of [
    [166, -1, 'wood'],
    [317, 1, 'cut'],
    [398, -1, 'lookout'],
    [504, 1, 'wood'],
  ] as const)
    add(19, s, side, k, s * 7)
  for (const [s, side, k] of [
    [123, -1, 'quarry'],
    [265, -1, 'cut'],
    [364, -1, 'yard'],
    [541, -1, 'quarry'],
    [708, 1, 'quarry'],
    [933, -1, 'cut'],
  ] as const)
    add(21, s, side, k, s * 13)
  for (const s of [225, 387, 856, 991]) if (areaOf(3, s) === 2) add(3, s, -1, 'wood', s * 3)
  return out
}
// Called only during the fixed shoulder bake. The same keep-outs protect all
// detail tiers from trees through the dome walls, rockfall net and roof eaves.
let exclusions: number[][] | undefined
export function pineAllowed(p: Pose) {
  if (!exclusions) {
    exclusions = campus.slice()
    for (const site of uplandSites()) {
      if (site.kind === 'wood' || site.ri === 21) continue
      const r = site.kind === 'drain' ? 4.15 : site.kind === 'cut' ? 20 : site.kind === 'lookout' ? 9 : 13
      exclusions.push([site.p.x, site.p.z, r])
    }
  }
  for (const [x, z, r] of exclusions) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return false
  return true
}
const pine = [0x263b38, 0x364d42, 0x405648, 0x344940],
  birch = [0x465844, 0x53694d, 0x3b5345, 0x627254]
const rock = [0x4f5555, 0x656a63, 0x59605e, 0x414c4a, 0x79776b],
  sand = [0x61574d, 0x7f7161, 0x8c7964, 0x544d46, 0x927e67]
const metal = 0x465359,
  zinc = 0x879494,
  timber = 0x746456
const base = (b: Batch, p: Pose, x = 0, z = 0) => {
  const q = offset(p, x, z)
  return new Front(b, q, bed(q.x, q.z))
}
const tr = (b: Batch, a: Point, c: Point, d: Point, col: number, k = 0) => b.quad(a, c, d, d, col, k)

// Closed, lobed crowns avoid the transparency and aligned cutouts of crossed cards.
// Multi-tier spruces have irregular branch skirts and offset terminal leaders.
function crown(
  a: Front,
  x: number,
  h: number,
  z: number,
  w: number,
  tall: number,
  seed: number,
  spruce: boolean,
) {
  const rng = random(seed),
    n = spruce ? 10 : 8
  const skin = Array.from({ length: n }, () => ({ w: 0.68 + rng() * 0.45, y: rng() * 0.22, t: rng() * 0.17 }))
  const pigment = spruce ? pine : birch,
    y = h - tall * 0.45
  const ring = (j: number, r: number, dh: number) => {
    const l = skin[j % n],
      t = ((j % n) * circle) / n + l.t
    return a.at(
      x + Math.sin(t) * w * l.w * r,
      y + (dh + l.y * 0.55) * tall,
      z + Math.cos(t) * w * l.w * r * 0.87,
    )
  }
  for (let j = 0; j < n; j++) {
    const c = pigment[(seed + j) % 4],
      low = ring(j, spruce ? 0.72 : 0.58, 0),
      lip = ring(j, 1, spruce ? 0.18 : 0.41)
    a.b.quad(
      low,
      ring(j + 1, spruce ? 0.72 : 0.58, 0),
      ring(j + 1, 1, spruce ? 0.18 : 0.41),
      lip,
      c,
      30,
      w,
      tall * 0.3,
    )
    tr(a.b, low, a.at(x, y - 0.1 * tall, z), ring(j + 1, spruce ? 0.72 : 0.58, 0), pigment[0], 30)
    if (spruce) tr(a.b, lip, ring(j + 1, 1, 0.18), a.at(x + 0.08 * w, y + tall, z - 0.09 * w), c, 30)
    else {
      const top = ring(j, 0.6, 0.8)
      a.b.quad(lip, ring(j + 1, 1, 0.41), ring(j + 1, 0.6, 0.8), top, c, 30, w, tall * 0.42)
      tr(a.b, top, ring(j + 1, 0.6, 0.8), a.at(x, y + tall, z), c, 30)
    }
  }
}
function tree(b: Batch, p: Pose, x: number, z: number, h: number, seed: number, leaf: boolean) {
  const a = base(b, p, x, z),
    r = random(seed),
    sx = (r() - 0.5) * h * 0.14,
    sz = (r() - 0.5) * h * 0.1
  duct(
    b,
    a.at(0, -0.24, 0),
    a.at(sx, h * 0.71, sz),
    h * (leaf ? 0.012 : 0.016),
    leaf ? 0x93948a : 0x574d43,
    5,
  )
  if (!leaf) {
    for (let i = 0; i < 4; i++) {
      const t = i / 4
      crown(
        a,
        sx * (0.52 + t * 0.5),
        h * (0.4 + t * 0.55),
        sz * t,
        h * (0.23 - t * 0.137),
        h * (0.39 - t * 0.13),
        seed + i * 47,
        true,
      )
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const t = (i * circle) / 3 + r() * 0.48,
        dx = Math.sin(t) * h * 0.135,
        dz = Math.cos(t) * h * 0.135,
        y = h * (0.63 + r() * 0.13)
      b.beam(a.at(sx * 0.52, h * (0.37 + 0.05 * i), sz * 0.52), a.at(dx, y, dz), h * 0.0065, 0x8a8172)
      crown(a, dx, y, dz, h * 0.18, h * 0.32, seed + i * 29, false)
    }
    crown(a, sx * 0.5, h * 0.87, sz * 0.5, h * 0.145, h * 0.25, seed + 18, false)
  }
}
function grove(b: Batch, s: Site) {
  const r = random(s.seed),
    count = s.ri === 19 ? 3 : 5
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * 4.35 + (r() - 0.5) * 1.2,
      z = (i % 2 ? 2.9 : -2.9) + r() * 2
    tree(b, s.p, x, z, 7.8 + r() * 8.4, s.seed + i * 13, i % 3 === 0)
  }
}
function herbs(b: Batch, s: Site) {
  const r = random(s.seed + 612)
  for (let i = 0; i < 22; i++) {
    const x = (r() - 0.5) * 24,
      z = (r() - 0.5) * 7 - 4.8,
      a = base(b, s.p, x, z)
    for (let j = 0; j < (i % 3 ? 5 : 7); j++) {
      const t = r() * circle,
        l = 0.28 + r() * 0.83,
        h = 0.3 + r() * 0.67
      const at = (d: number, y: number, w: number) =>
        a.at(Math.cos(t) * d - Math.sin(t) * w, y, Math.sin(t) * d + Math.cos(t) * w)
      const low = at(0, -0.025, 0),
        k = at(l * 0.5, h * 0.95, -0.055),
        k2 = at(l * 0.5, h, 0.069),
        tip = at(l, h * 0.57, 0)
      tr(b, low, k, k2, 0x4d5940, 30)
      tr(b, k, tip, k2, 0x69734d, 30)
      if (i % 3 === 0)
        for (let m = 1; m <= 3; m++)
          for (const side of [-1, 1])
            tr(
              b,
              at(l * (0.13 + m * 0.15), h * (0.51 + m * 0.11), 0),
              at(l * (0.24 + m * 0.16), h * (0.55 + m * 0.1), side * (0.22 - m * 0.035)),
              at(l * (0.26 + m * 0.14), h * (0.6 + m * 0.09), 0),
              0x485d45,
              30,
            )
    }
  }
}
type Section = (i: number, j: number) => Point
// Weathered, non-concentric strata; each bench meets the back of the preceding ledge.
function wallSection(s: Site): { at: Section; n: number; levels: number } {
  const n = s.kind === 'quarry' ? 11 : 9,
    levels = s.kind === 'quarry' ? 7 : 5,
    r = random(s.seed),
    wide = s.kind === 'quarry' ? 35 : 28
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const x = wide * (i / n - 0.5),
      tip = Math.sin((i * Math.PI) / n) ** 0.52
    const z = (r() - 0.5) * 2.2,
      y = 4.5 + r() * 3.6
    return Array.from({ length: levels }, (_, j) => {
      const t = j / (levels - 1),
        back = t * 5.3 + (j % 2 === 0 ? 1.38 : 0),
        q = offset(s.p, x + (r() - 0.5) * 0.36, z + back)
      return [
        q.x,
        bed(q.x, q.z) -
          0.44 +
          (j === 0 ? 0 : (0.38 + tip) * y * t + Math.sin(i * 0.84 + j * 0.9) * 0.43 * tip),
        q.z,
      ] as Point
    })
  })
  return { at: (i, j) => rows[i][j], n, levels }
}
function ledge(b: Batch, s: Site) {
  const { at, n, levels } = wallSection(s),
    colors = s.ri === 21 ? sand : rock
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < levels - 1; j++)
      b.quad(
        at(i, j),
        at(i + 1, j),
        at(i + 1, j + 1),
        at(i, j + 1),
        colors[(j * 2 + Math.floor(i / 3)) % colors.length],
        terrainRock,
        3.5,
        1.3,
      )
    const tail = (k: number): Point => {
      const v = at(k, levels - 1),
        p = offset({ ...s.p, x: v[0], z: v[2] }, 0, 4.3)
      return [p.x, bed(p.x, p.z) - 0.4, p.z]
    }
    b.quad(at(i, levels - 1), at(i + 1, levels - 1), tail(i + 1), tail(i), colors[3], terrainRock, 3.5, 4)
  }
}
// Mesh drapes over the *same* rock section, with bolt plates at the crest.
function fallScreen(b: Batch, s: Site) {
  const { at, n, levels } = wallSection(s)
  const front = (i: number, j: number): Point => {
    const p = at(i, j)
    return [p[0] - 0.24 * Math.sin(s.p.yaw), p[1] + 0.1, p[2] - 0.24 * Math.cos(s.p.yaw)]
  }
  for (let i = 2; i < n - 2; i++)
    for (let j = 1; j < levels - 1; j++) {
      const p = front(i, j),
        q = front(i + 1, j),
        u = front(i, j + 1),
        v = front(i + 1, j + 1)
      const over = (a: Point, c: Point, t: number): Point => [
        a[0] + (c[0] - a[0]) * t,
        a[1] + (c[1] - a[1]) * t,
        a[2] + (c[2] - a[2]) * t,
      ]
      const mid = over(over(p, q, 0.5), over(u, v, 0.5), 0.5)
      for (const k of [over(p, q, 0.5), over(q, v, 0.5), over(v, u, 0.5), over(p, u, 0.5)])
        b.beam(k, mid, 0.027, 0x71817b)
      // Diagonal lacing gives the mesh a silhouette without alpha or dense subpixel texture.
      b.beam(p, v, 0.028, 0x5b6a66)
      b.beam(q, u, 0.028, 0x5b6a66)
      if (j === levels - 2) {
        b.beam(u, v, 0.06, zinc)
        b.box(u, 0.36, 0.3, 0.2, 0xa8997f, 0, s.p.yaw)
      }
    }
}
function lodge(b: Batch, s: Site, detail: boolean) {
  const a = base(b, s.p),
    w = 4.6,
    d = 3.45
  // Stepped stone stem wall reaches below every corner; roof eaves overhang both gables.
  const low = Math.min(
    ...[-w, w].flatMap((x) =>
      [-d, d].map((z) => {
        const p = offset(s.p, x, z)
        return bed(p.x, p.z) - a.y
      }),
    ),
  )
  const top =
    Math.max(
      ...[-w, w].flatMap((x) =>
        [-d, d].map((z) => {
          const p = offset(s.p, x, z)
          return bed(p.x, p.z) - a.y
        }),
      ),
    ) + 0.22
  if (!detail) {
    timberShell(a, top, s.seed === 315)
    a.box(0, (low + top) / 2 - 0.12, 0, w * 2 + 0.24, top - low + 0.24, d * 2 + 0.24, 0x626562, 14)
    a.box(0, top + 1.7, 0, w * 2, 3.4, d * 2, timber, 12)
    for (const side of [-1, 1]) {
      const e = side * (w + 0.58),
        p = (x: number, y: number, z: number) => a.at(x, top + y, z)
      b.quad(
        p(e, 3.39, -d - 0.61),
        p(e, 3.39, d + 0.61),
        p(0, 5.69, d + 0.61),
        p(0, 5.69, -d - 0.61),
        0x454c4d,
        12,
        8,
        5.2,
      )
      for (const z of [-d, d])
        b.quad(
          p(side * w, 3.38, z),
          p(side * w, 5.69 - (2.3 * w) / (w + 0.58), z),
          p(0, 5.69, z),
          p(0, 3.38, z),
          0x6e6250,
          12,
        )
    }
    return
  }
  // Flashing, gutter, timber downspout and window joinery are separate from the far shell.
  for (const side of [-1, 1]) {
    const x = side * (w + 0.6)
    b.beam(a.at(x, top + 3.35, -d - 0.59), a.at(x, top + 3.35, d + 0.59), 0.085, metal)
    duct(b, a.at(x, top + 3.34, d + 0.39), a.at(x, top + 0.09, d + 0.39), 0.075, zinc, 6)
  }
  for (const x of [-2.65, -0.63]) {
    a.box(x, top + 1.9, -d - 0.2, 0.086, 1.24, 0.08, timber)
    a.box(x, top + 1.86, -d - 0.21, 1.51, 0.071, 0.08, timber)
  }
  a.box(2.5, top + 1.11, -d - 0.09, 1.08, 2.22, 0.19, 0x414e4a, 12)
  a.box(2.84, top + 1.12, -d - 0.23, 0.12, 0.08, 0.14, zinc)
  a.box(-2.95, top + 4.75, 1.85, 0.62, 2.31, 0.64, 0x676258, 11)
  a.box(-2.95, top + 5.96, 1.85, 0.81, 0.15, 0.81, zinc)
  timberJoinery(a, top, s.seed === 315)
}
function lookout(b: Batch, s: Site) {
  const a = base(b, s.p),
    top =
      Math.max(
        ...[-5, 5].flatMap((x) =>
          [-2, 2].map((z) => {
            const p = offset(s.p, x, z)
            return bed(p.x, p.z) - a.y
          }),
        ),
      ) + 0.2
  a.box(0, top - 0.11, 0, 11, 0.22, 4.06, 0x67625a, 12)
  hillDeck(a, top, s.ri === 19)
  if(s.ri === 15 && s.seed === 809) radioMarker(a,top)
  for (const x of [-4.92, -2.48, 0, 2.48, 4.92]) {
    const q = offset(s.p, x, 1.86),
      lo = bed(q.x, q.z) - a.y - 0.22
    a.box(x, (lo + top + 1.08) / 2, 1.86, 0.21, top + 1.08 - lo, 0.21, timber)
  }
  for (const x of [-4.92, 0, 4.92]) {
    const q = offset(s.p, x, -1.75),
      lo = bed(q.x, q.z) - a.y - 0.16
    a.box(x, (lo + top) / 2, -1.75, 0.29, top - lo, 0.34, timber)
  }
  for (const h of [0.55, 1.05]) a.box(0, top + h, 1.86, 10.03, 0.12, 0.15, timber)
  // Binocular viewer cast pedestal and eyepiece casting.
  duct(b, a.at(1.8, top, 1.02), a.at(1.8, top + 1.17, 1.02), 0.127, metal, 9)
  duct(b, a.at(1.8, top + 1.37, 0.82), a.at(1.8, top + 1.5, 1.36), 0.147, zinc, 8)
}
function drain(b: Batch, s: Site) {
  const a = base(b, s.p),
    n = 12,
    r = 0.66,
    spring = 0.3,
    outer = r + 0.22,
    span = 2.37,
    height = 1.56
  // Through opening with a lined 1.6 m barrel and a recessed dark end. The
  // headwall is four separate solids around the hole; no decal placed on a box.
  const jamb = (i: number, rad: number, z: number) =>
    a.at(rad * Math.cos((Math.PI * i) / n), spring + rad * Math.sin((Math.PI * i) / n), z)
  for (let j = 0; j < n; j++) {
    const t = (j * Math.PI) / n,
      u = ((j + 1) * Math.PI) / n,
      top = (v: number) => a.at(outer * Math.cos(v), height, 0)
    b.quad(
      jamb(j, r, -0.085),
      jamb(j + 1, r, -0.085),
      jamb(j + 1, outer, -0.085),
      jamb(j, outer, -0.085),
      [0x8b8a79, 0x75786e, 0xa19b84][j % 3],
      14,
    )
    b.quad(jamb(j, outer, 0), jamb(j + 1, outer, 0), top(u), top(t), 0x626a63, 11)
    b.quad(jamb(j, r, -0.085), jamb(j, r, 1.62), jamb(j + 1, r, 1.62), jamb(j + 1, r, -0.085), 0x4d5755, 11)
    tr(b, a.at(0, spring, 1.64), jamb(j, r, 1.64), jamb(j + 1, r, 1.64), 0x293634)
  }
  for (const side of [-1, 1]) {
    a.box(
      (side * (span + outer)) / 2,
      (height - 0.42) / 2,
      0.45,
      span - outer,
      height + 0.42,
      0.9,
      0x6a7166,
      11,
    )
    a.box((side * (r + outer)) / 2, (spring - 0.3) / 2, 0.74, outer - r, spring + 0.3, 1.62, 0x757a6b, 11)
    const inA = a.at(side * span, -0.34, 0.3),
      inB = a.at(side * span, 1.38, 0.3),
      lo = a.at(side * 3.02, -0.34, -1.42),
      hi = a.at(side * 3.02, 0.38, -1.42)
    b.quad(inA, inB, hi, lo, 0x646d63, 11)
    b.beam(inB, hi, 0.11, 0x898d7d)
    a.box(side * 1.96, 1.02, -0.052, 0.12, 0.28, 0.11, 0x9b8d75)
  }
  a.box(0, height + 0.07, 0.34, span * 2 + 0.12, 0.16, 1.06, 0x899083, 11)
  b.quad(a.at(-r, -0.16, 1.63), a.at(r, -0.16, 1.63), a.at(r, spring, 1.63), a.at(-r, spring, 1.63), 0x293634)
  const rng = random(s.seed),
    rocks = [0x58625e, 0x686d63, 0x75766b]
  for (let j = 0; j < 19; j++) {
    const x = (rng() - 0.5) * 3,
      z = -0.6 - rng() * 2.9,
      f = base(b, s.p, x, z),
      w = 0.16 + rng() * 0.35
    const t = f.at(-0.04, w * 0.3, 0),
      a1 = f.at(-w * 0.5, -0.06, -w * 0.35),
      a2 = f.at(w * 0.6, -0.06, -w * 0.24),
      a3 = f.at(w * 0.1, -0.06, w * 0.41)
    tr(b, a1, a2, t, rocks[j % 3], terrainRock)
    tr(b, a2, a3, t, rocks[(j + 1) % 3], terrainRock)
    tr(b, a3, a1, t, rocks[j % 3], terrainRock)
  }
}

function loader(b: Batch, s: Site) {
  // Static quarry wheel loader: articulated body, pivot, bucket and cylinders stay on the spoil apron.
  const a = base(b, s.p)
  for (const x of [-1.17, 1.17])
    for (const z of [-1.49, 1.62]) {
      const q = offset(s.p, x, z),
        h = bed(q.x, q.z) - a.y + 0.68
      duct(b, a.at(x - 0.22, h, z), a.at(x + 0.22, h, z), 0.7, 0x272b2c, 12)
      const side = Math.sign(x)
      duct(b, a.at(x + side * 0.2, h, z), a.at(x + side * 0.245, h, z), 0.38, 0x997543, 12)
    }
  a.box(0, 1.15, 0, 2.35, 0.48, 4.37, metal)
  a.box(0, 1.72, -1.22, 2.36, 0.91, 2.23, 0xb89247, 12)
  a.box(0, 2.64, -0.23, 1.66, 1.42, 1.31, 0x38504e, 21)
  a.box(0, 3.4, -0.23, 1.91, 0.19, 1.65, 0xc19848)
  for (const x of [-0.87, 0.87]) for (const z of [-0.91, 0.45]) a.box(x, 2.66, z, 0.11, 1.42, 0.11, metal)
  for (const x of [-0.72, 0.72]) {
    b.beam(a.at(x, 1.76, 0.1), a.at(x, 1.02, 3.08), 0.12, 0xb5924d)
    duct(b, a.at(x, 1.2, 0.5), a.at(x, 1.51, 2.13), 0.093, zinc, 8)
  }
  const blade = (x: number, y: number, z: number) => {
    const q = offset(s.p, x, z)
    return [q.x, bed(q.x, q.z) + y, q.z] as Point
  }
  b.quad(
    blade(-1.5, 0.1, 3.52),
    blade(1.5, 0.1, 3.52),
    blade(1.5, 0.52, 2.92),
    blade(-1.5, 0.52, 2.92),
    0x917745,
  )
  b.quad(
    blade(-1.5, 0.5, 2.92),
    blade(1.5, 0.5, 2.92),
    blade(1.5, 0.99, 2.97),
    blade(-1.5, 0.99, 2.97),
    0x80683b,
  )
}
export function uplands(ctx: Pick<Landscape, 'detail' | 'far' | 'canopy'>) {
  ridgeSilhouettes(ctx)
  roadsideGroundCover(ctx, pineAllowed)
  for (const s of uplandSites()) {
    const register = (suffix: string, minTier: 1 | 2 | 3, reach: number, build: (b: Batch) => void) =>
      ctx.detail({
        id: 'uplands-' + s.ri + '-' + s.seed + '-' + suffix,
        x: s.p.x,
        z: s.p.z,
        radius: 25,
        minTier,
        reach,
        build,
      })
    if (s.kind === 'wood') {
      // The packed grove recipe retains its original geometry. Exact same
      // seed/positions also drive the High/Ultra-only nearby crown layer.
      if(ctx.canopy){
        const r=random(s.seed),count=s.ri===19?3:5
        for(let i=0;i<count;i++){
          const x=(i-(count-1)/2)*4.35+(r()-.5)*1.2,z=(i%2?2.9:-2.9)+r()*2,h=7.8+r()*8.4
          const p=offset(s.p,x,z),leaf=i%3===0
          ctx.canopy({foot:[p.x,bed(p.x,p.z),p.z],height:h,width:h*(leaf?.54:.46),species:leaf?2:0,yaw:s.p.yaw,solid:true})
        }
      }
      register('canopy', 1, 230, (b) => grove(b, s))
      register('understory', 3, 98, (b) => herbs(b, s))
    } else if (s.kind === 'cut' || s.kind === 'quarry') {
      register('strata', 1, 282, (b) => ledge(b, s))
      if (s.kind === 'cut') register('catchnet', 2, 143, (b) => fallScreen(b, s))
    } else if (s.kind === 'yard') register('wheel-loader', 1, 182, (b) => loader(b, s))
    else if (s.kind === 'drain') register('culvert', 1, 142, (b) => drain(b, s))
    else if (s.kind === 'lookout') register('belvedere', 1, 190, (b) => lookout(b, s))
    else {
      const far = new Batch()
      lodge(far, s, false)
      ctx.far(far, 'Pine ridge · forester cottage ' + s.seed, false, 520)
      register('forester-joinery', 1, 224, (b) => lodge(b, s, true))
    }
  }
}
