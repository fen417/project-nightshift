import type { Front } from '../frontage'
import { Batch } from '../geometry'
import { Print } from '../prints'
import { platform, sawtooth, tankFarm } from './freightYards'
import { vault } from './glassHalls'
import { base, duct, night, rail, steel, type Landscape } from './kit'
import { apronHeight } from './vectorConcourse'

const honey = 0xffbc5a,
  lamp = 0x8fe5ff,
  white = 0xd8d7d1

/** One plane halfway out of the open bay and one on the freight stand.
 * The western runway and the parallel taxiway stay clear. */
export const apronParking = [
  { x: 1611, z: 615, yaw: -Math.PI / 2 },
  { x: 1618, z: -588, yaw: Math.PI / 2 },
]

function service(a: Front, x: number, z: number, trailers: number) {
  const wheel = (p: number, t: number) => {
    for (const s of [-1, 1]) {
      const c = t + s * 0.96
      duct(a.b, a.at(p, 0.41, c - 0.14), a.at(p, 0.41, c + 0.14), 0.41, night, 7)
      a.box(p, 0.4, c, 0.36, 0.38, 0.24, steel)
    }
  }
  for (const dir of [-1, 1]) wheel(x + dir * 1.51, z)
  a.box(x, 0.92, z, 5, 0.98, 1.92, 0xdd9532)
  a.box(x - 0.87, 1.94, z, 2.21, 1.11, 1.81, 0x355570, 20)
  a.box(x - 0.87, 2.57, z, 2.41, 0.18, 2, white)
  a.box(x, 2.81, z, 0.28, 0.36, 0.3, honey, 2)
  a.box(x + 1.32, 1.68, z, 1.75, 0.6, 1.88, white)
  for (let i = 0; i < trailers; i++) {
    const p = x + i * 4.78 + 5
    wheel(p, z)
    a.box(p - 1.46, 0.52, z, 3.25, 0.18, 0.26, steel)
    a.box(p, 0.83, z, 4.19, 0.19, 2.02, rail)
    a.box(p, 1.72, z, 3.61, 1.68, 1.78, i % 2 ? 0x5f7c8e : 0xa5a296, 11)
    a.panel(p, 1.88, z - 0.92, 3.52, 0.21, 0x326389)
  }
}

function bay(a: Front) {
  // Recess the rear wall by a full aircraft length. No dark card over the opening.
  const w = 78,
    d = 58
  a.box(0, 10.3, d, w, 20.6, 0.91, 0x344459, 11)
  a.box(0, 20.18, d / 2, w, 0.84, d, steel)
  a.box(0, 18.6, 0, w, 3.5, 1.1, 0x233454, 11)
  vault(a, 0, 0, d, w, 20.6, 11.6, false, lamp)
  for (const s of [-1, 1]) {
    a.box(s * 38.6, 10.3, d / 2, 0.84, 20.6, d, 0x636f81, 11)
    for (let i = 0; i < 5; i++) {
      const x = s * (36.75 - i * 2.18)
      a.box(x, 8.37, i * 0.39, 4.23, 16.72, 0.33, i % 2 ? white : rail, 11)
      a.panel(x, 9, i * 0.39 - 0.21, 4.19, 2.21, 0x40729a, 20)
      a.panel(x, 2.18, i * 0.39 - 0.21, 4.19, 0.93, 0xea913b)
    }
    for (let i = 0; i < 6; i++) {
      const z = 3 + i * 10
      a.box(s * 37.76, 10, z, 1.23, 20, 0.72, steel)
      a.box(s * 38.84, 11, z, 1.07, 18, 0.82, white)
      a.box(s * 38.84, 14, z, 1.11, 0.29, 7.74, lamp, 2)
      a.box(s * 13, 19.63, z, 13, 0.18, 0.64, lamp, 2)
    }
    a.box(s * 22.65, 8.72, 0.72, 0.5, 16.6, 0.49, honey, 2)
    a.box(s * 23, 0.054, 9.96, 0.28, 0.04, 69.5, 0xeab14e)
    a.box(s * 26, 18.7, -0.51, 23, 0.26, 0.25, lamp, 2)
  }
  a.label(0, 23.08, -0.45, 16.54, 7.79, Print.Vector)
  a.box(0, 0.051, 16.51, 0.32, 0.047, 81, 0xf0ae38)
  service(a, 19, -13, 3)
  service(a, -32, -18, 1)
}

function cargo(a: Front) {
  a.box(0, 6.72, 22, 94, 13.44, 40, 0x667381, 11)
  sawtooth(a, 8, 94, 2, 40, 13.44, lamp)
  a.box(0, 10.32, 22, 94.48, 3.69, 40.67, 0xa19a8c, 20)
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * 9.26
    platform(a, x, 1.9, i % 4 ? honey : lamp, i % 4 === 0)
    a.box(x, 6.64, -1.1, 9.18, 0.45, 6.57, steel)
    a.panel(x, 6.64, -4.43, 9.18, 0.26, lamp, 2)
    a.box(x - 4.5, 0.044, -21, 0.19, 0.04, 38.8, white)
    if (i < 2 || i === 8) a.box(x, 1.59, -17, 6.87, 3.18, 12.45, i % 2 ? 0xab7249 : 0x607584, 11)
  }
  a.box(0, 18.19, 26, 29, 13.87, 17, 0x385276, 1)
  a.box(0, 25.18, 26, 30, 0.29, 18, honey, 2)
  a.label(0, 10.84, 1.46, 11.93, 5.81, Print.Customs)
  service(a, -18, -31, 3)
  service(a, 8, -35, 2)
}

// Service traffic has its own painted lane and holding areas on the apron.
// Use a single quad per marking, with a gap at the aircraft crossing.
function serviceLane(b: Batch, x: number, z: number) {
  const stripe = (u: number, v: number, w: number, d: number, color: number, skew = 0, height = 0.087) => {
    const y = apronHeight + height
    const l = x + u - w / 2,
      r = l + w,
      near = z + v - d / 2,
      far = near + d
    b.quad([l, y, near], [r, y, near + skew], [r, y, far + skew], [l, y, far], color)
  }
  stripe(0, 0, 8.6, 306, 0x313843, 0, 0.032)
  for (const side of [-1, 1]) {
    stripe(side * 3.87, 0, 0.32, 306, white)
    stripe(0, side * 27, 7.44, 0.6, honey)
    stripe(0, side * 28.24, 7.44, 0.3, honey)
    for (let j = 0; j < 15; j++) stripe(0, side * (32 + 8 * j), 0.3, 4.2, white)
    const at = side * 66
    stripe(10.8, at, 10.8, 28, 0x414653, 0, 0.03)
    stripe(5.56, at, 0.32, 28, honey)
    stripe(16.05, at, 0.32, 28, honey)
    for (const sign of [-1, 1]) stripe(10.8, at + sign * 14, 10.8, 0.38, honey)
    for (let j = -3; j <= 3; j++) stripe(10.8, at + 3.2 * j - 3, 10, 0.5, honey, 6)
  }
}

export function apronBuildings(ctx: Pick<Landscape, 'far' | 'light'>) {
  const north = new Batch(),
    south = new Batch()
  const at = (b: Batch, x: number, z: number) => base(b, x, z, Math.PI / 2, apronHeight)
  bay(at(north, 1606, 615))
  cargo(at(south, 1649, -588))
  serviceLane(north, 1577, 615)
  serviceLane(south, 1587, -588)
  for (const [x, z] of [
    [1608, 749],
    [1614, 507],
    [1624, -714],
    [1609, -451],
  ]) {
    const b = z > 0 ? north : south
    if (z === 507 || z === -451) {
      service(at(b, x - 20, z), -9, 0, 3)
      at(b, x - 20, z).box(0, 0.05, 0, 28, 0.05, 6, 0x444e5c)
    } else {
      const a = at(b, x, z)
      tankFarm(a, 0xb2bbc3, lamp, 1)
      tankFarm(at(b, x, z - 32), 0x83919d, honey, 0)
      service(a, -8, -11, 1)
    }
  }
  for (const z of [-680, -588, -460, 540, 615, 713]) {
    const p = { x: z < 0 ? 1622 : 1598, z, yaw: Math.PI / 2 }
    ctx.light.spot(p, 32, 24, lamp, 0.49)
    ctx.light.lamps.add(p, apronHeight + 10, 24, 0.43, lamp)
  }
  // Keep the gap between the taxiway (x=1501) and the road for low apron
  // equipment only. Long openings still frame the moving jet on both passes.
  for (const z of [-715, -534, -337, -101, 247, 416, 665]) {
    const b = z > 0 ? north : south
    const a = base(b, 1523, z, -Math.PI / 2, apronHeight)
    a.box(0, 0.045, 0, 36, 0.04, 11, 0x424e5e)
    service(a, -10, 1.56, 2)
    for (const s of [-1, 1]) {
      a.box(16 * s, 0.085, 0, 0.22, 0.034, 11, 0xdaa047)
      a.box(16 * s, 0.68, -4, 0.48, 1.27, 0.49, 0x657073)
      a.box(16 * s, 1.37, -4, 0.46, 0.25, 0.48, honey, 2)
    }
  }
  ctx.far(north, 'Вектор · Ремонтный ангар', false, 530)
  ctx.far(south, 'Вектор · Грузовая стоянка', false, 530)
}
