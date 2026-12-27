import { pier, promenade } from '../../../shared/miragePier'
import { alleyMouth } from '../../../shared/serviceAlleys'
import { furnitureLine } from '../../../shared/sidewalks'
import { Batch, pt, type Point } from '../geometry'
import { Front } from '../frontage'
import type { GroundLight } from '../groundLight'
import { clearance } from '../streetscape'
import { cityLink, crossing, angle, ground, offset, roads } from '../../../shared/roads'
import { brass, bulb, circle, night, rail, steel } from './kit'
import { facilityAt, yardAt } from '../../../shared/curbs'
import { sculptFir, sculptPalm } from './vergeVegetation'
import { palmBark, strapBlade, palmStub } from './foliageFinish'
import type { AddPalm } from './palmRemaster'
import { noteCanopy } from './canopySites'
import { pineAllowed } from './uplands'
import { terrainRock } from './terrainFinish'

function palm(a: Front, i: number) {
  const h = 9.6 + Math.sin(i * 1.76) * 1.95
  const lean = 0.84 * Math.sin(i * 0.273)
  a.b.beam(a.at(0, 0, 0), a.at(0.28 * lean, h * 0.61, 0), 0.38, 0x896047, palmBark)
  a.b.beam(a.at(0.28 * lean, h * 0.61, 0), a.at(lean, h, 0), 0.285, 0x9e6b46, palmBark)
  a.box(lean, h - 0.51, 0, 0.85, 1.46, 0.91, 0x735436, palmStub)
  for (let j = 0; j < 13; j++) {
    const t = (j * circle) / 13 + i * 0.79
    const length = 2.9 + 0.91 * Math.sin(j * 31.77 + i * 0.12)
    const high = j % 3 === 1 ? 2.7 : 1.2
    const p = (d: number, x: number, y: number) =>
      a.at(
        lean + d * length * Math.cos(t) - x * Math.sin(t),
        h + y,
        d * length * Math.sin(t) + x * Math.cos(t),
      )
    const spine = [
      [0.01, 0.033, 0],
      [0.29, 0.37, high * 0.88],
      [0.67, 0.436, high],
      [1.07, 0.009, high - 2.4],
    ]
    for (let k = 1; k < spine.length; k++) {
      const [u, w, y] = spine[k - 1],
        [v, r, z] = spine[k]
      a.b.quad(p(u, -w, y), p(u, w, y), p(v, r, z), p(v, -r, z), [0x586f33, 0x94a14f, 0x374e28][(j + k) % 3], strapBlade, 1, v - u, 0, u)
    }
  }
}
function fir(a: Front, h: number, t: number) {
  noteCanopy(a.b,{foot:a.at(0,0,0),height:h,width:h*.452,species:Math.abs(t)%2|0,yaw:a.p.yaw,solid:true})
  const tint = [0x233e38, 0x213a32, 0x1c3130, 0x385049][t % 4]
  a.b.beam(a.at(0, -2, 0), a.at(0, h * 0.49, 0), 0.163, 0x583e2e)
  for (let k = 0; k < 3; k++) {
    const r = h * (0.226 - 0.04 * k),
      y = h * (0.177 + 0.21 * k)
    const edge = (j: number) =>
      a.at(
        r * Math.sin((circle * j) / 7 + t + k),
        y + (j % 2) * r * 0.224,
        r * Math.cos((circle * j) / 7 + t + k),
      )
    const tip = a.at(0, y + h * (0.51 - 0.049 * k), 0)
    for (let j = 0; j < 7; j++) a.b.quad(edge(j), edge(j + 1), tip, tip, tint, 30)
  }
}
export type VergeLods = { low: Batch, high: Batch }
function alps(a: Front, ri: number, s: number, side: number, lod?: VergeLods) {
  if (ri === 19 && s > 122 && s < 390) return
  const r = roads[ri],
    seed = s + ri * 67 + side * 3
  const z = Math.cos(seed * 0.472)
  const bend = angle(r.at(s + 15).yaw - r.at(s - 15).yaw)
  const uphill = ground(a.p.x, a.p.z) > ground(r.at(s).x, r.at(s).z)
  const conifer = (p: typeof a.p, h: number, seed: number) => {
    // Retain the established silhouettes elsewhere in the mountain range.
    if(lod && ri === 15 && s >= 432 && s <= 1900){
      fir(new Front(lod.low,p),h,seed)
      sculptFir(new Front(lod.high,p),h,seed)
    } else fir(new Front(a.b,p),h,seed)
  }
  if (ri === 15 || ri === 18 || ri === 19) {
    const tree = offset(a.p, side * (7.52 + 3.23 * z), z * 3.6)
    if (s % 12 === 0 && clearance(tree) > 3.31 && pineAllowed(tree))
      conifer(tree, 9 + 4 * Math.sin(seed * 0.1) + z * 3, seed)
    if (!(s % 24)) {
      const p = offset(a.p, side * (26 + z * 8), 6)
      if (clearance(p) > 8 && pineAllowed(p)) {
        conifer(p, 12 + z * 6, seed + 32)
        const q = offset(p, side * 5.31, -7)
        if (clearance(q) > 4.8 && pineAllowed(q)) conifer(q, 15 - z * 6, seed + 45)
      }
    }
  }
  const cut = ri === 21 || uphill || bend * side > 0.085
  if (!cut || ri === 19) return
  const inland = ri === 21
  const wall = (t: number) => {
    const h = 4.1 + Math.cos(t * 0.039 + ri * 2) * 2.93 + Math.sin(t * 0.053) + (inland ? 3.3 : 1.2)
    const shift = 3.8 + Math.cos(t * 1.72) * 0.88
    const p = r.at(t, side * (r.halfWidth + shift))
    const y = ground(p.x, p.z)
    return [
      pt(p, y - 1.6),
      pt(p, y + h * 0.43, side * (1.1 + 0.45 * Math.sin(t))),
      pt(p, y + 0.94 * h, side * 4.45),
      pt(p, y + h * 0.68, side * 9.4),
      pt(p, y - 3, side * 14.4),
    ]
  }
  const from = wall(s),
    to = wall(s + 4)
  for (let j = 0; j < 4; j++) {
    const shades = inland
      ? [0x895640, 0x986953, 0x61443a, 0x684b38]
      : [0x52605f, 0x67726e, 0x364946, 0x414f4e]
    a.b.quad(from[j], to[j], to[j + 1], from[j + 1], shades[j], terrainRock)
  }
}
function lamp(a: Front, halo: Batch, light: GroundLight, side: number, ri: number) {
  const coast = ri === 14,
    steelworks = ri === 17 || ri === 20 || ri === 21
  const chroma = coast ? 0xffc679 : ri === 15 || ri === 18 ? 0xb4ffc3 : steelworks ? 0xff973f : 0xb5dbff
  const y = coast ? 5.72 : steelworks ? 8.8 : 8.34
  const x = coast ? 0 : -side * 2.67
  a.box(0, y / 2, 0, 0.152, y, 0.152, coast ? night : steel)
  if (coast) {
    a.box(0, 0.82, 0, 0.41, 1.64, 0.41, steel)
    for (const z of [-1, 1]) {
      a.b.beam(a.at(0, y, 0), a.at(0, y + 0.34, z * 0.49), 0.084, brass)
      a.b.beam(a.at(0, y + 0.34, z * 0.49), a.at(0, y, z * 1.07), 0.08, brass)
      a.box(0, y - 0.36, z * 1.07, 0.43, 0.57, 0.43, chroma, 2)
      a.box(0, y - 0.08, z * 1.07, 0.72, 0.13, 0.72, night)
      a.box(0, y - 0.72, z * 1.07, 0.34, 0.18, 0.34, brass)
    }
  } else {
    a.b.beam(a.at(0, y - 0.7, 0), a.at(x * 0.61, y, 0), 0.1, rail)
    a.box(x * 0.72, y, 0, 1.96, 0.18, 0.23, rail)
    a.box(x, y - 0.13, 0, 0.9, 0.16, 1.41, steel)
    a.box(x, y - 0.24, 0, 0.84, 0.096, 1.36, chroma, 2)
    if (steelworks)
      for (let i = 1; i <= 3; i++) a.box(0, i * 0.49, 0, 0.19, 0.23, 0.19, i % 2 ? brass : night)
  }
  bulb(halo, a.at(x, y - 0.32, 0), coast ? 2.3 : 3.34, chroma)
  light.lamps.add(offset(a.p, x), a.y + y - 0.31, coast ? 2.6 : 1.55, 0.28, chroma)
  light.spot(offset(a.p, x - side * 3.32), coast ? 13 : 17, 17.43, chroma, coast ? 0.87 : 0.74)
}
export function shoulder(b: Batch, halo: Batch, light: GroundLight, ri: number, s: number, side: number, lod?: VergeLods, remaster?:AddPalm) {
  if (cityLink(ri)) return // Municipal streets use pavement and street lights, not highway barriers.
  // Keep the builder itself mouth-safe, not only the city caller, so each
  // individually reconstructed fixture has the same physical reservation.
  if (alleyMouth(ri,s,side,3)) return
  const road = roads[ri]
  if (s < 34 || s > road.length - 34 || yardAt(ri, s, side, 37) || facilityAt(ri, s, side, 37)) return
  const coast = ri === 14 && s >= pier.first && s <= pier.last,
    runway = ri === 16 && s >= 1600 && s < 3288
  const setback = road.halfWidth + (ri === 14 ? 1.16 : runway ? 2.34 : 3.4)
  const p = road.at(s, side * setback)
  // The diverging approach on an oblique T can meet a guardrail even
  // past the centre-line exclusion radius. Check both ends of each panel.
  if (
    crossing(p, 26) &&
    (clearance(p) < 0.84 || clearance(road.at(s + 4, side * setback)) < 0.84)
  )
    return
  const a = new Front(b, p)
  if (runway) {
    if (s % 12) return
    const ink = side > 0 ? 0x9462ff : 0xffac38
    a.box(0, 0.24, 0, 0.46, 0.34, 0.43, steel)
    a.box(0, 0.49, 0, 0.36, 0.27, 0.33, ink, 28)
    bulb(halo, a.at(0, 0.53, 0), 1.62, ink)
    light.spot(offset(p, -side * 1.5), 6.4, 6.45, ink, 0.91)
    light.lamps.add(p, a.y + 0.58, 0.6, 0.33, ink)
    return
  }
  if (ri === 14) {
    if (promenade(ri, s, side)) {
      if (s > pier.opening && s < pier.resume) return
      const railPost = offset(p, side * 5.13)
      const f = new Front(b, railPost)
      f.box(0, 0.72, 0, 0.7, 1.46, 0.7, 0xc8a88e)
      f.box(0, 0.212, 0, 0.814, 0.218, 0.814, 0x967c62)
      f.box(0, 1.344, 0, 0.776, 0.076, 0.776, 0x756454)
      f.box(0, 1.48, 0, 0.84, 0.12, 0.84, brass, 88)
      f.box(0.356, 0.72, 0, 0.04, 0.832, 0.349, 0x4e443c, 88)
      f.box(0.358, 0.72, 0, 0.045, 0.64, 0.23, 0xffb34c, 2)
      if (s === pier.first || s === pier.last) {
        // The stone posts sit 91 cm inboard of the outer brass rail.
        // Return the cap to the pillar instead of leaving a slot between them.
        f.box(-0.65, 0.132, 0, 0.721, 0.34, 0.152, 0x957866)
        f.box(-0.65, 0.47, 0, 0.721, 0.036, 0.036, 0x625856, 88)
        f.box(-0.65, 0.69, 0, 0.721, 0.07, 0.084, 0xb99357, 88)
      }
      const next = road.at(s + 4, side * (road.halfWidth + 6.29))
      const y1 = ground(next.x, next.z)
      if (s !== pier.opening && s < pier.last) {
        const dx = next.x - railPost.x,
          dz = next.z - railPost.z
        // Continuous stone plinth under the open promenade railing.
        b.box(
          [(railPost.x + next.x) / 2, (y1 + f.y) / 2 + 0.26, (railPost.z + next.z) / 2],
          0.29,
          0.46,
          Math.hypot(dx, dz),
          0x967c62,
          0,
          Math.atan2(dx, dz),
          true,
        )
        const baluster = (u: number, y: number): Point => [
          railPost.x + (next.x - railPost.x) * u,
          f.y + (y1 - f.y) * u + y,
          railPost.z + (next.z - railPost.z) * u,
        ]
        for (const y of [0.414, 1.12, 1.24])
          b.beam(f.at(0, y, 0), pt(next, y1 + y), y === 1.12 ? 0.026 : 0.073, y === 1.24 ? brass : steel, 88)
        for (let j = 2; j < 15; j++) {
          const t = j / 16
          b.beam(baluster(t, 0.418), baluster(t, 1.24), j % 4 ? 0.026 : 0.046, steel, 88)
        }
      }
    } else if (s % 20 === 0) {
      const tree = offset(p, side * (coast ? 3.86 : 6.14))
      if ((tree.x > -1140 || tree.z > 730) && clearance(tree) > 3.3) {
        const f = new Front(b, tree)
        f.box(0, 0.443, 0, 2.51, 0.8, 3.5, 0xc8aba2, 0, true)
        f.box(0, 0.87, 0, 2.22, 0.21, 3.27, 0x364c2a)
        const seed=s+side
        remaster?.({foot:f.at(0,0,0),height:9.6+Math.sin(seed*1.76)*1.95,crown:.96+Math.sin(seed*.183)*.10,seed,yaw:f.p.yaw})
        if(lod && coast){
          palm(new Front(lod.low,tree),s+side)
          sculptPalm(new Front(lod.high,tree),s+side)
        } else palm(f,s+side)
        light.spot(tree, 6.6, 7.4, 0xffb734, 0.55)
      }
    }
    if ((s % 24 === 0 && side < 0) || (s % 48 === 12 && side > 0)) lamp(new Front(b,offset(p,side*furnitureLine(ri,s,side))), halo, light, side, ri)
    return
  }
  const works = ri === 17 || ri === 20 || ri === 21
  if (ri !== 16 && ri !== 17 && ri !== 20) alps(a, ri, s, side, lod)
  if (s % 36 === 0) light.spot(offset(p, -side * 1.05), 4.7, 6.9, works ? 0xff8220 : 0xffad52, 0.39)
  if (s % (works ? 48 : 64) === (side > 0 ? 0 : works ? 24 : 32) && clearance(p) > 0.3)
    lamp(a, halo, light, side, ri)
}
