import { roads } from '../../../shared/roads'
import { Front } from '../frontage'
import { Print } from '../prints'
import { duct, night, rail, steel, type Landscape } from './kit'
import { valve } from './worksProcess'

// Local +Z points away from driving surface; these plinths support scenic
// fittings on graded shoulders. No new driveable roads, actors or colliders.
const amber = 0xffcf86,
  zinc = 0x859399,
  oxide = 0x935f49
type Kind =
  | 'shuttle'
  | 'windsock'
  | 'light-shop'
  | 'glide'
  | 'stores'
  | 'weigh'
  | 'separator'
  | 'sampling'
  | 'coils'
  | 'clock'
  | 'water'
type Pocket = { road: 16 | 17 | 20; s: number; side: -1 | 1; kind: Kind }
const vector: Pocket[] = [
  { road: 16, s: 295, side: 1, kind: 'shuttle' },
  { road: 16, s: 744, side: 1, kind: 'windsock' },
  { road: 16, s: 1300, side: -1, kind: 'light-shop' },
  { road: 16, s: 3729, side: 1, kind: 'glide' },
  { road: 16, s: 4570, side: -1, kind: 'stores' },
]
const industry: Pocket[] = [
  { road: 17, s: 376, side: -1, kind: 'weigh' },
  { road: 17, s: 699, side: 1, kind: 'separator' },
  { road: 17, s: 1000, side: -1, kind: 'sampling' },
  { road: 17, s: 2825, side: 1, kind: 'coils' },
  { road: 17, s: 3070, side: -1, kind: 'clock' },
  { road: 20, s: 190, side: -1, kind: 'water' },
]
function yard(a: Front, w: number, d: number) {
  a.box(0, -0.94, 0, w, 2.16, d, 0x68665d)
  for (const s of [-1, 1]) a.box(s * (w / 2 - 0.16), 0.21, 0, 0.3, 0.25, d, 0x8e8d7f)
}
function serviceLight(a: Front, x: number, z: number, height: number, ink: number) {
  const p = (y: number, dz: number) => a.at(x, y, z + dz)
  a.box(x, 0.69, z, 0.71, 1.31, 0.78, 0x6f716c)
  a.box(x, height / 2, z, 0.21, height, 0.21, steel, 88)
  a.b.beam(p(height - 1.4, 0), p(height, -1.37), 0.096, rail, 88)
  a.b.beam(p(height, 0), p(height, -2.28), 0.123, steel, 88)
  a.box(x, height, -2.13 + z, 1.54, 0.29, 0.93, steel, 88)
  a.box(x, height - 0.18, -2.13 + z, 1.39, 0.12, 0.81, ink, 2)
}
function billboard(a: Front, x: number, z: number, id: Print, w: number) {
  for (const s of [-1, 1]) a.box(x + s * w * 0.32, 1.87, z, 0.24, 3.6, 0.25, steel)
  a.box(x, 3.96, z, w + 0.29, 1.95, 0.24, steel)
  a.label(x, 3.96, z - 0.15, w, 1.76, id)
}
function shelter(a: Front, x: number, z: number, w: number, ink: number) {
  a.box(x, 2.34, z + 1.74, w, 4.43, 0.33, ink, 11)
  a.box(x, 4.61, z, w + 0.67, 0.31, 4.62, zinc, 11)
  for (const s of [-1, 1]) {
    a.box(x + s * (w / 2 - 0.14), 2.29, z, 0.2, 4.3, 3.49, ink)
    a.box(x + s * (w / 2 - 0.24), 2.33, z - 1.9, 0.17, 4.42, 0.18, steel)
    a.b.beam(
      a.at(x + s * (w / 2 - 0.24), 3.41, z - 1.9),
      a.at(x + s * (w / 2 - 0.24), 4.39, z - 0.9),
      0.085,
      rail,
    )
  }
  a.box(x, 4.37, z + 0.18, w * 0.47, 0.12, 0.26, amber, 2)
}
function fence(a: Front, x: number, z: number, w: number) {
  for (let i = 0; i <= 4; i++) {
    const xx = x - w / 2 + (w * i) / 4
    a.box(xx, 1.39, z, 0.17, 2.6, 0.18, zinc)
    a.box(xx,.226,z,.318,.289,.329,0x545a61)
    a.box(xx,2.689,z,.227,.11,.232,rail,88)
    if (i === 4) continue
    for(let j=1;j<=5;j++)a.box(xx+j*w/24,1.54,z,.04,1.896,.041,zinc,88)
    for (const y of [0.56, 2.49]) a.box(xx + w / 8, y, z, w / 4, 0.12, 0.12, rail)
    a.b.beam(a.at(xx, 0.65, z), a.at(xx + w / 4, 2.37, z), 0.075, rail)
  }
}
function wing(a: Front, x: number) {
  const p = a.at(x, 0, 0)
  return new Front(a.b, { x: p[0], z: p[2], yaw: a.p.yaw })
}
function airport(a: Front, k: Kind) {
  if (k === 'shuttle') {
    yard(a, 24, 8)
    serviceLight(a, -10.4, 2.66, 7.23, 0x97ccef)
    shelter(a, -3, 0.35, 11, 0x344856)
    billboard(a, 7, 1.38, Print.Airport, 4.3)
    a.box(-3, 0.82, 0.58, 7.7, 0.19, 0.82, 0xa18e74)
    a.box(-3, 1.26, 1.02, 7.7, 0.61, 0.17, 0x738384)
    for (const x of [-5.8, -0.2]) a.box(x, 0.48, 0.58, 0.25, 0.69, 0.48, steel)
    a.panel(-6.84, 2.89, 1.89, 1.74, 1.38, 0xcac0a2)
    a.panel(-6.84, 3.26, 1.83, 1.36, 0.14, 0x395f72)
    // Backlit timetable and cantilever over the taxi pickup bay.
    for (let j = 0; j < 4; j++) a.panel(-6.8, 3.03 - 0.18 * j, 1.79, 1.08 + 0.27 * (j % 2), 0.053, 0x395672)
    a.box(-3, 4.81, 0.32, 11.03, 0.14, 4.01, 0x6387a1, 88)
    for (let j = 0; j < 5; j++) {
      const x = -8 + j * 2.51
      a.b.beam(a.at(x, 4.77, -1.74), a.at(x, 5.68, 0.28), 0.09, rail, 88)
      a.b.beam(a.at(x, 5.68, 0.28), a.at(x, 4.77, 2.34), 0.09, rail, 88)
    }
    a.box(-3, 5.68, 0.28, 10.27, 0.14, 0.14, 0x80c8d9, 2)
    a.box(2.9, 1.34, -0.89, 1.24, 2.52, 0.84, steel, 88)
    a.panel(2.9, 1.84, -1.33, 0.98, 0.73, 0x93bad8, 2)
    a.panel(2.9, 1.11, -1.33, 0.74, 0.16, night)
  } else if (k === 'windsock') {
    yard(a, 15, 8)
    a.box(0, 4.68, 0, 0.25, 9.31, 0.25, zinc)
    const points = [
      [0, 9.28, 0],
      [1.34, 9.29, 0.15],
      [2.68, 9.08, 0.42],
      [3.77, 8.69, 0.71],
      [4.84, 8.18, 1.05],
    ]
    for (let i = 0; i + 1 < points.length; i++) {
      const p = points[i],
        q = points[i + 1],
        r = 0.64 - i * 0.1,
        r2 = r - 0.1
      const v = (t: number[], rad: number, j: number) =>
        a.at(t[0], t[1] + Math.cos((j * Math.PI) / 4) * rad, t[2] + Math.sin((j * Math.PI) / 4) * rad)
      for (let j = 0; j < 8; j++)
        a.b.quad(v(p, r, j), v(q, r2, j), v(q, r2, j + 1), v(p, r, j + 1), i % 2 ? 0xd7cbb5 : 0xc46448)
    }
    a.box(-3, 0.9, 0.2, 2.01, 1.6, 1.54, 0x67818a, 11)
    a.box(-3, 1.76, 0.2, 2.18, 0.17, 1.74, zinc)
    for (const x of [-1, 1]) {
      a.b.beam(a.at(0, 6.18, 0), a.at(x * 4.79, 0.28, 2.41), 0.044, rail, 88)
      a.box(x * 4.79, 0.46, 2.41, 0.85, 0.58, 0.89, 0x98927c)
    }
    a.box(0, 10.02, 0, 0.33, 1.07, 0.33, zinc)
    a.box(0, 10.64, 0, 0.39, 0.28, 0.39, 0xfe3924, 18)
    fence(a, 2.1, 3.43, 8.8)
  } else if (k === 'light-shop') {
    yard(a, 21, 9)
    shelter(a, 0, 1, 11.8, 0x50606c)
    serviceLight(a, -9.18, 2.72, 8.14, 0x98ccf2)
    for (let j = 0; j < 4; j++) {
      const x = -4 + j * 2.53
      a.box(x, 0.96, 0.7, 1.37, 1.51, 1.36, 0x8e9492, 11)
      a.box(x, 1.79, 0.7, 1.44, 0.21, 1.44, rail)
      a.panel(x, 1.2, -0.015, 0.78, 0.38, 0x435457)
    }
    for (const x of [-8, 8]) {
      a.box(x, 0.86, 0, 0.39, 1.46, 0.42, steel)
      a.box(x, 1.7, 0, 0.68, 0.37, 0.68, x < 0 ? 0x608ad6 : 0x83c8a6, 2)
    }
    for (const x of [-4, 0, 4]) {
      a.box(x, 5.01, 1, 2.94, 0.43, 2.47, rail, 88)
      for (let j = 0; j < 6; j++) a.box(x - 1.21 + j * 0.48, 5.27, 1, 0.34, 0.14, 2.43, steel, 88)
    }
  } else if (k === 'glide') {
    yard(a, 24, 9)
    // Two outboard light bars complete the approach pattern. Both are
    // individually grounded because the verge is not flat here.
    for (const side of [-1, 1]) {
      const f = wing(a, side * 28.1)
      f.box(0, -0.65, 0, 2.2, 2.06, 2.28, 0x74706a)
      f.box(0, 1.46, 0, 0.22, 2.19, 0.25, zinc)
      f.box(0, 2.63, 0, 2.53, 0.21, 0.28, rail)
      for (const dx of [-0.87, 0, 0.87]) f.box(dx, 2.86, 0, 0.43, 0.26, 0.32, 0xffc390, 2)
    }
    for (const x of [-8.7, 0, 8.7]) {
      a.box(x, 2.13, 0, 0.3, 4.26, 0.32, zinc)
      a.box(x, 4.18, 0, 4.64, 0.3, 0.39, rail)
      for (const u of [-1.73, -0.59, 0.59, 1.73]) {
        a.box(x + u, 4.53, 0, 0.74, 0.47, 0.52, night)
        a.panel(x + u, 4.53, -0.28, 0.6, 0.33, 0xffd0a1, 2)
      }
      for (const s of [-1, 1]) a.b.beam(a.at(x, 0.28, 0), a.at(x + s * 2.1, 3.99, 0), 0.12, zinc)
    }
    a.box(3.2, 1.11, 2.52, 1.53, 2.1, 1.03, 0x606d76, 11)
    // Elevated glide-path aerial and three stacked transverse modules.
    const x = -4.82
    a.box(x, 0.48, 2.87, 2.01, 0.81, 1.97, zinc)
    for (const s of [-1, 1]) {
      a.box(x + s * 0.63, 6.56, 2.87, 0.16, 12.81, 0.21, steel, 88)
      for (let j = 0; j < 6; j++)
        a.b.beam(
          a.at(x + s * 0.63, 1 + j * 1.99, 2.87),
          a.at(x - s * 0.63, 2.99 + j * 1.99, 2.87),
          0.068,
          rail,
          88,
        )
    }
    for (let j = 0; j < 3; j++) {
      a.box(x, 5.28 + j * 3.67, 2.63, 4.43, 0.51, 0.55, j === 1 ? zinc : 0xbc513c)
      for (const s of [-1, 1]) a.box(x + s * 1.82, 5.53 + j * 3.67, 2.63, 0.44, 0.27, 0.44, 0xff8429, 2)
    }
  } else {
    for (const side of [-1, 1]) {
      const f = wing(a, side * 23.7)
      f.box(0, -0.69, 2.31, 9.17, 1.68, 0.58, 0x666860)
      fence(f, 0, 2.31, 8.64)
    }
    yard(a, 21, 8.8)
    serviceLight(a, 9.54, 2.63, 6.41, 0x92bde1)
    shelter(a, -2.22, 0.22, 9.6, 0x536373)
    fence(a, 6.36, 2.37, 7.11)
    for (const y of [1.05, 2.34]) a.box(-2.22, y, 0.85, 7.65, 0.19, 1.51, rail)
    for (let i = 0; i < 5; i++)
      a.box(-5.12 + i * 1.38, 1.69, 0.85, 1.16, 1.08, 0.96, i % 2 ? 0x877064 : 0x786e54, 11)
  }
}
function works(a: Front, k: Kind) {
  if (k === 'weigh' || k === 'clock') {
    const weigh = k === 'weigh'
    yard(a, 25, 10)
    serviceLight(a, -10.56, 3.47, 7.79, amber)
    shelter(a, -3.4, 0.67, weigh ? 8.8 : 11.2, weigh ? 0x8a7462 : 0x776f68)
    a.box(-3.4, 1.59, -0.91, weigh ? 8.3 : 10.7, 2.67, 0.39, 0x655e53, 23)
    a.box(-3.4, 3.32, -0.89, 7.87, 0.73, 0.29, 0x758079, 20)
    if (weigh) {
      a.box(6.47, 0.31, -0.91, 8.57, 0.35, 4.86, 0x414547, 11)
      for (const s of [-1, 1]) a.box(6.47, 0.54, -0.91 + s * 2.11, 8.57, 0.16, 0.16, 0xb28b53)
      a.box(4.57, 2.34, 1.98, 2.63, 1.0, 0.33, steel)
      a.panel(4.57, 2.34, 1.78, 1.74, 0.36, 0x76b89e, 2)
      a.box(4.57, 1.14, 1.98, 0.22, 1.91, 0.23, steel)
      // Counterweighted lifting barrier, raised partway across the scale.
      a.box(10.19, 1.01, -3.37, 0.77, 1.82, 0.77, oxide, 88)
      for (let j = 0; j < 8; j++) {
        const start = (k: number) => a.at(10.19 - k * 0.61, 1.68 + k * 0.66, -3.37)
        a.b.beam(start(j), start(j + 1), 0.157, j % 2 ? 0xdda857 : steel, 88)
      }
    } else {
      billboard(a, 8, 0, Print.Coke, 4.72)
      const x = -6.16
      duct(a.b, a.at(x, 2.58, -1.14), a.at(x, 2.58, -1.38), 0.7, rail, 12)
      a.panel(x, 2.58, -1.39, 0.97, 0.97, 0xd5caad)
      a.b.beam(a.at(x, 2.58, -1.42), a.at(x + 0.31, 2.78, -1.42), 0.042, night)
      a.b.beam(a.at(x, 2.58, -1.42), a.at(x - 0.26, 2.93, -1.42), 0.042, night)
    }
  } else if (k === 'separator' || k === 'water') {
    const water = k === 'water'
    yard(a, 23, 9)
    serviceLight(a, 9.74, 2.79, 8.47, amber)
    for (const s of [-1, 1]) {
      const x = s * 3.98,
        ink = water ? 0x637a73 : oxide
      a.box(x, 1.15, 0.25, 2.62, 2.52, 2.28, 0x6d6860)
      duct(a.b, a.at(x, 2.74, -2.48), a.at(x, 2.74, 3.57), 0.94, ink, 10)
      for (const z of [-1.7, 1.52]) duct(a.b, a.at(x, 2.74, z), a.at(x, 2.74, z + 0.23), 1.13, rail, 10)
      for (const z of [-2.42, 3.5]) duct(a.b, a.at(x, 2.8, z), a.at(x, 0.36, z), 0.84, ink, 8)
      valve(a, x, 2.74, -3.81)
    }
    if (water) {
      a.box(0, 4.19, 0.25, 13.72, 0.26, 2.21, steel)
      for (let x = -6; x <= 6; x += 3) a.box(x, 4.96, -0.78, 0.12, 1.48, 0.12, zinc)
      a.box(0, 5.64, -0.78, 12.2, 0.118, 0.118, 0xb6904c)
      for (const x of [-6.1, 6.1]) a.box(x, 2.15, 0.25, 0.4, 4.22, 0.47, steel)
    } else {
      for (const x of [-3.98, 3.98]) {
        duct(a.b, a.at(x, 2.81, 0.26), a.at(x, 5.79, 0.26), 0.88, 0x897362, 10)
        duct(a.b, a.at(x, 5.63, 0.26), a.at(x, 5.91, 0.26), 0.99, zinc, 10)
      }
      a.box(0, 5.45, 0.26, 8.12, 0.53, 0.8, 0x655854, 11)
    }
  } else if (k === 'sampling') {
    yard(a, 20, 8)
    serviceLight(a, 8.43, 2.24, 6.85, amber)
    shelter(a, -0.82, 0.36, 10.9, 0x716b60)
    a.box(-0.85, 1.51, 0.94, 7.94, 0.29, 1.69, rail)
    for (const x of [-3.65, 1.95]) a.box(x, 0.81, 0.94, 0.25, 1.41, 1.16, steel)
    for (let i = 0; i < 5; i++) {
      const x = -3.65 + i * 1.39
      a.box(x, 2.03, 0.93, 1.08, 0.75, 0.84, 0x74644c)
      a.box(x, 2.45, 0.93, 1.15, 0.11, 0.93, zinc)
    }
    a.panel(-1.1, 3.31, 1.83, 2.85, 0.84, 0xcdad76)
    for (let j = 0; j < 3; j++) a.panel(-1.27, 3.54 - j * 0.21, 1.8, 1.78 - j * 0.19, 0.065, 0x514d46)
  } else {
    yard(a, 24, 10)
    serviceLight(a, 10.56, 3.65, 8.32, amber)
    for (let j = 0; j < 3; j++) {
      const x = -6 + j * 5.65
      a.box(x, 0.52, 0.27, 3.56, 0.73, 3.97, 0x77614c)
      for (const d of [-1, 1]) a.box(x + d * 1.58, 0.99, 0.27, 0.48, 0.75, 3.96, 0x886c50)
      const p = (r: number, i: number, z: number) =>
        a.at(x + Math.cos((i * Math.PI) / 8) * r, 2.54 + Math.sin((i * Math.PI) / 8) * r, z)
      for (let i = 0; i < 16; i++) {
        a.b.quad(
          p(1.72, i, -1.24),
          p(1.72, i + 1, -1.24),
          p(1.72, i + 1, 1.78),
          p(1.72, i, 1.78),
          j % 2 ? 0x858781 : 0x707a80,
        )
        for (const z of [-1.24, 1.78])
          a.b.quad(p(0.61, i, z), p(1.72, i, z), p(1.72, i + 1, z), p(0.61, i + 1, z), 0x85837e)
        a.b.quad(p(0.61, i, -1.24), p(0.61, i, 1.78), p(0.61, i + 1, 1.78), p(0.61, i + 1, -1.24), steel)
        for (const z of [-0.77, 1.25])
          a.b.quad(
            p(1.77, i, z),
            p(1.77, i + 1, z),
            p(1.77, i + 1, z + 0.11),
            p(1.77, i, z + 0.11),
            0xaf7f41,
            88,
          )
      }
    }
  }
}
export function registerApproachPockets(ctx: Pick<Landscape, 'detail'>, group: 'vector' | 'works') {
  for (const p of group === 'vector' ? vector : industry) {
    const road = roads[p.road],
      pose = road.at(p.s, p.side * (road.halfWidth + 23))
    pose.yaw += (p.side * Math.PI) / 2
    ctx.detail({
      id: group + '-route-' + p.kind,
      x: pose.x,
      z: pose.z,
      radius: p.kind === 'glide' || p.kind === 'stores' ? 31 : 15,
      minTier: 1,
      reach: 240,
      build: (b) => {
        const a = new Front(b, pose)
        if (group === 'vector') airport(a, p.kind)
        else works(a, p.kind)
      },
    })
  }
}
