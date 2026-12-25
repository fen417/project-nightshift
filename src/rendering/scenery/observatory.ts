import { addressVista } from './addressVistas'
import { Batch, type Point } from '../geometry'
import type { Front } from '../frontage'
import { Print } from '../prints'
import { ground } from '../../../shared/roads'
import { uplands } from './uplands'
import { trackingRing, accessBridge, controlRoom, domeTrack, ridgeInstruments } from './taigaMechanical'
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
  type Landscape,
} from './kit'

const quartz = 0xa3b2ae,
  mint = 0x67eec0,
  pale = 0xabffdb

function bench(a: Front, r: number, h: number) {
  lathe(a, 0, 0, -24, h - 3, r, r - 6, 0x46505a, 14, 22)
  lathe(a, 0, 0, h - 3, h, r - 6, r - 6, 0x748284, 11, 22)
  lathe(a, 0, 0, h, h + 0.01, r - 6, 0.002, 0x535e61, 0, 22)
  for (let j = 0; j < 22; j++) {
    const v = (i: number, y: number) =>
      a.at((r - 7) * Math.cos((i * circle) / 22), h + y, (r - 7) * Math.sin((i * circle) / 22))
    a.b.beam(v(j, 0), v(j, 1.43), 0.12, rail)
    a.b.beam(v(j, 1.41), v(j + 1, 1.41), 0.077, rail)
    a.b.beam(v(j, 1.43), v(j, 1.89), 0.269, j % 2 ? mint : 0xffb261, 2)
  }
}
function reflector(a: Front) {
  // Paraboloid of revolution, D=112 m, depth=16 m, focal distance=49 m.
  // A rigid back frame follows the very same tilt as the reflector panels.
  const sin = Math.sin(0.85),
    cos = Math.cos(0.85)
  const point = (t: number, r: number, depth: number): Point => {
    const u = r * Math.cos(t * circle),
      v = r * Math.sin(t * circle)
    return a.at(u, 66 + v * cos + depth * sin, v * -sin + depth * cos)
  }
  const rim = (j: number, r: number, s = 0) => point(j / 48, r, (r * r) / 196 + s)
  return { point, rim }
}
function dish(a: Front, halo: Batch) {
  bench(a, 84, 16)
  const b = a.b
  lathe(a, 0, 0, 16, 19, 28, 26, steel)
  lathe(a, 0, 0, 19, 19.48, 26, 25, mint, 2)
  lathe(a, 0, 0, 19, 20, 24, 1, rail)
  for (const side of [-1, 1]) {
    for (const z of [-1, 1]) {
      const foot = a.at(side * 14, 19, z * 13)
      const top = a.at(side * 8, 61, 0)
      duct(b, foot, top, 4.35, 0xc5d4c2, 6)
      b.beam(a.at(side * 17, 20, z * 14), a.at(side * 10, 61, z), 0.27, mint, 2)
      bulb(halo, foot, 16, mint)
    }
    a.box(side * 7.5, 38, 0, 1.15, 39, 3.4, quartz)
    a.box(side * 5, 31, 0, 14.3, 2.32, 4.86, steel)
  }
  duct(b, a.at(-15, 60, 0), a.at(15, 60, 0), 4.25, steel)
  for (let i = 0; i < 6; i++) a.box(-12 + i * 4.8, 18.66, -31, 4.01, 5.16, 6.5, 0x49645d, 11)
  const { point, rim } = reflector(a)
  for (let j = 0; j < 48; j++) {
    for (let i = 0; i < 7; i++) {
      const lo = i * 8 + 0.025,
        hi = i * 8 + 7.93
      const color = [0xabccc2, 0xc3dfd8, 0xcfdbd1, 0xcbd3cf, 0xabc1ba][(j * 3 + 5 * i + i * i) % 5]
      b.quad(rim(j, lo), rim(j + 1, lo), rim(j + 1, hi), rim(j, hi), color, 21)
    }
    b.beam(rim(j, 56, 0.09), rim(j + 1, 56, 0.09), 0.128, pale, 2)
    if (!(j % 4)) {
      b.beam(rim(j, 48, -3.62), point(0, 0, -8), 0.44, rail)
      b.beam(rim(j, 56, -2.55), rim(j + 1, 56, -2.55), 0.34, mint, 2)
      if (!(j % 12)) {
        const beacon = rim(j, 56, 1.3)
        b.box(beacon, 1.1, 1.5, 1.1, 0xff231e, 18)
        bulb(halo, beacon, 8.1, 0xff291b, 26)
        for (const offset of [-2, 2]) b.beam(rim(j + offset, 41), point(0.25 * j, 1.1, 49), 0.33, steel)
      }
    }
  }
  duct(b, point(0, 0, 46), point(0, 0, 51.65), 2.23, 0x506975)
  duct(b, point(0, 0, 49.75), point(0, 0, 50.21), 2.36, mint, 10, 2)
  bulb(halo, point(0, 0, 1), 17, mint)
  const hut = base(b, 175, 1196, Math.PI * 0.34, a.y + 12)
  // The hut straddles the old radial plinth edge. Carry its four corners down to the real grade.
  for (const x of [-17, 17])
    for (const z of [-7, 7]) {
      const q = hut.at(x, 0, z),
        low = ground(q[0], q[2]) - hut.y - 2
      if (low < -7) hut.box(x, (low - 7) / 2, z, 1.05, -7 - low, 1.05, 0x62706e, 11)
    }
  addressVista(hut, 'meridian', 7)
  hut.box(0, 0, 0, 37, 14, 17, steel, 11)
  hut.panel(0, 1.8, -8.61, 33, 2.3, 0x578d83, 20)
  plaque(hut, 0, 6.9, -8.76, 22, 6.05, Print.Observatory)
}
function domePoint(a: Front, x: number, h: number, z: number, r: number) {
  return (j: number, i: number) => {
    const angle = ((j + i * 0.5) * circle) / 16,
      t = (i * Math.PI) / 12
    const w = Math.max(0.005, r * Math.cos(t))
    return a.at(x + w * Math.cos(angle), h + r * 0.88 + r * Math.sin(t), z + w * Math.sin(angle))
  }
}
function dome(a: Front, glow: Batch, x: number, h: number, z: number, r: number) {
  const lat = domePoint(a, x, h, z, r)
  lathe(a, x, z, h, h + r * 0.84, r * 0.95, r * 0.81, rail, 11)
  lathe(a, x, z, h + r * 0.71, h + r * 0.71, r * 0.83, r * 0.91, steel, 88)
  lathe(a, x, z, h + r * 0.71, h + r * 0.77, r * 0.91, r * 0.91, mint, 2)
  lathe(a, x, z, h + r * 0.77, h + r * 0.78, r * 0.91, r * 0.96, steel, 88)
  lathe(a, x, z, h + r * 0.78, h + r * 0.89, r * 0.96, r, steel)
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 6; i++) {
      const p = lat(j, i),
        q = lat(j + 1, i),
        u = lat(j, i + 1),
        v = lat(j + 1, i + 1)
      const tint = [0xd4dbda, 0xa3b5be, 0xb5c5cc, 0xb9bebb, 0x99a6af][(i * 3 + j * j) % 5]
      a.b.quad(p, q, u, u, tint)
      a.b.quad(q, v, u, u, i % 2 ? quartz : 0xc7d5d3)
    }
  towerLight(a, glow, x, h + r * 1.88 + 0.41, z)
}
function truss(ctx: Pick<Landscape, 'detail' | 'far'>) {
  const recipe = (id: string, minTier: 1 | 2 | 3, reach: number, fn: (a: Front) => void) =>
    ctx.detail({
      id: 'uplands-rt112-' + id,
      x: 155,
      z: 1272,
      radius: 87,
      minTier,
      reach,
      build: (b) => fn(base(b, 155, 1272, -2.1)),
    })
  recipe('azimuth', 2, 323, trackingRing)
  recipe('service', 3, 294, accessBridge)
  recipe('back-ring', 1, 461, (a) => {
    const { rim } = reflector(a),
      b = a.b
    for (let j = 0; j < 48; j++)
      for (const r of [16, 32, 48, 56]) {
        b.beam(rim(j, r, -3.62), rim(j + 1, r, -3.62), 0.244, steel)
        b.beam(rim(j, r, 0), rim(j + 1, r, -3.62), 0.168, quartz)
        if (!(j % 4)) b.beam(rim(j, r, 0), rim(j, r, -3.62), 0.173, quartz)
      }
  })
  recipe('panel-spars', 2, 332, (a) => {
    const { rim } = reflector(a),
      b = a.b
    for (let j = 0; j < 48; j++) {
      for (let i = 0; i < 7; i++) {
        const lo = i * 8 + 0.025,
          hi = i * 8 + 7.93
        b.beam(rim(j, lo, 0.14), rim(j, hi, 0.14), 0.091, rail)
        if (!(j % 2)) b.beam(rim(j, lo, -0.5), rim(j, hi, -0.5), 0.35, steel)
      }
      for (const r of [16, 32, 48]) b.beam(rim(j, r, 0.09), rim(j + 1, r, 0.09), 0.128, rail)
    }
  })
  recipe('elevation-drives', 2, 313, (a) => {
    const b = a.b
    for (const k of [-1, 1]) {
      // fixed bearing on the yoke, cable loop to the stationary junction cabinet
      const q = (x: number, h: number, z: number) => a.at(k * x, h, z)
      duct(b, q(14.7, 60, 0), q(16.4, 60, 0), 5.38, 0x657678, 20)
      duct(b, q(16.4, 60, 0), q(16.78, 60, 0), 4.94, 0xa4aca0, 20)
      duct(b, q(16.78, 60, 0), q(17.08, 60, 0), 3.52, 0x56635f, 16)
      for (let i = 0; i < 12; i++) {
        const t = (i * circle) / 12
        duct(
          b,
          q(16.77, 60 + 4.34 * Math.sin(t), 4.34 * Math.cos(t)),
          q(16.95, 60 + 4.34 * Math.sin(t), 4.34 * Math.cos(t)),
          0.17,
          0x484e4b,
          6,
        )
      }
      a.box(k * 11.3, 48.3, 3.75, 4.1, 5.3, 7, 0x61706a, 11)
      a.box(k * 11.3, 44.25, 3.6, 8.5, 0.58, 11.6, 0x53645f, 12)
      for (const z of [-1.7, 0.42, 2.54, 4.66, 6.78, 8.9])
        b.beam(q(15.4, 44.49, z), q(15.4, 45.73, z), 0.061, rail)
      for (const h of [45.1, 45.7]) b.beam(q(15.4, h, -1.7), q(15.4, h, 8.9), 0.073, rail)
      for (const z of [1.5, 2.08, 2.66]) {
        const l = [q(15.1, 56.35, z), q(15.1, 53, z + 1.1), q(13.7, 50.6, z + 1.4), q(13.4, 49.9, z + 1.86)]
        for (let i = 1; i < l.length; i++) duct(b, l[i - 1], l[i], 0.14, 0x394944, 6)
      }
      // Skin below the platform: cantilevers triangulate into the support legs, not the reflector.
      for (const z of [-1.4, 8.4]) b.beam(q(15.2, 44, z), q(8.2, 37, 0.2 * z), 0.22, steel)
    }
  })
  for (const [x, z, yaw, top] of [
    [-259, 1297, 0.16, 26],
    [481, 1251, -0.59, 13],
  ]) {
    ctx.detail({
      id: 'uplands-optics-plant-' + x,
      x,
      z,
      radius: 54,
      minTier: 3,
      reach: 261,
      build(b) {
        const a = base(b, x, z, yaw)
        controlRoom(a, top)
        domeTrack(a, top)
      },
    })
    ctx.detail({
      id: 'uplands-optics-' + x,
      x,
      z,
      radius: 74,
      minTier: 2,
      reach: 286,
      build: (b) => {
        const a = base(b, x, z, yaw),
          r = 25
        const lat = domePoint(a, 2, top, 8, r)
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 16; j++) b.beam(lat(j, i), lat(j, i + 1), 0.048, steel, 88)
        // Retractable sheet panels sit between two guide rails; the feet extend through
        // the faceted outer shell. No disconnected, perfectly circular floating cage.
        const on = (side: number, t: number, clear = 0.45) =>
          a.at(2 + side * 2, top + r * 0.88 + (r + clear) * Math.sin(t), 8 + (r + clear) * Math.cos(t))
        for (let j = 0; j < 20; j++) {
          const t = (j * Math.PI) / 20,
            u = ((j + 1) * Math.PI) / 20
          b.quad(
            on(-0.95, t, 0.16),
            on(0.95, t, 0.16),
            on(0.95, u, 0.16),
            on(-0.95, u, 0.16),
            j % 6 === 0 ? 0x7b8987 : 0x98a49e,
            21,
          )
          for (const side of [-1, 1]) {
            b.beam(on(side, t), on(side, u), 0.22, steel)
            if (!(j % 3)) b.beam(on(side, t, -1.1), on(side, t), 0.18, rail)
          }
        }
        // Existing low-slung service row: individual deep window hoods and grounded rainwater pipes.
        for (const side of [-1, 1]) {
          const xx = side * 25.7
          duct(b, a.at(xx, top + 0.15, -36.83), a.at(xx, top + 8.22, -36.83), 0.16, rail, 7)
          duct(b, a.at(xx, top + 0.2, -36.83), a.at(xx, top + 0.13, -37.51), 0.16, rail, 7)
        }
        for (let j = -4; j <= 4; j++) {
          const xx = j * 5
          a.box(xx, top + 6.25, -36.93, 4.98, 0.2, 0.88, 0x60706c)
          a.box(xx, top + 4.55, -36.73, 0.12, 2.96, 0.19, steel)
        }
      },
    })
  }
}

export function observatory(ctx: Pick<Landscape, 'detail' | 'far' | 'canopy'>) {
  uplands(ctx)
  ridgeInstruments(ctx)
  truss(ctx)
  const core = new Batch(),
    halo = new Batch()
  dish(base(core, 155, 1272, -2.1), halo)
  ctx.far(core, 'Радиогора · антенна РТ-112', false, 880)
  for (const [x, z, dir, top] of [
    [-259, 1297, 0.16, 26],
    [481, 1251, -0.59, 13],
  ]) {
    const b = new Batch(),
      a = base(b, x, z, dir)
    bench(a, 73, top)
    dome(a, halo, 2, top, 8, 25)
    dome(a, halo, -39, top, 4, 11.5)
    dome(a, halo, 39, top, 5, 8.3)
    a.box(0, top + 4, -29, 53, 8.2, 15, 0x7c909c, 11)
    for (let j = -4; j <= 4; j++)
      a.panel(j * 5, top + 4.55, -36.6, 4.72, 2.9, j % 3 ? 0x69ac9e : 0xd79953, 20)
    plaque(a, 0, top + 10, -36.76, 16.5, 4.7, Print.Observatory)
    for (const side of [-1, 1]) {
      const u = 44 * side
      for (const v of [-1, 1]) b.beam(a.at(u + v * 2.55, top, -24), a.at(u, top + 39, -24), 0.4, rail)
      for (let i = 0; i < 8; i++)
        a.box(u, top + 4 + i * 4.7, -24, 5 - i * 0.49, 0.46, 0.82, i % 2 ? night : quartz)
      towerLight(a, halo, u, top + 39, -24)
    }
    ctx.far(b, 'Радиогора · станция слежения')
  }
  ctx.far(halo, 'Радиогора · маяки', true, 765)
}
