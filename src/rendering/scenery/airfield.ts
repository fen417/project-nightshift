import { Batch, type Point } from '../geometry'
import { Print } from '../prints'
import { clamp } from '../../../shared/roads'
import {
  base,
  bulb,
  circle,
  duct,
  lathe,
  night,
  plaque,
  rail,
  steel,
  towerLight,
  visible,
  type Landscape,
} from './kit'

const white = 0xd6dfe9,
  indigo = 0x343565,
  honey = 0xffba5c,
  ice = 0x53e3ff
const apron = 24.39
function tower(ctx: Landscape) {
  const b = new Batch(),
    glow = new Batch(),
    a = base(b, 1462, 107, 0, apron)
  a.box(0, 5, 0, 42, 11, 46, steel, 11)
  a.box(0, 9, 0, 43.2, 2.2, 47.2, 0xb2976e, 20)
  for (let i = 0; i < 16; i++) {
    const u = ((i + 0.5) / 16) * circle
    const p = (r: number, h: number) => a.at(Math.cos(u) * r, h, Math.sin(u) * r)
    const levels = [
      [9, 10],
      [6, 27],
      [4.75, 44],
      [5.1, 62],
      [7.2, 76],
      [11.5, 86],
      [13, 88],
    ]
    for (let j = 1; j < levels.length; j++) {
      const [r, h] = levels[j - 1],
        [rr, hh] = levels[j]
      if (i === 0) lathe(a, 0, 0, h, hh, r, rr, 0xb9b4a8)
      b.beam(p(r + 0.08, h), p(rr + 0.08, hh), 0.135, i % 4 ? rail : 0xffd292, i % 4 ? 0 : 2)
    }
    b.beam(p(12.22, 88.5), p(13.8, 94), 0.2, steel)
    b.beam(p(13.65, 95), p(13.65, 98), 0.2, night)
    if (i % 4 === 0) bulb(glow, p(13.34, 91), 6.4, ice)
  }
  for (const [h, hh, r, rr, color, k] of [
    [88, 89, 12.5, 12.5, night, 0],
    [89, 93.8, 12.18, 13.46, 0x269ec8, 20],
    [93.8, 94.15, 13.92, 13.92, ice, 2],
    [94.15, 95.2, 13.87, 13.87, steel, 0],
    [95.2, 98.2, 13.6, 13.6, 0x374659, 20],
    [98.2, 98.68, 14.2, 14.2, white, 0],
    [98.68, 100, 14.2, 0.05, rail, 0],
    [99.3, 103, 2.8, 1.6, night, 0],
  ])
    lathe(a, 0, 0, h, hh, r, rr, color, k)
  towerLight(a, glow, 0, 106, 0)
  const scanner = new Batch()
  scanner.box([0, 0, 0], 8.56, 0.78, 0.91, white)
  scanner.box([0, -0.57, 0], 7.81, 0.29, 0.81, night)
  scanner.box([0, 0, -0.49], 8.21, 0.2, 0.1, ice, 2)
  const radar = visible(scanner).mesh('Вектор · радар', ctx.scene, ctx.city)
  radar.position.set(1462, apron + 104.27, 107)
  ctx.far(b, 'Вектор · диспетчерская вышка', false, 800)
  ctx.far(glow, 'Вектор · сигналы вышки', true)
  return radar
}
function terminal(ctx: Landscape) {
  const b = new Batch(),
    glow = new Batch(),
    a = base(b, 1608, 285, Math.PI / 2, apron)
  a.box(0, 11.6, 34, 263, 23.2, 62, 0x45475e, 11)
  a.panel(0, 11.67, 2.81, 264, 22.8, 0xbd9159, 20)
  a.box(0, 1.14, 1.8, 264, 2.3, 3.2, steel)
  for (const y of [1.79, 5.75, 11.17, 16.46, 21.7]) {
    a.panel(0, y, 2.31, 264, 0.43, 0x3a3a48)
    a.panel(0, y + 0.37, 2.27, 264, 0.094, y === 11.17 ? ice : honey, 2)
  }
  for (let j = 0; j <= 66; j++) {
    const x = -132 + j * 4
    a.box(x, 12, 2.01, 0.22, 24, 0.47, night)
    if (j % 3 === 0) a.box(x, 3, 1.9, 6.62, 4.5, 1.5, 0xc6a977, 20)
  }
  // Folded plate roof with cantilevered tips above the glass curtain wall.
  for (let j = 0; j < 11; j++) {
    const l = j * 24 - 132,
      r = l + 24,
      m = l + 12
    const tip = a.at(m, 33, -12),
      rear = a.at(m, 30, 65)
    for (const x of [l, r]) {
      const low = a.at(x, 22.25, -0.8)
      b.quad(low, tip, rear, a.at(x, 23, 65), j % 2 ? 0xb9844e : 0xeaaf64, 11, 14, 70)
      b.quad(low, tip, a.at(m, 22, 2.6), a.at(x, 22, 2.6), 0xd19447, 20)
      b.beam(low, tip, 0.53, 0x6f5540)
      b.beam(tip, rear, 0.47, white)
      b.beam(a.at(x, 22.14, -0.91), a.at(m, 32.76, -12.13), 0.124, honey, 2)
      b.beam(a.at(m, 15, 1), a.at(x, 22.21, 0), 0.21, steel)
    }
    b.beam(a.at(m, 0, 1), a.at(m, 30, 0), 0.4, 0xb6b8c3)
    a.box(m, 6.61, -4, 23.17, 0.62, 11.62, rail)
    a.box(m, 6.6, -9.88, 23.17, 0.16, 0.24, 0xffc477, 2)
    bulb(glow, a.at(l, 22, -0.98), 6.3, honey)
    if (!(j % 3)) plaque(a, m, 13.34, 1.53, 19, 5.8, Print.Airport)
    if (j % 2 === 0) ctx.light.lamps.add({ x: 1597, z: 285 - m, yaw: 0 }, apron + 6.66, 18, 0.55, honey)
  }
  for (let k = 0; k < 4; k++) {
    const z = 83 - k * 71
    const p = base(b, 1658, z, Math.PI / 2, apron)
    p.box(0, 6.22, 24, 62, 12.54, 47, rail, 11)
    p.box(0, 9, 0, 59, 3.3, 1, 0x948a7d, 20)
    p.box(-6, 6, -9, 5.2, 4.4, 24.6, white, 11)
    p.box(-6, 6, -10, 5.4, 2.32, 23.2, indigo)
    p.box(-6, 2, -19, 0.88, 4.31, 0.88, rail)
  }
  ctx.far(b, 'Вектор · терминал № 2')
  ctx.far(glow, 'Вектор · тёплые фермы', true)
}
export function airplane() {
  const b = new Batch()
  const hull = [
    [20, 0.04, -0.51],
    [19, 0.86, -0.37],
    [17, 1.62, -0.185],
    [14.3, 1.94, 0],
    [-10.5, 1.94, 0],
    [-15, 1.44, 0.39],
    [-20.5, 0.28, 1.26],
  ]
  const ring = (i: number, j: number): Point => {
    const [z, r, y] = hull[i],
      a = (j * circle) / 16
    return [Math.cos(a) * r, Math.sin(a) * r + y, z]
  }
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < hull.length - 1; i++) {
      const dark = i === 2 && [0, 1, 6, 7].includes(j)
      b.quad(
        ring(i, j),
        ring(i + 1, j),
        ring(i + 1, j + 1),
        ring(i, j + 1),
        dark ? night : j >= 9 && j <= 14 ? 0x788595 : white,
      )
    }
  for (const s of [-1, 1]) {
    const piece = (p: Point, q: Point, r: Point, t: Point, color: number, depth: number) => {
      const under = ([x, y, z]: Point): Point => [x, y - depth, z]
      b.quad(p, q, r, t, color)
      b.quad(under(t), under(r), under(q), under(p), rail)
      b.quad(p, q, under(q), under(p), white)
      b.quad(r, t, under(t), under(r), steel)
    }
    piece(
      [1.06 * s, -0.35, 5],
      [19 * s, 0.452, -4.05],
      [18.82 * s, 0.45, -5.59],
      [1.1 * s, -0.35, -5.76],
      white,
      0.25,
    )
    piece(
      [0.61 * s, 0.62, -12.2],
      [7.43 * s, 1.37, -17.75],
      [7.34 * s, 1.34, -18.87],
      [0.61 * s, 0.62, -17],
      white,
      0.19,
    )
    b.quad(
      [18.9 * s, 0.32, -4.05],
      [19.69 * s, 2.49, -5.34],
      [19.68 * s, 2.48, -5.94],
      [18.9 * s, 0.32, -5.53],
      indigo,
    )
    b.box([19.29 * s, 0.786, -5.19], 0.2, 0.26, 0.35, s === 1 ? 0x43ffac : 0xff1934, 18)
    b.box([s * 0.127, 3.24, -17.15], 0.13, 4.7, 2.4, indigo)
    b.quad(
      [s * 0.215, 0.97, -10],
      [s * 0.215, 8.31, -17.26],
      [s * 0.215, 8.31, -20.1],
      [s * 0.215, 0.97, -18.61],
      indigo,
    )
    b.quad(
      [s * 0.221, 4.42, -14.8],
      [s * 0.221, 5.41, -15.56],
      [s * 0.221, 6.03, -19],
      [s * 0.221, 5.13, -19],
      ice,
      2,
    )
    b.box([s * 6, -0.64, 2.9], 0.53, 1.41, 1.55, rail)
    duct(b, [s * 6, -1.62, 0.41], [s * 6, -1.62, 4.31], 1.23, white)
    duct(b, [s * 6, -1.62, 4.31], [s * 6, -1.62, 4.56], 1.27, rail)
    duct(b, [s * 6, -1.62, 4.56], [s * 6, -1.62, 3.64], 1.086, night)
    b.box([s * 6, -1.62, 3.6], 2.2, 2.2, 0.22, night)
    b.box([1.97 * s, 0.39, 1.72], 0.123, 0.87, 24.25, indigo)
    for (let i = 0; i < 27; i++)
      b.box([s * 2.03, 0.42, i * 0.88 - 9.79], 0.066, 0.31, 0.2, i % 5 === 1 ? 0x614238 : 0xffcd8b, 2)
    for (const z of [12.37, -3.33]) {
      const x = z > 0 ? 0.31 : 3
      b.box([s * x, -2.08, z], 0.21, 3.43, 0.21, rail)
      duct(b, [s * x - 0.23, -3.66, z], [s * x + 0.23, -3.66, z], 0.5, night, 7)
    }
  }
  b.box([0, 8.32, -18.63], 0.41, 0.26, 0.28, 0xff241f, 18)
  b.box([0, -0.49, 20], 0.33, 0.32, 0.13, 0xffffba, 2)
  return b
}
function apronLights(ctx: Landscape) {
  for (const d of [-1, 1]) {
    const b = new Batch(),
      glow = new Batch()
    b.box([1578, apron - 0.34, d * 418], 419, 0.65, 838, 0x535462)
    b.box([1411, apron - 0.026, d * 415], 63, 0.047, 829, 0x282c38)
    for (let i = 0; i < 27; i++) {
      const z = d * (i * 30 + 10)
      b.box([1411, apron + 0.065, z], 0.64, 0.03, 13, white)
      for (const x of [1382, 1440]) {
        b.box([x, apron + 0.14, z], 0.57, 0.28, 0.49, i > 22 ? 0xff4b24 : honey, 28)
        bulb(glow, [x, apron + 0.31, z], 1.82, 0xffb644)
      }
      if (i % 4 === 1) {
        const x = d > 0 ? 1494 : 1587
        b.box([x, apron + 12, z], 0.32, 24, 0.32, rail)
        b.box([x, apron + 24, z], 3.78, 0.92, 1.19, steel)
        for (let j = -1; j <= 1; j++) b.box([x + j * 1.24, apron + 24, z], 0.98, 0.74, 1.21, white, 2)
        bulb(glow, [x, apron + 24, z], 6.73, 0xffdbb3)
      }
    }
    ctx.far(b, 'Вектор · перрон', false, 635)
    ctx.far(glow, 'Вектор · осевые огни', true)
  }
}
export function airfield(ctx: Landscape) {
  terminal(ctx)
  apronLights(ctx)
  const radar = tower(ctx)
  const jet = visible(airplane()).mesh('Вектор · вылет', ctx.scene, ctx.city)
  const parked = Array.from({ length: 4 }, (_, i) => {
    const q = jet.createInstance('Вектор · стоянка')
    q.position.set(1618, apron + 4.16, 83 - i * 71)
    q.rotation.y = Math.PI * 0.49
    return q
  })
  return (x: number, _z: number, t: number) => {
    const show = x > 655
    radar.setEnabled(show)
    radar.rotation.y = t * 1.21
    parked.forEach((q) => q.setEnabled(show))
    // A near-side departure accelerating from rest, rotating and climbing
    // over the hills, with a long interval between flights.
    const time = (t + 12) % 72
    const dz = 1.99 * time * time
    const pitch = clamp((time - 16) / 3.67)
    const altitude = Math.max(0, time - 16) ** 2 * 1.47
    const north = -751 + dz
    jet.position.set(1411, apron + 4.21 + altitude, north)
    jet.rotation.x = -pitch * 0.217
    jet.setEnabled(show && north < 2380)
  }
}
