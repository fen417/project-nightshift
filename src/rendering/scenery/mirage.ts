import { sign } from '../cityAtlas'
import { offset } from '../../../shared/roads'
import { mirageCrown } from './streetLandmarks'
import { Batch, type Point } from '../geometry'
import { Print } from '../prints'
import { gondolaFinish } from './pierGondola'
import { Front } from '../frontage'
import { resortLots, resortShell } from './coastalResort'
import { galleryReveal, galleryRoom } from './facadeGallery'
import { pier as promenadePier } from '../../../shared/miragePier'
import { landing, pierDressing, seaWall } from './coastalPromenade'
import { base, brass, bulb, circle, duct, night, plaque, steel, visible, type Landscape } from './kit'

const rose = 0xff476d,
  peach = 0xffba73,
  aqua = 0x58e3e0,
  sand = 0xe3bf9a,
  pale = 0xffd8a4
const colors = [0xe38277, 0x87b6b4, 0xe5ae76, 0xc698a9]
const hotelLights = [0xffcf9b, 0xe4dcc5, 0xffd7a5, 0xf4ccb0]

function marquee(a: Front, ink: number) {
  for (let i = -12; i < 12; i++) {
    const p = (j: number, y: number, r = 0) => a.at(j, y, -4.8 - r + 2.66 * (j / 12) ** 2)
    const face = (y: number, h: number, c: number, lit = 0) =>
      a.b.quad(p(i, y), p(i + 1, y), p(i + 1, y + h), p(i, y + h), c, lit)
    face(5.5, 2.55, 0x8b4347)
    a.b.quad(p(i, 5.5), p(i + 1, 5.5), a.at(i + 1, 5.5, 0.16), a.at(i, 5.5, 0.16), sand)
    a.b.quad(p(i, 8.05), p(i + 1, 8.05), a.at(i + 1, 8.05, 0.16), a.at(i, 8.05, 0.16), brass)
    // Realistic enamel fascia: keep one illuminated edge, with separate
    // bronze ribs across a broad dark face, instead of five neon tubes.
    for (const [y, k, c] of [
      [5.61, 2, pale],
      [6.64, 0, ink],
      [7.72, 0, brass],
    ])
      a.b.beam(p(i, y, 0.087), p(i + 1, y, 0.087), 0.106, c, k)
    if (!(i % 2)) a.box(i, 5.39, -1.62, 0.19, 0.08, 0.19, pale, 2)
  }
  for (const s of [-1, 1]) a.box(12 * s, 6.76, -1, 0.22, 2.55, 2.3, sand)
}
export function mirageHotel(a: Front, lot: (typeof resortLots)[number]) {
  const { id: index, width: w, height: tall, main } = lot
  const ink = colors[index % 4],
    color = [0xcea386, 0xe7cbb4, 0xebbd94, 0xd5b7ab][index % 4]
  const half = w / 2
  resortShell(a, lot, color, ink)
  // Back wall and upper fascia stay exactly inside the old podium.
  // Remove the solid blocking mass from the two occupied shop recesses.
  a.box(0, 5.24, 5.0, w, 11.04, 5.2, color)
  a.box(0, 8.3, 1.2, w, 4.92, 2.4, color)
  a.box(0, 2.92, 1.2, (main ? 5.8 : 4.52) * 2, 5.84, 2.4, color)
  for (const side of [-1, 1]) {
    const x = side * (half - 2)
    a.box(x, 5.24, 0, 3.87, 10.48, 2, color)
    a.box(x, 10.54, 0, 4.25, 0.29, 2.36, ink, 2)
    a.box(x, 5.45, -1.05, 0.22, 9.82, 0.1, peach, 2)
    for (const y of [8.2, 8.82, 9.44])
      a.panel(side * (half * 0.5 + 2), y, -0.08, half - 7, 0.16, ink, y === 8.82 ? 2 : 0)
    a.box(half * 0.71 * side, tall + 1, 11, w * 0.25, 2.05, 15, 0x645961)
  }
  for (const side of [-1, 1]) {
    const inner = main ? 5.81 : 4.52
    const pane = half - inner - 4
    const x = side * (inner + pane * 0.5)
    galleryRoom(a, 'mirage', x, pane, 4.7, 2.28, index * 13 + side + 2)
    galleryReveal(a, 'mirage', x, pane, 0.22, 4.48, 0.035, index * 11 + side + 2)
    a.panel(x, 4.96, 0.04, pane, 0.43, 0x8d7967)
    // Furnishing silhouette inside the existing entrance; alternating
    // turquoise lounge benches, raised corner tables, and reception desks.
    for (let j = 0; j < Math.max(1, Math.min(3, Math.round(pane / 4))); j++) {
      const n = Math.max(1, Math.min(3, Math.round(pane / 4))),
        u = x + pane * ((j + 0.5) / n - 0.5)
      if ((index + side + 4) % 3 === 0) {
        a.box(u, 0.61, 1.53, (pane / n) * 0.75, 1.2, 0.56, 0x927255)
        a.box(u, 1.26, 1.44, (pane / n) * 0.79, 0.12, 0.72, 0xb8a187)
      } else {
        a.box(u, 0.31, 1.42, (pane / n) * 0.65, 0.58, 0.8, index % 2 ? 0x687c70 : 0x8b6155)
        a.box(u, 0.84, 1.73, (pane / n) * 0.65, 0.5, 0.18, 0x715f51)
        a.box(u, 0.61, 0.78, 0.72, 0.1, 0.59, 0xa38b70)
        a.box(u, 0.3, 0.78, 0.076, 0.57, 0.076, steel)
      }
    }
    a.panel(x, 5.39, -0.12, pane, 0.095, hotelLights[index % 4], 2)
  }
  if (!main) {
    a.label(0, 2.62, -.14, 9.04, 5.16, 48, 8)
    for(const x of [-4.42,-2.28,-.16,.16,2.28,4.42]){
      a.box(x,2.63,-.225,.135,5.17,.23,brass,88)
      if(Math.abs(x)===.16)a.box(x,1.52,-.41,.058,.81,.17,peach,88)
    }
    for(const y of [.32,3.69,5.16])a.box(0,y,-.235,9,.11,.2,brass,88)
    for(const side of [-1,1]){
      const x=side*3.41
      a.box(x,5.11,-1.27,.027,1.14,.028,brass,88)
      a.box(x,4.43,-1.27,1.27,.27,.58,ink,88)
      a.box(x,4.27,-1.27,1.12,.052,.47,pale,2)
    }
  }
  if (main) {
    for (let j = -2; j <= 2; j++) {
      const h = tall + 4.2 - 3.5 * Math.abs(j)
      a.box(j * 2.31, h / 2, 2, 2.31, h, 4.78, color)
      a.box(j * 2.31, h * 0.5 + 3.9, -0.46, 0.29, h - 8.05, 0.1, j % 2 ? pale : rose, 2)
      a.box(j * 2.31, h, -0.16, 2.29, 0.46, 4.2, brass)
    }
    marquee(a, ink)
    if (index === 8) mirageCrown(a,w,tall)
    plaque(a, 0, 10.46, -0.65, 13.88, 4.26, Print.Pier)
  } else {
    a.box(0, 6.15, -1.23, w - 5, 1.02, 2.9, 0x613d4c)
    for (const h of [5.8, 6.57]) a.box(0, h, -2.71, w - 5, 0.136, 0.116, ink, 2)
    a.box(0, 8.56, -0.647, 10.15, 3.54, 0.224, night)
    plaque(a, 0, 8.56, -0.776, 10, 3.47, index % 2 ? Print.Aurora : Print.Grand)
    for (let i = -1; i <= 1; i++) {
      const y = tall - Math.abs(i) * 1.43
      a.box(i * 3, y * 0.5 + 4, 0.42, 2.9, y - 7, 1.95, color)
      a.box(i * 3, y * 0.5 + 5, -0.62, 0.27, y - 10, 0.11, ink, 2)
    }
  }
}
export function mirageBoulevard({ far, light }: Pick<Landscape, 'far' | 'light'>) {
  for (const lot of resortLots) {
    const { id: i, z, width: w, levels } = lot
    const color = colors[i % 4],
      b = new Batch()
    const a = base(b, -1100, z, Math.PI / 2)
    seaWall(b, i)
    mirageHotel(a, lot)
    for (const side of [-1, 1]) {
      a.box(side * w * 0.31, 0.198, -4.5, 7.72, 0.42, 1.42, 0xcdac94, 0, true)
      a.box(side * w * 0.31, 0.49, -4.5, 7.43, 0.18, 1.24, 0x334530)
      for(let j=-2;j<=2;j++){
        const x=side*w*.31+j*1.38
        const v=offset(a.p,x,-4.5)
        for(const yaw of [0,1.31])sign(b,{...v,yaw:v.yaw+yaw},a.y+1.07,1.98,54+(j+i+2)%2,1.51,9)
      }
    }
    a.box(0, -0.505, -5.17, 60, 1.16, 10.5, 0xae9188, 10)
    const p = { x: -1116, z, yaw: 0 }
    // Narrow warm pools centred under the readable interior, plus a
    // weaker diffuse sign wash. The older broad saturated neon field is gone.
    const warm = hotelLights[i % 4]
    light.spot(p, 20, 39, color, 0.28)
    for (const side of [-1, 1]) {
      const u = side * w * 0.29
      const q = a.at(u, 0, -2.45)
      light.spot({ x: q[0], z: q[2], yaw: a.p.yaw }, w * 0.23, 6.1, warm, 0.55)
      const d = a.at(u, 0, -0.55)
      light.spot({ x: d[0], z: d[2], yaw: a.p.yaw }, w * 0.21, 0.86, 0x716454, 0.08, 0.18)
    }
    light.lamps.add({ ...p, x: -1104 }, 6.82, 26, 0.34, color)
    light.lamps.add({ ...p, x: -1101 }, 3.71, 32, 0.46, warm)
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
  const { x, z, west, east, ramp, width, deckY } = promenadePier
  const a = base(b, x, z, 0, deckY - 0.035)
  a.box(-5, -0.77, 0, 135, 1.45, 59, 0x76605e)
  a.box(-5, -0.08, 0, 136, 0.23, 60, 0xab815c, 10.25)
  landing(b)
  pierDressing(b, glow)
  // The pier used to be a distant silhouette. Bake a pool below each
  // visible lantern and booth, with a separate spill for the wheel canopy.
  const pool = (dx: number, dz: number, w: number, d: number, color: number, power: number, h = 0) => {
    const p = { x: x + dx, z: z + dz, yaw: 0 }
    ctx.light.spot(p, w, d, color, power)
    if (h) ctx.light.lamps.add(p, deckY + h, Math.max(w, d), power * 0.74, color)
  }
  pool(64, 0, 12, 14, 0x73e5eb, 0.56, 6.1)
  for (const dx of [-45, 46]) {
    pool(dx, 0, 15, 12, 0xffd390, 0.41)
    for (const side of [-1, 1]) pool(dx + side * 2.9, 0, 7, 6, 0xffd694, 0.62, 2.41)
  }
  for (const side of [-1, 1]) {
    for (const dx of [-51, -39, 39, 51]) pool(dx, side * 28.86, 13, 15, 0xffc584, 0.89, 4.15)
    for (const dx of [-60, -20, 0, 20, 60]) pool(dx, side * 29, 17, 14, 0xffbf8d, 0.71)
    for (const dx of [-13, 0, 13]) pool(dx, side * 11.9, 17, 19.2, 0xff8c97, 0.56, 6.56)
    for (const dx of [-25, 25]) pool(dx, side * 12.9, 11, 12, 0xff9575, 0.48)
    pool(64, side * 6.95, 7, 7.6, 0xffce88, 0.74, 5.98)
  }
  pool(-71, 0, 12, 41, 0xffb16c, 0.29)
  // The original pier had rails only along its two long sides.
  // Close the three exposed returns, leaving the ramp unobstructed.
  for (const [px, start, end] of [
    [west - x, -width, width],
    [east - x, -width, -ramp],
    [east - x, ramp, width],
  ]) {
    for (const y of [0.82, 1.36])
      a.box(px, y, (start + end) / 2, 0.095, 0.091, end - start, y > 1 ? peach : steel, y > 1 ? 2 : 0)
    const n = Math.ceil((end - start) / 5)
    for (let i = 0; i <= n; i++) {
      const pz = start + ((end - start) * i) / n
      if (px === east - x && Math.abs(pz) === ramp) continue
      a.box(px, 0.71, pz, 0.2, 1.52, 0.22, steel)
      a.box(px, 1.5, pz, 0.235, 0.095, 0.239, brass, 88)
    }
  }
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
      a.box(
        (west + east) / 2 - x,
        y,
        side * width,
        east - west,
        0.091,
        0.095,
        y > 1 ? peach : steel,
        y > 1 ? 2 : 0,
      )
    for (const x of [-1, 1]) {
      duct(b, a.at(x * 25, 0.6, 13 * side), a.at(0, 63, 3.9 * side), 1.35, 0xf2b4af)
      b.beam(a.at(x * 25, 0.6, 14.1 * side), a.at(0, 63, 5.1 * side), 0.124, rose, 2)
      a.box(x * 25, 0.89, 13 * side, 7, 2.25, 6.95, steel, 0, true)
      // Mark both exposed faces of the wheel foundations at bumper height.
      for (const end of [-1, 1]) {
        a.box(x * 25 + end * 3.507, 0.68, 13 * side, 0.034, 0.116, 6.89, 0xffac52, 2)
        a.box(x * 25, 0.68, 13 * side + end * 3.484, 6.997, 0.116, 0.034, 0xffac52, 2)
      }
    }
    a.box(0, 3.52, side * 18, 36, 6.9, 10, 0xcca890, 13, true)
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
          rotor.beam(
            v(t, r, s * 2.6),
            v(t + 1 / 3, r, s * 2.6),
            0.18,
            r === 51 ? 0xc375cc : j % 4 === 0 ? aqua : pale,
            k === 1 ? 28 : 2,
          )
        rotor.beam(v(t, 51, s * 2.6), v(t + 1 / 3, 54, s * 2.6), 0.115, sand)
      }
      rotor.beam(v(j, 2, s * 4.56), v(j, 54, s * 2.6), 0.149, j % 3 ? 0xad62c7 : rose, 2)
      rotor.beam(v(j, 5, s * 4.56), v(j + 1, 51, s * 2.6), 0.062, brass)
    }
    rotor.beam(v(j, 53, -2.65), v(j, 53, 2.65), 0.18, steel)
    rotor.beam(v(j, 4.41, 5), v(j + 1, 4.41, 5), 0.36, pale, 2)
    rotor.beam(v(j, 4.41, -5), v(j + 1, 4.41, -5), 0.36, pale, 2)
    // The cabin sweep reaches radius 49.3 at the zenith. Cross ties stay
    // entirely inside that annulus, with gussets outside the cabin sides.
    rotor.beam(v(j, 47, 2.91), v(j + 1, 47, -2.91), 0.098, brass, 88)
    for (const s of [-1, 1]) rotor.beam(v(j, 47, s * 2.91), v(j + 1 / 3, 51, s * 2.6), 0.126, steel, 88)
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
    detailed = quality >= 1 && distance2 < (quality>=2 ? detailed ? 228 : 188 : detailed ? 176 : 146) ** 2
    finishCabins(detailed ? quality>=2 ? 2 : 1 : 0)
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
  mirageBoulevard(ctx)
  return pier(ctx)
}
