import { type Pose, angle, crossing, ground, offset, random, roads } from '../../../shared/roads'
import { facilityAt, yardAt } from '../../../shared/curbs'
import { type Batch, type Point } from '../geometry'
import { Front } from '../frontage'
import { clearance } from '../streetscape'
import { circle, type Landscape } from './kit'
import { terrainBed } from './taigaTerrain'
import { terrainRock } from './terrainFinish'

// Roadside trees and retaining walls are fixed on a multiple of four metres.
// Put small clusters in the downhill gaps between those trees, never through
// the upslope rock wall, the asphalt or the ventilation/drainage sites.
export function glades(allowed: (p: Pose) => boolean) {
  const stands = new Map<string, { x: number; z: number; places: Pose[]; seed: number }>()
  for (const ri of [15, 19]) {
    const r = roads[ri]
    for (let s = 54; s < r.length - 50; s += 12)
      for (const side of [-1, 1]) {
        if (ri === 19 && s >= 134 && s <= 376) continue
        const p = r.at(s, side * (r.halfWidth + 6.1))
        if (yardAt(ri, s, side, 50) || facilityAt(ri, s, side, 50) || crossing(p, 30) || !allowed(p)) continue
        if (
          (ri === 19 && side === 1 && Math.abs(s - 127) < 15) ||
          (ri === 15 && ((side === 1 && Math.abs(s - 94) < 15) || (side === -1 && Math.abs(s - 4120) < 15)))
        )
          continue
        let open = true
        for (let t = s - 6; t <= s + 6; t += 4) {
          const axis = r.at(t),
            bank = r.at(t, side * (r.halfWidth + 1.16))
          if (
            ri !== 19 &&
            (ground(bank.x, bank.z) > ground(axis.x, axis.z) ||
              angle(r.at(t + 15).yaw - r.at(t - 15).yaw) * side > 0.085)
          ) {
            open = false
            break
          }
          if (t % 12 === 0) {
            const z = Math.cos((t + ri * 67 + side * 3) * 0.472)
            const fir = offset(bank, side * (7.52 + 3.23 * z), z * 3.6)
            if (Math.hypot(fir.x - p.x, fir.z - p.z) < 4.1) open = false
          }
        }
        if (!open || clearance(p) < 5.81) continue
        const section = Math.floor(s / 96)
        const id = 'uplands-fern-' + ri + '-' + section
        let stand = stands.get(id)
        if (!stand) {
          const mid = r.at(Math.min((section + 0.5) * 96, r.length))
          stand = { x: mid.x, z: mid.z, places: [], seed: ri * 947 + section * 37 }
          stands.set(id, stand)
        }
        p.yaw += side * Math.PI * 0.5
        stand.places.push(p)
      }
  }
  return stands
}
function shale(a: Front, seed: number) {
  const r = random(seed)
  const n = 6,
    w = 0.39 + r() * 0.54,
    h = w * (0.47 + r() * 0.81)
  const ring: Point[][] = []
  for (let j = 0; j < n; j++) {
    const t = (j * circle) / n,
      x = Math.cos(t) * w * (0.74 + r() * 0.32),
      z = Math.sin(t) * w * (0.57 + r() * 0.21)
    ring.push([
      a.at(x, -0.27, z),
      a.at(x * 0.92, h * (0.4 + r() * 0.27), z * 0.9),
      a.at(x * 0.61 - 0.07, h * (0.71 + r() * 0.29), z * 0.51),
    ])
  }
  for (let i = 0; i < n; i++) {
    const p = ring[i],
      q = ring[(i + 1) % n]
    a.b.quad(p[0], q[0], q[1], p[1], 0x424b4c, terrainRock)
    a.b.quad(p[1], q[1], q[2], p[2], i % 2 ? 0x667471 : 0x75807b, terrainRock)
    a.b.quad(p[2], q[2], a.at(0.02, h * 0.97, 0), a.at(0.02, h * 0.97, 0), i % 3 ? 0x657263 : 0x748483, terrainRock)
  }
}
const fronds = [0x5d7448, 0x65905d, 0x709354, 0x87a161]
function fern(a: Front, seed: number, small: boolean) {
  const r = random(seed),
    n = small ? 5 : 7
  for (let j = 0; j < n; j++) {
    const t = (j * circle) / n + r() * 0.29,
      l = (small ? 0.32 : 0.51) + r() * 0.38,
      h = l * (0.85 + r() * 0.79)
    const rib = (s: number, v = 0) =>
      a.at(
        l * s * Math.cos(t) - Math.sin(t) * v,
        h * (s * (2.63 - 2 * s)) - 0.04,
        l * s * Math.sin(t) + Math.cos(t) * v,
      )
    const col = fronds[(j + seed) % 4]
    let left = rib(0, -0.014),
      right = rib(0, 0.014)
    for (let step = 1; step <= 4; step++) {
      const s = step / 4
      const end = rib(s, -0.012),
        tip = rib(s, 0.012)
      a.b.quad(left, right, tip, end, col, 30, 0.05, s)
      if (step > 1) {
        const breadth = (1 - s * 0.69) * l * 0.34
        // Arc segments and leaves meet at the same vertices; no detached leaflets.
        for (const side of [-1, 1]) {
          const x = side === 1 ? right : left,
            y = side === 1 ? tip : end
          const lobe = rib(s - 0.062, side * breadth)
          a.b.quad(x, lobe, y, y, col, 30, 0.05, s)
        }
      }
      left = end
      right = tip
    }
  }
}
function rowan(a: Front, seed: number) {
  const r = random(seed),
    h = 1.62 + r() * 1.31
  const trunk = (s: number) => a.at(-0.14 * s, h * s - 0.09, 0.09 * s)
  a.b.beam(trunk(0), trunk(1), 0.041, 0x767364)
  for (let j = 0; j < 6; j++) {
    const t = j * 2.39996,
      s = 0.33 + 0.12 * j,
      w = 0.28 + 0.31 * (1 - s)
    const p = trunk(s),
      q = a.at(w * Math.sin(t) - 0.14 * s, h * (s + 0.14), 0.09 * s + w * Math.cos(t))
    a.b.beam(p, q, 0.023, 0x554c42)
    const angle = (i: number, y: number): Point => [
      q[0] + w * 0.82 * Math.sin((i * circle) / 5),
      q[1] + y,
      q[2] + w * 0.77 * Math.cos((i * circle) / 5),
    ]
    const head: Point = [q[0] + 0.09, q[1] + w * 0.73, q[2]]
    for (let i = 0; i < 5; i++) {
      const m = angle(i, w * 0.21),
        n = angle(i + 1, w * 0.21)
      a.b.quad(m, n, q, q, 0x496044, 30)
      a.b.quad(m, n, head, head, fronds[(seed + i) % 4], 30)
    }
  }
}
function plant(b: Batch, q: Pose, seed: number) {
  const make = (x: number, z: number) => {
    const p = offset(q, x, z)
    return new Front(b, p, terrainBed(p.x, p.z))
  }
  if (seed % 3 === 0) rowan(make(0.81, 0.26), seed)
  else shale(make(0.64, 0.29), seed)
  fern(make(-0.58, -0.06), seed, false)
  if (seed % 2) fern(make(-1.4, 0.33), seed + 641, true)
}
export function roadsideGroundCover(ctx: Pick<Landscape, 'detail'>, allowed: (p: Pose) => boolean) {
  for (const [id, stand] of glades(allowed)) {
    const { x, z, places, seed } = stand
    const radius = Math.ceil(Math.max(...places.map((p) => Math.hypot(x - p.x, z - p.z)))) + 3
    ctx.detail({
      id,
      x,
      z,
      minTier: 3,
      radius,
      reach: 100,
      build(b) {
        for (let i = 0; i < places.length; i++) plant(b, places[i], seed + 17 * i)
      },
    })
  }
}
