import { clamp, ground, roads } from '../../../shared/roads'
import { Batch, pt, type Point } from '../geometry'
import { base, circle, duct, lathe, night, rail, steel, towerLight, type Landscape } from './kit'

const highway = roads[19]
const enamel = 0xb5c6c8,
  limestone = 0x797d7e,
  sea = 0x78bace
const walk = 12.48,
  outer = 13.33
const pillars = [206, 302]

/** Render bed below the *unchanged* road spline. Outside a short, fenced
 * segment of the highway both the terrain and the road remain unchanged. */
export function gully(x: number, z: number) {
  if (x < 835 || x > 1195 || z < 1280 || z > 1420) return 0
  const q = highway.nearest({ x, z, yaw: 0 })
  const u = clamp(Math.min((q.s - 138) / 64, (372 - q.s) / 67, (52 - q.d) / 31))
  return 23 * u * u * (3 - 2 * u)
}
const point = (s: number, side: number, lane: number, dy: number): Point => {
  const p = highway.at(s, side * lane)
  const edge = highway.at(s, side * highway.halfWidth)
  return pt(p, ground(edge.x, edge.z) + dy)
}
function deck(b: Batch, side: number, s: number) {
  const left = (x: number, y: number) => point(s, side, x, y)
  const right = (x: number, y: number) => point(s + 4, side, x, y)
  const section = (a: number, y: number, c: number, h: number, col: number) => {
    b.quad(left(a, y), right(a, y), right(c, h), left(c, h), col, 0, 4, Math.hypot(c - a, h - y))
  }
  // Interlock the soffit with the existing vertical backing underneath the footway.
  section(0, -1.48, 10.1, -1.48, 0x474f5b)
  section(10.1, -1.48, outer, -0.66, 0x647787)
  section(outer, -0.66, outer, 0.14, limestone)
  section(outer, 0.14, walk, 0.12, 0x839199)
  section(walk, 0.12, 10.38, -0.38, 0x404858)
  b.beam(left(12.25, 0.48), right(12.25, 0.48), 0.076, steel)
  b.beam(left(12.25, 1.14), right(12.25, 1.14), 0.075, rail)
  b.box(left(12.25, 0.62), 0.13, 1.19, 0.15, steel, 0, highway.at(s).yaw)
  if (s % 16 === 0) b.box(left(12.25, 1.22), 0.17, 0.095, 0.44, 0xffb556, 2, highway.at(s).yaw)
}
function cable(side: number, s: number, j: number, sign: number) {
  const p = highway.at(s),
    y = ground(p.x, p.z)
  const top = pt(p, y + 30 + j * 2.43, (9.15 - j * 0.18) * side)
  const anchor = point(s + sign * (10 + j * 7.5), side, 12.91, 0.65)
  return { top, anchor }
}
// Work in the inclined mast's coordinates. Each rail follows the real
// slope and overlaps an arris of the diamond-shaped truss.
function mastAt(s: number, side: number) {
  const p = highway.at(s),
    y = ground(p.x, p.z) + 41
  const toe = point(s, side, 13, 0.16)
  const slope = Math.atan2(5.05, y - toe[1])
  return (t: number, inset = 0, depth = 0) =>
    pt(
      p,
      toe[1] + (y - toe[1]) * t - inset * Math.sin(slope),
      side * (13 - 5.05 * t - inset * Math.cos(slope)),
      depth,
    )
}
function saddle(b: Batch, s: number, side: number) {
  const a = base(b, ...origin(s)),
    mast = mastAt(s, side)
  for (const sign of [-1, 1])
    for (let j = 0; j < 5; j++) {
      const { top, anchor } = cable(side, s, j, sign)
      const towards = (p: Point, q: Point, t: number): Point => [
        p[0] + (q[0] - p[0]) * t,
        p[1] + (q[1] - p[1]) * t,
        p[2] + (q[2] - p[2]) * t,
      ]
      const yaw = highway.at(s + sign * (10 + j * 7.5)).yaw
      b.box(anchor, 0.78, 1.07, 1.19, steel, 88, yaw)
      duct(b, anchor, towards(anchor, top, 0.061), 0.23, 0x879198, 8, 88)
      for (const t of [0.018, 0.055])
        duct(b, towards(anchor, top, t), towards(anchor, top, t + 0.005), 0.274, 0xd19248, 8, 88)
      for (const k of [-1, 1])
        b.box(
          pt({ x: anchor[0], z: anchor[2], yaw }, anchor[1], -0.41 * side, 0.36 * k),
          0.102,
          0.23,
          0.16,
          0xefd19b,
          2,
          yaw,
        )
      duct(b, top, towards(top, anchor, 0.062), 0.19, rail, 8, 88)
    }
  for (const dir of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      const u = j / 9,
        v = (j + 1) / 9
      const path = (t: number) => mast(0.04 + 0.96 * t, 0, dir * 1.35)
      b.beam(path(u), path(v), 0.14, steel, 88)
      if (j % 2 === 0) b.box(path(u + 0.03), 0.31, 0.46, 0.44, 0xd8f6ff, 2, a.p.yaw)
    }
  }
}
function origin(s: number): [number, number, number] {
  const p = highway.at(s)
  return [p.x, p.z, p.yaw]
}
function pylons(b: Batch, halo: Batch, s: number, ctx: Pick<Landscape, 'light'>) {
  const a = base(b, ...origin(s))
  for (const side of [-1, 1]) {
    const toe = point(s, side, 13, 0.16)
    b.box([toe[0], toe[1] - 13.6, toe[2]], 3.73, 27.6, 4.2, limestone, 0, a.p.yaw)
    b.box(toe, 2.77, 3.52, 3.64, 0x738292, 0, a.p.yaw)
    const mast = mastAt(s, side),
      top = mast(1)
    b.beam(toe, top, 1.37, enamel)
    b.beam(mast(0.045, 1.34), mast(1, 1.34), 0.15, sea, 2)
    towerLight(a, halo, side * 7.95, 41, 0)
    for (const sign of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const { top, anchor } = cable(side, s, j, sign)
        b.beam(top, anchor, 0.116, j % 2 === 0 ? enamel : 0x94a7b3)
        b.box(anchor, 0.71, 1.03, 1.08, rail, 0, highway.at(s + sign * (10 + j * 7.5)).yaw)
      }
    const lamp = highway.at(s, side * 11.3)
    ctx.light.spot(lamp, 14, 20, 0x7bb7ee, 0.57)
    ctx.light.lamps.add(lamp, a.y + 14, 2.8, 0.21, 0xb1dbff)
  }
  a.box(0, 27.55, 0, 19.83, 1.21, 1.62, enamel)
  a.box(0, 26.87, 0, 14.2, 0.18, 1.43, 0x9bdeff, 2)
  a.box(0, -2.62, 0, 27.71, 2.45, 3.68, limestone)
}

const towers = [
  [804, 1517],
  [977, 1501],
  [1132, 1486],
  [1292, 1348],
  [1397, 1278],
  [1372, 1564],
] as const
export { towers as turbineSites }
function servicePlatform(b: Batch, x: number, z: number) {
  const a = base(b, x, z)
  lathe(a, 0, 0, -3, 0.28, 8.84, 8.47, limestone, 0, 16)
  lathe(a, 0, 0, 0.28, 0.31, 8.47, 0.06, 0x6f7876, 0, 16)
  lathe(a, 0, 0, 0.31, 2.57, 4, 3.93, 0x647383, 88, 16)
  a.box(0, 1.92, -3.83, 1.69, 3.36, 0.51, steel, 88)
  a.panel(0, 2.16, -4.102, 1.36, 2.57, 0x89919a)
  a.box(0, 3.86, -4.1, 2, 0.31, 1.41, night)
  a.panel(0, 3.79, -4.82, 1.56, 0.101, 0xffbe6c, 2)
  for (const sign of [-1, 1])
    for (let j = 0; j < 3; j++)
      a.box(sign * 0.82, 0.86 + j * 0.203, -5.18 + j * 0.295, 0.075, 1.23, 0.065, rail, 88)
  for (let j = 0; j < 3; j++) a.box(0, 0.41 + j * 0.203, -5.18 + j * 0.295, 1.81, 0.19, 0.31, rail, 88)
  for (let i = 0; i < 24; i++) {
    const t = (i * circle) / 24
    a.box(3.84 * Math.cos(t), 0.44, 3.84 * Math.sin(t), 0.149, 0.28, 0.147, steel, 88)
  }
  // A maintenance catwalk immediately below the nacelle and the obstruction lamp.
  lathe(a, 0, 0, 66, 66.19, 3.43, 3.43, steel, 88, 18)
  lathe(a, 0, 0, 66.19, 66.21, 3.43, 1.46, rail, 88, 18)
  for (let j = 0; j < 18; j++) {
    const at = (i: number, h: number) =>
      a.at(3.4 * Math.sin((i * circle) / 18), h, 3.4 * Math.cos((i * circle) / 18))
    b.beam(at(j, 66.2), at(j, 67.37), 0.055, steel)
    b.beam(at(j, 67.37), at(j + 1, 67.37), 0.05, rail)
    if (j % 3 === 0) b.beam(at(j, 66.1), a.at(0, 62.2, 0), 0.15, steel)
  }
}

/** The only crossing on this route. Solid primary shape on all four grades. */
export function windViaduct(ctx: Pick<Landscape, 'light' | 'detail' | 'far'>) {
  const b = new Batch(),
    glow = new Batch()
  for (let s = 124; s < 388; s += 4) for (const side of [-1, 1]) deck(b, side, s)
  for (const s of pillars) pylons(b, glow, s, ctx)
  ctx.far(b, 'Высотное · вантовый пролёт', false, 760)
  ctx.far(glow, 'Высотное · пилоны', true, 580)
  registerWindDetail(ctx)
}

/** Register the same immutable detail recipes in the offline pack and the scene. */
export function registerWindDetail(ctx: Pick<Landscape, 'detail'>) {
  for (const s of pillars) {
    ctx.detail({
      id: 'wind-saddles-' + s,
      x: highway.at(s).x,
      z: highway.at(s).z,
      minTier: 2,
      reach: 190,
      radius: 47,
      build: (b) => {
        for (const d of [-1, 1]) saddle(b, s, d)
      },
    })
  }
  for (const [x, z] of towers) {
    ctx.detail({
      id: 'wind-service-' + x,
      x,
      z,
      minTier: 1,
      radius: 10,
      reach: 274,
      build: (b) => servicePlatform(b, x, z),
    })
  }
}
