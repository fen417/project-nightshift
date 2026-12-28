import { apronBuildings, apronParking } from './apron'
import { factoryReturn } from './depotFacades'
import { addressVista } from './addressVistas'
import { Batch, type Point } from '../geometry'
import { Print } from '../prints'
import { axleCorrection, parkedHeight, vectorFlight } from './vectorFlight'
import { flightSurfaces } from './vectorMechanisms'
import { registerVectorDetail } from './vectorDetail'
import { apronHeight as apron } from './vectorConcourse'
import {
  base,
  bulb,
  circle,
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
  lathe(a, 0, 0, 102.9, 106, 0.41, 0.27, rail, 88)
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
  addressVista(a, 'gates', 18)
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
  // Eleven barrel vaults with luminous, cantilevered ribs over the departures deck.
  for (let j = 0; j < 11; j++) {
    const l = j * 24 - 132,
      r = l + 24,
      m = l + 12
    const arch = (i: number, z: number, lift = 0) => {
      const t = (Math.PI * i) / 10
      return a.at(m - 12 * Math.cos(t), 23.3 + 10.8 * Math.sin(t) + lift, z)
    }
    for (let i = 0; i < 10; i++) {
      const x = (k: number) => m - 12 * Math.cos((Math.PI * k) / 10)
      b.quad(
        arch(i, -11),
        arch(i + 1, -11),
        arch(i + 1, 65),
        arch(i, 65),
        j % 3 ? 0x936d4c : 0xbd905a,
        11,
        3.6,
        76,
      )
      const lower = (k: number) => a.at(x(k), 22.2, 2.47)
      for (const z of [2.47, 65.08])
        b.quad(
          a.at(x(i), 22.2, z),
          a.at(x(i + 1), 22.2, z),
          arch(i + 1, z),
          arch(i, z),
          z < 3 ? 0xe1ad6d : 0x676983,
          z < 3 ? 20 : 0,
        )
      b.beam(arch(i, -11), arch(i + 1, -11), 0.34, 0x856543, 88)
      b.beam(arch(i, -11.36, -0.11), arch(i + 1, -11.36, -0.11), 0.095, honey, 2)
      if (i) b.beam(lower(i), arch(i, 2.47), 0.1, steel)
    }
    for (const x of [l, r]) {
      b.beam(a.at(m, 15, 1), a.at(x, 22.21, 0), 0.21, steel)
      b.beam(a.at(m, 19, 1), a.at(x, 23.3, -11), 0.29, 0xb3b8c5, 88)
    }
    b.beam(a.at(l, 23.24, -11), a.at(l, 23.24, 65), 0.35, steel)
    b.beam(a.at(m, 0, 1), a.at(m, 22.53, 0), 0.4, 0xb6b8c3)
    a.box(m, 6.61, -4, 23.17, 0.62, 11.62, rail)
    a.box(m, 6.6, -9.88, 23.17, 0.16, 0.24, 0xffc477, 2)
    bulb(glow, a.at(l, 23.4, -11.46), 5.6, honey)
    if (!(j % 3)) plaque(a, m, 13.34, 1.53, 19, 5.8, Print.Airport)
    if (j % 2 === 0) ctx.light.lamps.add({ x: 1597, z: 285 - m, yaw: 0 }, apron + 6.66, 18, 0.55, honey)
  }
  // Continue the concourse glazing around both ends visible from the straight.
  for (const side of [-1, 1]) {
    const end = base(b, 1642, 285 + side * 131.5, side > 0 ? Math.PI : 0, apron)
    end.panel(0, 12.4, -0.13, 61.7, 19.65, 0xb8875b, 20)
    for (let j = -7; j <= 7; j++) end.box(j * 4.24, 12, -0.28, 0.23, 21.8, 0.42, steel)
    for (const y of [2.74, 7.54, 12.4, 17.24, 22.1]) {
      end.box(0, y, -0.42, 62, 0.48, 0.49, night)
      end.panel(0, y, -0.73, 61.8, 0.15, y === 7.54 ? ice : honey, 2)
    }
    for (const x of [-24, 24]) {
      end.box(x, 3.67, -0.62, 7.5, 7.34, 0.54, rail, 11)
      end.box(x, 6.8, -2.86, 9.6, 0.48, 5.1, steel)
      end.panel(x, 6.77, -5.52, 9.46, 0.19, honey, 2)
    }
    end.box(0, 12.42, -0.99, 25.1, 10.2, 0.74, steel)
    plaque(end, 0, 12.42, -1.43, 24.64, 9.66, Print.Airport)
  }
  for (let k = 0; k < 4; k++) {
    const z = 83 - k * 71
    const p = base(b, 1658, z, Math.PI / 2, apron)
    p.box(0, 6.22, 24, 62, 12.54, 47, rail, 11)
    p.box(0, 9, 0, 59, 3.3, 1, 0x948a7d, 20)
    const rear=base(b,1658,z,-Math.PI/2,apron)
    factoryReturn(rear,-47.5,60,12.4,5,true)
    for(const side of [-1,1]){
      const flank=base(b,1682,z+side*31,side>0?Math.PI:0,apron)
      factoryReturn(flank,0,45,12.4,4,true)
    }
    p.box(-6, 5.09, -9, 4.3, 3.02, 24.6, white, 11)
    p.box(-6, 5.12, -10, 4.42, 1.91, 23.2, indigo)
    p.box(-6, 1.85, -19, 0.95, 3.76, 0.95, rail, 88)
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
    b.box([19.08 * s, 0.786, -5.19], 0.2, 0.26, 0.35, s === 1 ? 0x43ffac : 0xff1934, 18)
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
    // Closed rolled intake, annular bypass and tapered exhaust plug.
    const profile = [
      [-0.86, 0, steel],
      [-0.48, 0.49, steel],
      [-0.09, 0.67, night],
      [0.26, 0.71, rail],
      [0.26, 0.85, night],
      [1.46, 1.23, white],
      [4.31, 1.23, white],
      [4.57, 1.17, rail],
      [4.54, 1.07, 0xb5c4ce],
      [3.64, 1.01, steel],
      [3.64, 0, night],
    ]
    const fan = (j: number, i: number): Point => {
      const [z, r] = profile[i],
        t = (circle * j) / 14
      return [s * 6 + Math.cos(t) * r, -1.62 + Math.sin(t) * r, z]
    }
    for (let j = 0; j < 14; j++)
      for (let i = 1; i < profile.length; i++)
        b.quad(
          fan(j, i),
          fan(j + 1, i),
          fan(j + 1, i - 1),
          fan(j, i - 1),
          profile[i][2],
          i === 5 || i === 6 ? 0 : 88,
        )
    b.box([1.97 * s, 0.39, 1.72], 0.123, 0.87, 24.25, indigo)
    for (let i = 0; i < 25; i++) {
      const z = i * 0.88 - 9.79,
        x = 2.05 * s
      b.quad(
        [x, 0.25, z - 0.13],
        [x, 0.25, z + 0.13],
        [x, 0.6, z + 0.13],
        [x, 0.6, z - 0.13],
        i % 5 === 1 ? 0x614238 : 0xffcd8b,
        2,
      )
    }
    b.box([s * 1.983, 0.21, 12.48], 0.105, 1.76, 0.96, 0x74838a, 88)
    b.box([s * 2.05, 0.52, 12.48], 0.047, 0.34, 0.31, 0x34434d, 20)
  }
  b.box([0, 8.32, -18.63], 0.41, 0.26, 0.28, 0xff241f, 18)
  b.box([0, -0.49, 20], 0.33, 0.32, 0.13, 0xffffba, 2)
  return b
}
function apronLights(ctx: Landscape) {
  for (const d of [-1, 1]) {
    const b = new Batch(),
      glow = new Batch()
    b.box([1578, apron - 0.33, d * 418], 419, 0.66, 836, 0x535462)
    b.box([1411, apron - 0.026, d * 415], 63, 0.094, 830, 0x282c38)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 7; j++)
        b.box([1411 + side * (3.4 + j * 3.73), apron + 0.064, d * 756], 1.94, 0.041, 34, 0xb8bdc3)
      for (const z of [540, 608, 676])
        b.box([1411 + side * 15.4, apron + 0.066, d * z], 3.2, 0.044, 19.2, 0xc6c8c4)
      for (let j = 0; j < 6; j++)
        b.box(
          [1411 + side * (2.5 + j * 4.47), apron + 0.085, d * 782],
          0.53,
          0.13,
          0.84,
          d > 0 ? 0xf95235 : 0x72d6b2,
          2,
        )
    }
    for (let i = 0; i < 27; i++) {
      const z = d * (i * 30 + 10)
      b.box([1411, apron + 0.065, z], 0.64, 0.03, 13, white)
      for (const x of [1382, 1440]) {
        b.box([x, apron + 0.14, z], 0.57, 0.28, 0.49, i > 22 ? 0xff4b24 : honey, 28)
        bulb(glow, [x, apron + 0.31, z], 1.82, 0xffb644)
      }
      if (i % 4 === 1) {
        const x = d > 0 ? 1486 : 1580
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
  registerVectorDetail(ctx)
  terminal(ctx)
  apronLights(ctx)
  apronBuildings(ctx)
  const radar = tower(ctx)
  const shell = visible(airplane()).mesh('Вектор · стоянка', ctx.scene, ctx.city)
  const jet = shell.createInstance('Вектор · вылет')
  const parked = Array.from({ length: 4 }, (_, i) => {
    const q = i ? shell.createInstance('Вектор · стоянка') : shell
    q.position.set(1618, apron + parkedHeight, 83 - i * 71)
    q.rotation.y = Math.PI / 2
    return q
  })
  for (const p of apronParking) {
    const q = shell.createInstance('Вектор · перронная стоянка')
    q.position.set(p.x, apron + parkedHeight, p.z)
    q.rotation.y = p.yaw
    parked.push(q)
  }
  const move = flightSurfaces(ctx, jet, parked)
  return (x: number, _z: number, t: number) => {
    const show = x > 655
    radar.setEnabled(show)
    radar.rotation.y = t * 1.21
    parked.forEach((q) => q.setEnabled(show))
    if (!show) {
      jet.setEnabled(false)
      return
    }
    const flight = vectorFlight(t + 12)
    jet.position.set(
      flight.x,
      apron + 0.021 + parkedHeight + axleCorrection(flight.pitch) + flight.height,
      flight.z,
    )
    jet.rotation.set(flight.pitch, flight.yaw, 0)
    jet.setEnabled(flight.visible)
    move(flight.gear, flight.flaps)
  }
}
