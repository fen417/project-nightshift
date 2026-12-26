import { factoryReturn } from './depotFacades'
import { addressVista } from './addressVistas'
import { registerFoundryDetail } from './foundryDetail'
import { blastTop } from './worksProcess'
import { pipeBridges } from '../../../shared/shelter'
import { Batch, type Point } from '../geometry'
import type { Front } from '../frontage'
import { Print } from '../prints'
import { offset, roads } from '../../../shared/roads'
import {
  base,
  brass,
  bulb,
  circle,
  duct,
  lathe,
  night,
  plaque,
  rail,
  steel,
  towerLight,
  type Landscape,
} from './kit'

const soot = 0x44393a,
  rust = 0x894737,
  copper = 0xbb633c,
  flame = 0xff811f,
  hot = 0xff4611
function ring(a: Front, x: number, z: number, r: number, h: number) {
  lathe(a, x, z, h - 0.47, h, r, r, steel)
  lathe(a, x, z, h, h + 0.02, r, r - 2.55, rail)
  lathe(a, x, z, h + 1.31, h + 1.43, r, r, brass, 2)
  lathe(a, x, z, h + 0.56, h + 0.66, r, r, brass)
  for (let i = 0; i < 16; i++)
    a.box(
      x + r * Math.cos((i * circle) / 16),
      h + 0.7,
      z + r * Math.sin((i * circle) / 16),
      0.11,
      1.53,
      0.11,
      brass,
    )
}
function cylinder(a: Front, x: number, z: number, h: number, r: number) {
  lathe(a, x, z, -4, h, r, r, soot, 11)
  for (let i = 3; i < h - 2; i += 6) lathe(a, x, z, i, i + 0.28, r + 0.22, r + 0.22, night)
  for (const y of [h - 1, h * 0.49]) ring(a, x, z, r + 1.5, y)
  lathe(a, x, z, h, h + 3, r, 0.01, steel)
  lathe(a, x, z, h + 1, h + 7, 1.21, 1.21, rust)
  for (const side of [-1, 1]) a.box(x + side * 0.56, h / 2, z - r - 0.95, 0.14, h, 0.14, brass)
  for (let y = 1; y < h; y += 1.2) a.box(x, y, z - r - 0.95, 1.23, 0.097, 0.13, brass)
  duct(a.b, a.at(x + r * 0.72, 4, z - r * 0.85), a.at(x + r * 0.72, h - 4, z - r * 0.85), 0.67, copper, 6)
}
function girder(a: Front, x: number, h: number, z: number, w: number) {
  for (const s of [-1, 1]) a.box(x + (w / 2) * s, h * 0.5, z, 0.5, h, 0.76, soot)
  for (let y = 0; y < h - 2; y += 4) {
    a.box(x, y, z, w, 0.39, 0.7, steel)
    for (const s of [-1, 1])
      a.b.beam(a.at(x + (w / 2) * s, y, z), a.at(x - (w / 2) * s, y + 4, z), 0.158, rust)
  }
}
function furnace(ctx: Landscape, p: number) {
  const b = new Batch(),
    glow = new Batch(),
    a = base(b, p, -1319, Math.PI)
  if (p === 230) addressVista(a, 'furnace', 5)
  blastTop(a)
  a.box(0, 21.5, 21, 51, 46, 37, soot, 11)
  a.box(0, 19.2, 1.7, 31, 37, 1, night)
  for (const y of [8.1, 23.47]) {
    a.panel(0, y, 1.11, 23.53, 12.26, hot, 19)
    a.box(0, y - 6.08, -2, 25, 0.68, 7, 0xb64118)
    a.box(0, y - 5.63, -2, 21.7, 0.23, 7, flame, 2)
    for (const side of [-1, 1]) a.box(12.06 * side, y, 0.5, 1.27, 14, 0.67, steel)
    a.box(0, y + 6.71, 0.21, 25, 2.25, 1.43, rust, 11)
    for (let j = -2; j <= 2; j++) a.box(j * 5.25, y + 6.74, -0.51, 0.98, 2.41, 0.11, copper)
    glow.quad(
      a.at(-13, y - 5.8, -1.02),
      a.at(13, y - 5.8, -1.02),
      a.at(13, y + 7.7, -1.02),
      a.at(-13, y + 7.7, -1.02),
      0xffaa30,
      27,
    )
    bulb(glow, a.at(0, y, -2.8), 22, 0xff6614)
  }
  for (const x of [-22, -15, 15, 22]) girder(a, x, 47, -2.5, 4.1)
  for (const y of [3.1, 16, 32, 43]) {
    a.box(0, y, -3.42, 55, 0.67, 5.66, steel)
    const opening = y === 3.1 ? 20.64 : y === 16 ? 22.96 : Infinity
    for (let i = -26; i <= 26; i += 2)
      if (Math.abs(i - opening) > 1.09) a.box(i, y + 1.12, -6.09, 0.12, 1.58, 0.12, brass)
    for (const h of [0.84, 1.81]) {
      const span = (from: number, to: number) =>
        a.box((from + to) / 2, y + h, -6.09, to - from, 0.12, 0.12, brass, h > 1 ? 2 : 0)
      if (Number.isFinite(opening)) {
        span(-27, opening - 1.04)
        span(opening + 1.04, 27)
      } else span(-27, 27)
    }
  }
  plaque(a, 0, 38.73, -3.84, 21.3, 6.09, Print.Mill)
  for (const side of [-1, 1]) {
    cylinder(a, side * 41, 9, side === 1 ? 53 : 64, 12)
    duct(b, a.at(0, 46, 12), a.at(side * 42, 46, 12), 2.39, rust)
  }
  // Dark graded service apron joins the foundry wall to the verge.
  a.box(0, -0.68, -11.33, 106, 1.32, 27.47, 0x514a45)
  const pose = { x: p, z: -1295, yaw: Math.PI / 2 }
  ctx.light.spot(pose, 35, 63, hot, 1.81)
  ctx.light.lamps.add({ ...pose, z: -1317 }, a.y + 5.82, 23, 2.45, flame)
  ctx.far(b, 'Коксохим · литейный двор')
  ctx.far(glow, 'Коксохим · расплав', true)
}
function stack(a: Front, glow: Batch, x: number, z: number, h: number) {
  lathe(a, x, z, -5, 12, 11, 9.2, steel, 11)
  for (let i = 0; i < 8; i++) {
    const lo = 12 + (i * (h - 12)) / 8,
      hi = lo + (h - 12) / 8
    lathe(a, x, z, lo, hi, 8.3 - i * 0.49, 7.81 - i * 0.49, i % 2 ? 0xa23f30 : 0xc5b3a7)
    if (i === 3 || i === 7) ring(a, x, z, 9.32 - i * 0.49, hi - 2.1)
  }
  for (const s of [-1, 1]) towerLight(a, glow, x + s * 4.3, h, z)
  // Crossed, additive plumes break up in the wind in the street shader.
  for (const dx of [-1, 1]) {
    const v = (u: number, t: number): Point =>
      a.at(x + u * (7 + 17 * t) + t * t * 19, h + t * 56, z + dx * u * (7 + 16 * t) + t * t * 7)
    for (let i = 0; i < 6; i++)
      glow.quad(
        v(-1, i / 6),
        v(1, i / 6),
        v(1, (i + 1) / 6),
        v(-1, (i + 1) / 6),
        0x887574,
        29,
        1,
        1 / 6,
        0,
        i / 6,
      )
  }
}
function bridge(ctx: Landscape, s: number) {
  const p = roads[17].at(s)
  const b = new Batch(),
    a = base(b, p.x, p.z, p.yaw)
  for (const side of [-1, 1]) {
    girder(a, side * 15.75, 12.72, 0, 3.46)
    a.box(side * 15.75, 1.07, 0, 4.3, 2.13, 2.8, steel)
    a.box(side * 15.75, -0.59, 0, 4.83, 1.41, 3.51, 0x827469)
    for (let j = -2; j <= 2; j++) a.box(side * 15.75 + j * 0.79, 1.11, -1.42, 0.39, 1.19, 0.11, 0xf5a13a, 2)
    duct(
      b,
      a.at(-43, 11 + side, side * 1.95),
      a.at(43, 11 + side, side * 1.95),
      1.14,
      side > 0 ? copper : rust,
      12,
    )
    for (let x = -36; x <= 36; x += 6)
      duct(b, a.at(x, 11 + side, side * 1.95), a.at(x + 0.39, 11 + side, side * 1.95), 1.26, steel, 10, 88)
    for (const end of [-1, 1]) {
      const x = end * 42.56,
        z = side * 1.95
      duct(b, a.at(x, 11 + side, z), a.at(x, -1.13, z), 1.16, rust, 10, 88)
      duct(b, a.at(x, 4.4, z), a.at(x, 4.94, z), 1.46, rail, 10, 88)
      a.box(x, 0.23, z, 3.16, 2.59, 3.27, 0x786959)
    }
    a.box(0, 8.24, side * 2, 38, 0.69, 0.73, steel)
    for (let x = -18; x < 18; x += 4)
      b.beam(a.at(x, 8.4, side * 2), a.at(x + 2.1, 10.08, side * 2), 0.13, brass)
    a.box(side * 5, 7.79, 0, 0.91, 0.21, 3.46, 0xffc779, 2)
    const lamp = offset(p, side * 5)
    ctx.light.spot(lamp, 12, 18, 0xff9146, 0.95)
    ctx.light.lamps.add(lamp, a.y + 7.8, 3.83, 0.47, 0xffbd65)
  }
  a.box(0, 8.46, 0, 40, 0.31, 5.19, soot)
  ctx.far(b, 'Коксохим · паропровод', false, 385)
}
export function foundry(ctx: Landscape) {
  registerFoundryDetail(ctx)
  for (const x of [230, -193]) furnace(ctx, x)
  for (const s of pipeBridges) bridge(ctx, s)
  for (const [x, z, yaw] of [
    [434, -1170, 0],
    [94, -1162, 0],
    [-344, -1165, 0],
    // Keep the tank battery and the feet of the pipe rack east of road 44.
    [-337, -1389, Math.PI],
    [18, -1400, Math.PI],
    [415, -1385, Math.PI],
  ]) {
    const b = new Batch(),
      glow = new Batch(),
      a = base(b, x, z, yaw)
    stack(a, glow, -49, 56, x > 0 ? 98 : 126)
    stack(a, glow, -9, 43, x > 0 ? 120 : 83)
    for (let j = -2; j <= 2; j++) cylinder(a, j * 26, -17, 43 + j * 6, 10)
    a.box(9, 11, 29, 140, 29, 42, 0x674942, 11)
    const rear = base(b,a.p.x,a.p.z,yaw+Math.PI,a.y)
    factoryReturn(rear,-50,116,25,10,false)
    for(const side of [-1,1]) {
      const end=offset(a.p,9+side*70,29)
      const flank=base(b,end.x,end.z,yaw-side*Math.PI*.5,a.y)
      factoryReturn(flank,0,41,25,4,false)
    }
    for (let j = -5; j < 6; j++) {
      a.panel(j * 11, 20, 7.72, 9.96, 4.2, 0xc66b36, 20)
      for (const side of [-1, 1]) a.box(j * 11, 12, -41 + side * 1.71, 0.42, 27.2, 0.51, steel, 88)
      for (let k = 0; k < 3; k++) a.box(j * 11, 17.81 + k * 3, -41, 0.46, 0.24, 4.41, rail, 88)
    }
    for (let j = 0; j < 3; j++) {
      duct(b, a.at(-74, 19 + j * 3, -41), a.at(74, 19 + j * 3, -41), 1.1, [rust, soot, copper][j])
      for (const side of [-1, 1]) {
        const at = side * (67 + j * 3.1)
        duct(b, a.at(at, 19 + j * 3, -41), a.at(at, 19 + j * 3, 14), 1.11, j === 2 ? copper : rust, 10, 88)
        duct(b, a.at(at, 19 + j * 3, 14), a.at(at, -1.26, 14), 1.12, rust, 10, 88)
        duct(b, a.at(at, 19 + j * 3, -34), a.at(at, 19 + j * 3, -33.47), 1.31, rail, 10, 88)
      }
    }
    ctx.far(b, 'Коксохим · газоочистка', false, 740)
    ctx.far(glow, 'Коксохим · пар', true, 718)
  }
}
