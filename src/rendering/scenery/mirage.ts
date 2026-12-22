import { Batch, type Point } from '../geometry'
import { Print } from '../prints'
import { gondolaFinish } from './pierGondola'
import { Front } from '../frontage'
import { random } from '../../../shared/roads'
import { base, brass, bulb, circle, duct, night, plaque, steel, visible, type Landscape } from './kit'

const rose = 0xff476d,
  peach = 0xffba73,
  aqua = 0x58e3e0,
  sand = 0xe3bf9a,
  pale = 0xffd8a4
const colors = [rose, aqua, peach, 0xf478c0]

function marquee(a: Front, ink: number) {
  for (let i = -12; i < 12; i++) {
    const p = (j: number, y: number, r = 0) => a.at(j, y, -4.8 - r + 2.66 * (j / 12) ** 2)
    const face = (y: number, h: number, c: number, lit = 0) =>
      a.b.quad(p(i, y), p(i + 1, y), p(i + 1, y + h), p(i, y + h), c, lit)
    face(5.5, 2.55, 0x8b4347)
    a.b.quad(p(i, 5.5), p(i + 1, 5.5), a.at(i + 1, 5.5, 0.16), a.at(i, 5.5, 0.16), sand)
    a.b.quad(p(i, 8.05), p(i + 1, 8.05), a.at(i + 1, 8.05, 0.16), a.at(i, 8.05, 0.16), brass)
    for (let j = 0; j < 5; j++) {
      const y = 5.61 + j * 0.52
      a.b.beam(p(i, y, 0.087), p(i + 1, y, 0.087), 0.106, j === 0 ? pale : ink, 2)
    }
    if (!(i % 2)) a.box(i, 5.39, -1.62, 0.19, 0.08, 0.19, pale, 2)
  }
  for (const s of [-1, 1]) a.box(12 * s, 6.76, -1, 0.22, 2.55, 2.3, sand)
}
function hotel(a: Front, index: number, w: number, tall: number, main: boolean) {
  const ink = colors[index % 4],
    color = [0xcea386, 0xe7cbb4, 0xebbd94, 0xd5b7ab][index % 4]
  const half = w / 2
  a.box(0, tall / 2 - 1, 14, w, tall + 2, 26, color, 13)
  a.box(0, 5.24, 3.8, w, 11.04, 7.6, color)
  for (const side of [-1, 1]) {
    const x = side * (half - 2)
    a.box(x, 6.52, 0, 3.87, 13.04, 2, color)
    a.box(x, 12.83, 0, 4.25, 0.37, 2.36, ink, 2)
    a.box(x, 7, -1.05, 0.22, 11, 0.1, peach, 2)
    for (const y of [8.2, 8.82, 9.44]) a.panel(side * (half * 0.5 + 2), y, -0.08, half - 7, 0.16, ink, 2)
    a.box(half * 0.71 * side, tall + 1, 11, w * 0.25, 2.05, 15, 0x645961)
  }
  for (let x = -half + 5; x < half - 4; x += 3.38) {
    a.panel(x, 2.81, -0.12, 3.05, 5.41, index % 3 === 1 ? 0x75655f : 0xc0844e, 20)
    a.panel(x, 3.98, -0.15, 3.11, 0.18, night)
    a.panel(x, 2.7, -0.18, 0.13, 5.4, night)
    a.panel(x + 1.49, 2.72, -0.19, 0.11, 5.4, brass)
    a.panel(x, 5.39, -0.19, 2.93, 0.095, peach, 2)
  }
  if (main) {
    for (let j = -2; j <= 2; j++) {
      const h = tall + 4.2 - 3.5 * Math.abs(j)
      a.box(j * 2.31, h / 2, 2, 2.37, h, 4.78, color)
      a.box(j * 2.31, h * 0.5 + 3.9, -0.46, 0.29, h - 8.05, 0.1, pale, 2)
      a.box(j * 2.31, h, -0.16, 2.29, 0.46, 4.2, brass)
    }
    marquee(a, ink)
    plaque(a, 0, 10.46, -0.65, 13.88, 4.26, Print.Pier)
  } else {
    a.box(0, 6.15, -1.23, w - 5, 1.02, 2.9, 0x613d4c)
    for (const h of [5.8, 6.57]) a.box(0, h, -2.71, w - 5, 0.136, 0.116, ink, 2)
    plaque(a, 0, 8.56, -0.17, 10, 3.47, index % 2 ? Print.Aurora : Print.Grand)
    for (let i = -1; i <= 1; i++) {
      const y = tall - Math.abs(i) * 1.43
      a.box(i * 3, y * 0.5 + 4, 0.42, 2.9, y - 7, 1.95, color)
      a.box(i * 3, y * 0.5 + 5, -0.62, 0.27, y - 10, 0.11, ink, 2)
    }
  }
}
function boulevard({ far, light }: Landscape) {
  const pick = random(1917)
  for (let i = 0; i < 15; i++) {
    const z = -292 + 60 * i,
      color = colors[i % 4],
      b = new Batch()
    const a = base(b, -1100, z, Math.PI / 2)
    const main = i % 4 === 0
    const w = main ? 53 : 34 + pick() * 18
    hotel(a, i, w, main ? 21 + pick() * 14 : 13 + pick() * 9, main)
    for (const side of [-1, 1]) {
      a.box(side * w * 0.31, 0.198, -4.5, 7.72, 0.42, 1.42, 0xcdac94)
      a.box(side * w * 0.31, 0.62, -4.5, 7.43, 0.54, 1.24, 0x334530)
    }
    a.box(0, -0.22, -5.17, 60, 0.59, 10.5, 0xae9188, 10)
    const p = { x: -1116, z, yaw: 0 }
    light.spot(p, 20, 39, color, 1.08)
    light.lamps.add({ ...p, x: -1104 }, 6.82, 26, 0.46, color)
    light.lamps.add({ ...p, x: -1101 }, 3.71, 32, 0.53, peach)
    const levels = 4 + Math.floor(pick() * 13)
    a.box(0, levels * 1.89 - 3, 68, 41, levels * 3.78 + 6, 33, 0xc28c87, 13)
    for (let l = 0; l < levels; l++)
      a.box(0, (l + 1) * 3.78, 68, 44, 0.54, 36, l % 4 ? color : 0xe7caa2, l % 4 ? 0 : 2)
    if (i % 3 === 1) {
      a.box(0, levels * 3.78 + 5.7, 68, 12, 11.4, 12, 0xf4cab3, 13)
      a.box(0, levels * 3.78 + 11.5, 68, 12.5, 0.44, 12.5, color, 2)
    }
    far(b, 'Мираж · отели', false, 418)
  }
}
function pier(ctx: Landscape) {
  const b = new Batch(),
    glow = new Batch()
  const a = base(b, -1210, 137, 0, 2.1)
  a.box(-5, -0.77, 0, 135, 1.45, 59, 0x76605e)
  a.box(-5, -0.08, 0, 136, 0.23, 60, 0xab815c)
  a.box(65, -0.88, 0, 12, 1.22, 17, 0x816954)
  for (const side of [-1, 1]) {
    for (let x = -70; x <= 60; x += 10) {
      for (const z of [12, 28]) duct(b, a.at(x, -9, side * z), a.at(x, -0.9, side * z), 0.69, 0x35303b, 7)
      b.beam(a.at(x, -6, side * 28), a.at(x + 5, -1, side * 28), 0.28, steel)
      a.box(x, 0.71, side * 29, 0.2, 1.52, 0.22, steel)
      if (!(x % 20)) {
        a.box(x, 2.5, side * 29, 0.14, 5, 0.14, steel)
        a.box(x, 5.14, side * 29, 0.48, 0.72, 0.48, peach, 2)
        bulb(glow, a.at(x, 5.27, side * 29), 1.91, peach)
      }
    }
    for (const y of [0.82, 1.36])
      a.box(-5, y, side * 29, 134, 0.091, 0.095, y > 1 ? peach : steel, y > 1 ? 2 : 0)
    for (const x of [-1, 1]) {
      duct(b, a.at(x * 25, 0.6, 13 * side), a.at(0, 63, 3.9 * side), 1.35, 0xf2b4af)
      b.beam(a.at(x * 25, 0.6, 14.1 * side), a.at(0, 63, 5.1 * side), 0.124, rose, 2)
      a.box(x * 25, 0.89, 13 * side, 7, 2.25, 6.95, steel)
    }
    a.box(0, 3.52, side * 18, 36, 6.9, 10, 0xcca890, 13)
    a.box(0, 7.12, side * 18, 37.3, 0.54, 11.6, rose, 2)
    a.box(0, 6.57, side * 18, 37, 0.21, 11.41, pale, 2)
  }
  duct(b, a.at(0, 63, -7), a.at(0, 63, 7), 2.54, steel, 18)
  for (const s of [-1, 1]) a.box(0, 63, s * 7, 3.21, 3.21, 0.26, pale, 2)
  ctx.far(b, 'Мираж · пирс')
  ctx.far(glow, 'Мираж · фонари мола', true)
  const rotor = new Batch(),
    cars = new Batch()
  const n = 24
  const v = (t: number, r: number, z: number): Point => [
    Math.cos((circle * t) / n) * r,
    Math.sin((circle * t) / n) * r,
    z,
  ]
  for (let j = 0; j < n; j++) {
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const t = j + k / 3
        for (const r of [51, 54])
          rotor.beam(v(t, r, s * 2.6), v(t + 1 / 3, r, s * 2.6), 0.18, r === 51 ? rose : pale, 2)
        rotor.beam(v(t, 51, s * 2.6), v(t + 1 / 3, 54, s * 2.6), 0.115, sand)
      }
      rotor.beam(v(j, 2, s * 4.56), v(j, 54, s * 2.6), 0.149, j % 3 ? rose : pale, 2)
      rotor.beam(v(j, 5, s * 4.56), v(j + 1, 51, s * 2.6), 0.062, brass)
    }
    rotor.beam(v(j, 53, -2.65), v(j, 53, 2.65), 0.18, steel)
    rotor.beam(v(j, 4.41, 5), v(j + 1, 4.41, 5), 0.36, pale, 2)
  }
  for (const side of [-1, 1]) {
    for (const z of [-1, 1]) {
      cars.beam([side * 1.87, -1.22, z * 1.81], [0, 0, z * 1.81], 0.102, pale, 2)
      cars.box([side * 1.87, -2.16, z * 1.81], 0.14, 2.34, 0.14, brass, 2)
    }
    cars.box([0, -2.01, side * 1.74], 3.6, 1.8, 0.12, 0x9a5451, 20)
  }
  cars.box([0, -1.17, 0], 4.21, 0.39, 4.05, rose, 2)
  cars.box([0, -3.14, 0], 4.04, 1.15, 3.85, 0xb8434c)
  cars.box([0, -3.65, 0], 4.15, 0.24, 3.91, pale, 2)
  const wheel = visible(rotor).mesh('Мираж · обод', ctx.scene, ctx.city)
  wheel.position.set(-1210, 65.1, 137)
  const cab = visible(cars).mesh('Мираж · кабинки', ctx.scene, ctx.city)
  const buckets = [cab, ...Array.from({ length: n - 1 }, () => cab.createInstance('гондола'))]
  const finishCabins = gondolaFinish(cab)
  let detailed = false
  return (x: number, z: number, t: number, quality = 0) => {
    const distance2 = (x + 1210) ** 2 + (z - 137) ** 2
    const show = distance2 < 810 ** 2
    // Reuse the original animated instances. The hysteresis avoids buffer
    // swaps while idling exactly at the high-detail threshold.
    detailed = quality >= 2 && distance2 < (detailed ? 228 : 188) ** 2
    finishCabins(detailed)
    wheel.setEnabled(show)
    if (cab.isEnabled() !== show) for (const m of buckets) m.setEnabled(show)
    if (!show) return
    wheel.rotation.z = (t * circle) / 113
    buckets.forEach((m, i) => {
      const a = wheel.rotation.z + (circle * i) / n
      m.position.set(-1210 + 53 * Math.cos(a), 65.1 + 53 * Math.sin(a), 137)
      m.rotation.z = 0.011 * Math.sin(1.26 * t + i)
    })
  }
}
export function mirage(ctx: Landscape) {
  boulevard(ctx)
  return pier(ctx)
}
