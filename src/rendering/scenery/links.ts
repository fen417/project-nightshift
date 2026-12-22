import { Batch, type Point } from '../geometry'
import {
  base,
  brass,
  bulb,
  circle,
  duct,
  lathe,
  night,
  rail,
  steel,
  towerLight,
  visible,
  type Landscape,
} from './kit'
import { clearance } from '../streetscape'
import { ground, offset, random, roads } from '../../../shared/roads'
import { Print } from '../prints'
import { sign } from '../cityAtlas'

function cape(ctx: Landscape) {
  const b = new Batch(),
    glow = new Batch(),
    a = base(b, -1109, 1080, 0.57)
  lathe(a, 0, 0, -26, 9, 91, 41, 0x574e4f, 14, 13)
  lathe(a, 0, 0, 9, 9.5, 42, 0.01, 0x5a5850)
  for (let j = 0; j < 6; j++)
    lathe(a, 0, 0, 9 + j * 6, 15 + j * 6, 7.9 - j * 0.51, 7.39 - j * 0.51, j % 2 ? 0xb74938 : 0xe1ded2)
  lathe(a, 0, 0, 45, 46, 7, 7, night)
  lathe(a, 0, 0, 46, 52, 4.27, 4.27, 0xffcd73, 20)
  for (let j = 0; j < 12; j++)
    a.box(Math.sin((j * circle) / 12) * 4.3, 49, Math.cos((j * circle) / 12) * 4.3, 0.2, 6, 0.2, steel)
  lathe(a, 0, 0, 52, 56, 6, 0.1, 0x783132)
  towerLight(a, glow, 0, 56, 0)
  a.box(15, 12, 0, 15, 6, 12, 0xf2bb7e, 13)
  a.box(15, 15.6, 0, 17, 1.3, 14, 0x973e36)
  bulb(glow, a.at(0, 49, 0), 16, 0xffd690)
  ctx.far(b, 'Семь ветров · маяк')
  ctx.far(glow, 'Семь ветров · фонарь', true)
  const beam = new Batch()
  for (let j = 0; j < 8; j++) {
    const v = (u: number, i: number): Point => [
      Math.cos((i * circle) / 8) * (1.8 + u * 14),
      Math.sin((i * circle) / 8) * (1.8 + u * 8),
      4 + u * 163,
    ]
    beam.quad(v(0, j), v(0, j + 1), v(1, j + 1), v(1, j), 0xffcc81, 31)
  }
  const ray = visible(beam).mesh('Семь ветров · луч маяка', ctx.scene, ctx.lights)
  ray.position.set(...a.at(0, 49, 0))
  return ray
}

function turbines(ctx: Landscape) {
  const b = new Batch(),
    a = base(b, 0, 0, 0, 0)
  for (const [x, z] of [
    [804, 1517],
    [977, 1501],
    [1132, 1486],
    [1292, 1348],
    [1397, 1278],
    [1372, 1564],
  ]) {
    const h = ground(x, z)
    lathe(a, x, z, h - 3, h + 70, 3.7, 1.5, 0xb7bec2, 0, 9)
    a.box(x, h + 70, z, 9, 4.71, 4.24, 0xe4e3e2)
    a.box(x, h + 72.4, z, 0.6, 0.9, 0.6, 0xff312c, 18)
    // The coastal turbines and these blades share the rotating vertex path.
    for (let j = 0; j < 3; j++) {
      const blade = (r: number, w: number): Point => {
        const t = (j * circle) / 3
        return [x - 5.7, h + 70 + r * Math.cos(t) + w * Math.sin(t), z + r * Math.sin(t) - w * Math.cos(t)]
      }
      b.quad(blade(0, -1), blade(9, -1.86), blade(9, 1.86), blade(0, 1), 0xb1bfca, 24, 0, 0, h + 70, z)
      b.quad(
        blade(9, -1.86),
        blade(38, -0.29),
        blade(38, 0.29),
        blade(9, 1.86),
        0xf9efdb,
        24,
        0,
        0,
        h + 70,
        z,
      )
    }
    duct(b, a.at(x - 7, h + 70, z), a.at(x - 4, h + 70, z), 2.3, rail)
  }
  ctx.far(b, 'Высотное шоссе · ветропарк', false, 790)
}

function quarry(ctx: Landscape) {
  const b = new Batch(),
    a = base(b, -912, -952, -0.21)
  for (let i = 0; i < 5; i++) {
    const r = 42 - i * 7
    lathe(a, 0, 0, i * 5, (i + 1) * 5, r + 3, r, 0x8c6241, 14, 11)
    lathe(a, 0, 0, (i + 1) * 5, (i + 1) * 5 + 0.1, r, r - 6, 0xce9861, 0, 11)
  }
  for (const x of [-61, 58]) {
    for (const side of [-1, 1]) {
      a.b.beam(a.at(x + side * 8, 0, 0), a.at(x + side * 3, 32, 0), 0.81, brass)
      for (let i = 0; i < 4; i++)
        a.b.beam(a.at(x + side * (7 - i), 8 * i, 0), a.at(x - side * (6 - i), 8 * (i + 1), 0), 0.18, rail)
    }
    a.box(x, 33, 0, 16, 6, 14, brass, 11)
    a.box(x, 35, 0, 16.3, 1.46, 14.3, 0xffbf5a, 20)
  }
  a.box(0, 29, 0, 151, 2, 5, steel)
  for (let i = -74; i < 75; i += 6) {
    for (const z of [-2.4, 2.4]) {
      b.beam(a.at(i, 28, z), a.at(i + 2.9, 32, z), 0.16, brass)
      b.beam(a.at(i + 2.9, 32, z), a.at(i + 6, 28, z), 0.16, brass)
    }
    if (!(i % 4)) a.box(i, 27.71, 0, 0.46, 0.29, 3.7, 0xff9e33, 2)
  }
  a.box(0, 32, 0, 151, 0.645, 5.1, 0x68392e)
  ctx.far(b, 'Старый карьер · конвейер')
}
function cooling(ctx: Landscape) {
  const b = new Batch(),
    glow = new Batch()
  for (const [x, z] of [
    [926, -899],
    [1048, -729],
    [1004, -1040],
  ]) {
    const a = base(b, x, z)
    const radius = (i: number) => 24 + (i - 7) ** 2 * 0.376
    for (let i = 0; i < 10; i++)
      lathe(a, 0, 0, i * 9, (i + 1) * 9, radius(i), radius(i + 1), 0x9a8d82, 11, 22)
    lathe(a, 0, 0, 90, 92, radius(10) + 1, radius(10) + 1, steel, 0, 22)
    for (const side of [-1, 1]) towerLight(a, glow, side * 26.3, 92, 0)
    for (const side of [-1, 1])
      glow.quad(
        a.at(-24, 90, side * -12),
        a.at(24, 90, side * 12),
        a.at(73, 166, side * 31),
        a.at(-32, 166, side * -31),
        0xbfc4ce,
        29,
      )
  }
  ctx.far(b, 'Литейный тракт · градирни', false, 749)
  ctx.far(glow, 'Литейный тракт · пар', true)
}

function approaches(ctx: Landscape) {
  const pick = random(84279)
  for (const ri of [14, 15, 16, 17, 18, 19, 20, 21]) {
    const road = roads[ri]
    for (let chunk = 0; chunk < road.length; chunk += 480) {
      const b = new Batch()
      const works = [17, 20, 21].includes(ri)
      const coastal = ri === 14
      const mountain = ri === 15 || ri === 18 || ri === 19
      for (let s = chunk + 47; s < Math.min(chunk + 480, road.length - 36); s += 73) {
        if (
          (ri === 16 && s > 1310 && s < 3460) ||
          (ri === 17 && s > 940 && s < 2378) ||
          (ri === 14 && s > 775 && s < 1860)
        )
          continue
        const side = pick() < 0.5 ? 1 : -1
        const p = road.at(s, side * (64 + pick() * 28))
        if (clearance(p) < 35) continue
        if (mountain) {
          // Leave the observatory plateau free of foreground spires.
          if (p.z > 1155 && p.z < 1370 && p.x > -395 && p.x < 613) continue
          const a = base(b, p.x, p.z, p.yaw)
          const r = 18 + pick() * 12
          const h = 12 + pick() * 31
          lathe(a, 0, 0, -9, h * 0.61, r, r * 0.67, 0x393e46, 14, 9)
          lathe(a, 0, 0, h * 0.61, h, r * 0.67, 0.01, 0x3d4f48, 14, 9)
        } else if (works) {
          const a = base(b, p.x, p.z, p.yaw),
            h = 8 + pick() * 15
          a.box(0, h * 0.5 - 3, 0, 36, h + 6, 39, 0x7f5750, 11)
          a.box(0, h - 2, 0, 36.6, 2.7, 39.5, 0xd2682e, 20)
          for (const z of [-11, 8]) a.box(0, h + 0.43, z, 37, 1, 8, 0x433939)
          if (s % 3 === 0) lathe(a, -20, 0, -3, 41, 3.6, 2.4, 0x803d2d)
        } else {
          if (p.x < -1140 || (p.z > 960 && p.x > 1321)) continue
          const h = coastal ? 15 + pick() * 39 : 10 + pick() * 8
          const a = base(b, p.x, p.z, p.yaw)
          a.box(0, h * 0.5 - 3, 0, 34, h + 6, 33, coastal ? 0xbda285 : 0x5e6582, coastal ? 13 : 11)
          a.box(0, h - 1, 0, 34.6, coastal ? 0.61 : 1.76, 33.5, coastal ? 0xff9669 : 0x71add7, 2)
          a.box(0, h + 0.95, 0, 35, 0.78, 34, steel)
          if (!coastal) a.box(0, h + 2, 0, 12, 2, 26, rail)
        }
      }
      if (b.idx.length) ctx.far(b, 'Подъезд · ' + ri, false, 545)
    }
  }
  const signs = new Batch()
  for (const [ri, s, side, id] of [
    [14, 168, -1, Print.Pier],
    [14, 2680, 1, Print.Pier],
    [15, 94, 1, Print.Observatory],
    [15, 4120, -1, Print.Observatory],
    [16, 130, 1, Print.Airport],
    [16, 4730, -1, Print.Airport],
    [17, 130, 1, Print.Mill],
    [17, 3310, -1, Print.Mill],
    [18, 190, 1, Print.Observatory],
    [19, 127, 1, Print.Airport],
    [20, 122, 1, Print.Mill],
    [21, 947, 1, Print.Pier],
  ]) {
    const p = roads[ri].at(s, side * (roads[ri].halfWidth + 8.7))
    if (clearance(p) < 6.2) continue
    if (side < 0) p.yaw += Math.PI
    const a = base(signs, p.x, p.z, p.yaw - 0.48)
    for (const x of [-3, 3]) a.box(x, 3.56, 0, 0.32, 8.9, 0.32, steel)
    a.box(0, 6, 0, 11, 4, 0.49, night)
    sign(signs, offset(a.p, 0, -0.31), a.y + 6, 10.8, id, 3.85)
  }
  ctx.far(signs, 'Указатели направлений')
}
export function connections(ctx: Landscape) {
  turbines(ctx)
  quarry(ctx)
  cooling(ctx)
  approaches(ctx)
  const ray = cape(ctx)
  return (x: number, z: number, t: number) => {
    ray.rotation.y = t * 0.48
    ray.setEnabled(x < -487 && z > 530)
  }
}
