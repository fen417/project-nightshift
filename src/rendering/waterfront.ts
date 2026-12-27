import { terraceRail, roofPlant } from './scenery/cityElevations'
import { furnitureLine } from '../../shared/sidewalks'
import { alleyMouth } from '../../shared/serviceAlleys'
import { crossing, ground, offset, random, roads } from '../../shared/roads'
import { facilityAt, yardAt } from '../../shared/curbs'
import { Front } from './frontage'
import type { GroundLight } from './groundLight'
import { type Batch, type Point, pt } from './geometry'
import { Print } from './prints'
import { freighterEnds } from './scenery/coastalLogistics'

const bronze = 0xb47746,
  ivory = 0xf4d191,
  wine = 0x713346,
  gold = 0xffaa44,
  steel = 0x263639,
  salt = 0xede0ce,
  mint = 0x98ffda

// The mooring pontoons sit at sea level. The bluff and the promenade
// above them are generated from the road spline, not a flat harbour slab.
function yacht(a: Front, i: number) {
  const hull = [0xe3d9bd, 0x568883, 0xdb6851, 0xc2bbb4][i % 4]
  const sections = [
    [-8.7, 1.67, 1.83],
    [-6.4, 2.48, 1.72],
    [1.3, 2.76, 1.67],
    [6.8, 1.54, 1.97],
    [9.2, 0.07, 2.25],
  ]
  const rib = (k: number, s: number, high: boolean) => {
    const [z, w, y] = sections[k]
    return a.at(w * s * (high ? 1 : 0.6), high ? y : -0.35, z)
  }
  for (let k = 1; k < sections.length; k++) {
    a.b.quad(rib(k - 1, -1, true), rib(k - 1, 1, true), rib(k, 1, true), rib(k, -1, true), 0x815738)
    for (const s of [-1, 1]) {
      a.b.quad(rib(k - 1, s, false), rib(k, s, false), rib(k, s, true), rib(k - 1, s, true), hull)
      a.b.beam(rib(k - 1, s, true), rib(k, s, true), 0.054, ivory)
    }
  }
  a.b.quad(rib(0, -1, false), rib(0, 1, false), rib(0, 1, true), rib(0, -1, true), hull)
  a.box(0, 2.08, -1.38, 4.08, 1.06, 7.2, salt)
  a.box(0, 2.97, -1.6, 3.53, 1.28, 5.4, 0x204450, 22)
  a.box(0, 3.67, -1.61, 3.98, 0.22, 5.86, salt)
  a.box(0, 3.79, -1.61, 3.96, 0.06, 5.81, i % 2 ? gold : mint, 2)
  a.box(0, 10, 1.8, 0.19, 17.5, 0.19, ivory)
  a.box(0, 18.56, 1.8, 0.24, 0.24, 0.24, 0xff6134, 2)
  for (const x of [-1, 1]) {
    a.b.beam(a.at(0, 17.94, 1.8), a.at(1.03 * x, 1.83, x * 7.3), 0.039, salt)
    a.box(x * 1.59, 3.89, -3.75, 0.23, 0.25, 0.3, x < 0 ? 0xff2a13 : 0x10ff98, 2)
  }
  a.b.quad(a.at(0, 17, 1.81), a.at(0.11, 16.37, 1.81), a.at(0.21, 15.94, 4.77), a.at(-0.26, 16.3, 3.61), hull)
  if (i % 3 === 0) {
    a.b.quad(a.at(0, 17.72, 1.73), a.at(1.67, 12, -3.1), a.at(1.28, 5.25, -6.14), a.at(0, 5, 1.67), ivory)
    a.b.quad(
      a.at(0, 17.74, 1.78),
      a.at(-0.91, 8.41, 7.23),
      a.at(-0.62, 4.23, 8.4),
      a.at(0.06, 5.16, 2.12),
      0xf38249,
    )
  }
}

export function coast(b: Batch) {
  freighterEnds(b)
  for (let i = 0; i < 12; i++) {
    const z = -74 + i * 28
    const p = { x: -648 + Math.sin(i) * 5, z, yaw: 0.91 + 0.19 * Math.sin(i) }
    yacht(new Front(b, p, -4.9), i)
    if (i % 3 === 0) {
      b.box([-628, -4.37, z + 10], 65, 1.41, 4.5, 0x685049, 0)
      for (let j = 0; j < 7; j++) {
        b.box([-605 - j * 9, -4.18, z + 10], 0.57, 5.14, 0.54, steel)
        b.box([-605 - j * 9, -1.53, z + 10], 0.41, 0.24, 0.43, ivory, 2)
      }
    }
  }
  // The two-colour breakwater and three offshore wind wheels can be
  // seen across the bay. Only the blade vertices turn in the shader.
  for (let i = 0; i < 3; i++) {
    const x = -720 - (i % 2) * 41,
      z = 174 * i - 109,
      y = 50 + i * 7
    b.beam([x, -6, z], [x, y, z], 1.46, 0x8c918c)
    b.box([x + 1, y, z], 6, 3.5, 3.6, salt)
    b.box([x + 2, y + 2, z], 0.63, 0.71, 0.7, 0xff3422, 2)
    for (let j = 0; j < 3; j++) {
      const theta = (j * Math.PI * 2) / 3
      const blade = (r: number, w: number): Point => [
        x + 4.4,
        y + Math.cos(theta) * r + Math.sin(theta) * w,
        z + Math.sin(theta) * r - Math.cos(theta) * w,
      ]
      const part = (r1: number, r2: number, a: number, c: number, color: number) => {
        const u = b.uv.length
        b.quad(blade(r1, -a), blade(r1, a), blade(r2, c), blade(r2, -c), color, 24)
        for (let k = u; k < u + 8; k += 2) {
          b.uv[k] = y
          b.uv[k + 1] = z
        }
      }
      part(0, 7, 0.44, 1.74, salt)
      part(7, 23, 1.74, 0.81, salt)
      part(23, 26, 0.81, 0.61, 0xdd5033)
      part(26, 30, 0.61, 0.14, salt)
    }
  }
  for (let k = 0; k < 19; k++) {
    const z = 378 + k * 6
    b.box([-660 + k * 2, -4, z], 6.1, 4.1, 8, steel)
    if (k % 3 === 0) b.box([-660 + k * 2, -1.8, z], 0.81, 0.39, 0.88, k < 9 ? 0xffba72 : mint, 2)
  }
}

// Fluted columns, stepped balcony edges and the curved copper canopy of a
// small 1930s coastal hotel. The canopy uses the same strip as the terraces.
function terrace(a: Front, j: number) {
  const floors = 4 + (j % 5)
  const pale = [0xc6a688, 0xd19062, 0x977369, 0xd1b497, 0xbd6953][j % 5]
  const trim = j % 3 === 1 ? mint : 0xff8460
  const top = floors * 3.37 + 4.6
  a.box(0, top / 2 - 1.4, 10.22, 19.7, top + 2.8, 18.7, pale, 13)
  for (let k = 0; k < floors; k++) {
    const y = 4.58 + k * 3.37
    const w = 18.74 - k * 0.45
    a.box(0, y, 0.27, w, 0.31, 2.1, pale)
    for(let row=-1;row<=1;row++) {
      const width=(w-.22)/3
      terraceRail(a,row*width,y,-.77,width-.04,j*7+k+row+2,(j+k)%3!==0)
    }
    for (const s of [-1, 1]) {
      a.panel((w * 0.5 - 0.29) * s, y + 0.53, -0.82, 0.36, 0.98, pale)
      if (k % 3 === 0) a.panel(w * 0.305 * s, y + 0.2, -0.84, w * 0.272, 0.085, trim, 2)
    }
  }
  a.box(0, 1.99, 0.76, 17.43, 4.02, 0.51, steel)
  for (const s of [-1, 1]) {
    a.label(5.51 * s, 2.28, 0.44, 6.61, 3.72, j % 2 ? 45 : 42, 8)
    for (const x of [2.05, 8.94]) {
      a.box(s * x, 2.08, -0.1, 0.64, 4.39, 1.53, pale)
      a.panel(s * x, 2.18, -0.88, 0.15, 3.22, bronze)
    }
    a.box(s * 9.59, top * 0.5, 0.52, 0.71, top, 1.13, bronze)
    a.panel(s * 9.62, top * 0.51, -0.08, 0.19, top - 0.2, trim, 2)
  }
  a.label(0, 2.22, 0.46, 3.46, 3.76, 41, 8)
  const curve = (u: number, h: number) =>
    a.at(4 * Math.cos((u * Math.PI) / 12), h, 0.04 - 3.55 * Math.sin((u * Math.PI) / 12))
  for (let k = 0; k < 12; k++) {
    a.b.quad(curve(k, 4.2), curve(k + 1, 4.2), curve(k + 1, 4.84), curve(k, 4.84), wine)
    a.b.beam(curve(k, 4.26), curve(k + 1, 4.26), 0.064, trim, 2)
    a.b.quad(a.at(-0.1, 4.83, 0.06), curve(k, 4.83), curve(k + 1, 4.83), a.at(0.1, 4.83, 0.06), bronze)
  }
  a.box(0, top + 0.21, 10.19, 20.32, 0.48, 19.87, ivory)
  a.box(0, top + 0.53, 10.19, 20.21, 0.13, 19.55, trim, 2)
  roofPlant(a,0,top+.56,11,3.92,j)
  if (j % 2) {
    a.box(0, top + 2.15, 3.4, 13, 3.29, 1.2, wine)
    a.label(0, top + 2.11, 2.77, 12.8, 3.14, Print.Aurora)
  } else a.blade(-8.34, 8.31, -1.26, 2.11, 5.13, Print.Hotel)
}

function garden(a: Front, j: number) {
  const pick = random(j * 653 + 19)
  for (let k = -2; k <= 2; k++) {
    const x = k * 4.01
    a.tree(x, 6 + pick() * 5, 6.8 + pick() * 4, pick() > 0.5 ? 2 : 3, pick() * 3)
    a.tree(x + 1, 14 + pick() * 5, 10 + pick() * 4, 1, pick() * 3)
  }
  for (const s of [-1, 1]) {
    a.box(6 * s, 0.33, 0.87, 8.1, 1.19, 2.36, 0x6f5c4a, 23, true)
    a.box(6 * s, 0.95, 0.87, 8.25, 0.14, 2.47, ivory)
    a.box(6 * s, 1.27, 0.87, 7.78, 0.57, 2.03, 0x4f7f42, 14)
    for (let n = 0; n < 5; n++) {
      const x = s * (2.91 + 1.53 * n)
      a.box(x, 1.58, 1.08, 1.13, 0.32, 1.34, [0xf4a34c, 0xda4673, 0xf97f61, 0xe0ce69][(n + j) % 4], 14)
    }
    a.box(2.04 * s, 1.94, 0.32, 0.32, 4.08, 0.32, steel)
    a.box(2.04 * s, 3.96, 0.32, 0.48, 0.68, 0.48, ivory, 2)
  }
}

function glasshouse(a: Front) {
  a.box(0, 2.52, 10, 19, 6.6, 20, 0x407056, 22)
  const arc = (k: number, z: number) =>
    a.at(9.6 * Math.cos((k * Math.PI) / 12), 5.72 + 6.57 * Math.sin((k * Math.PI) / 12), z)
  for (let i = 0; i < 12; i++) {
    a.b.quad(arc(i, 0), arc(i + 1, 0), arc(i + 1, 20), arc(i, 20), 0x439374, 22, 2.4, 21)
    a.b.quad(
      arc(i, -0.02),
      arc(i + 1, -0.02),
      a.at(-0.1, 5.52, -0.02),
      a.at(0.1, 5.52, -0.02),
      0x79a069,
      22,
      2.71,
      5.8,
    )
    for (const z of [-0.13, 6, 13, 20.1])
      a.b.beam(arc(i, z), arc(i + 1, z), 0.143, z < 0 ? mint : steel, z < 0 ? 2 : 0)
    a.b.beam(arc(i, -0.1), arc(i, 20), 0.106, bronze)
  }
  for (let i = -4; i <= 4; i++) a.box(i * 2.36, 2.86, -0.14, 0.19, 5.8, 0.2, steel)
  a.box(0, 5.85, -0.29, 19.7, 0.37, 0.85, bronze)
  a.label(0, 5.74, -0.74, 8.13, 2.25, Print.Glasshouse)
  for (const s of [-1, 1]) {
    a.tree(s * 6.81, -1.17, 5.47, 2, a.p.yaw)
    a.box(s * 6.81, 0.51, -1.17, 2.1, 1.13, 1.46, 0x5a4335)
  }
}

function boardwalk(a: Front, j: number) {
  a.box(0, -2.41, 4, 24.2, 5.4, 9.69, 0x765647, 12)
  for (const h of [1.06, 1.52]) a.box(0, h, 8.07, 24, 0.07, 0.12, bronze)
  for (let i = -10; i <= 10; i += 4) a.box(i, 0.91, 8.08, 0.13, 1.53, 0.14, steel)
  for (const s of [-1, 1]) {
    a.box(8.14 * s, 2.62, 1, 0.14, 5.07, 0.16, steel)
    a.box(8.14 * s, 5.12, 1, 0.23, 0.28, 0.23, ivory, 2)
    a.box(8.14 * s, 1.56, 1, 0.19, 2.8, 0.19, bronze)
  }
  const line = (k: number) => a.at(1.36 * k, 4.25 + 0.024 * k * k, 1)
  for (let k = -6; k < 6; k++) {
    a.b.beam(line(k), line(k + 1), 0.034, steel)
    const y = 4.25 + 0.024 * k * k
    a.box(k * 1.36, y - 0.13, 1, 0.15, 0.23, 0.15, k % 3 ? gold : mint, 2)
  }
  if (j % 3 === 0) {
    a.box(0, 1.66, 4, 5.92, 2.95, 3.28, wine, 23)
    a.label(0, 1.97, 2.33, 5.36, 1.89, 40, 8)
    a.box(0, 3.33, 4, 6.5, 0.25, 3.99, bronze)
    a.label(0, 3.75, 2.06, 5.8, 1.22, Print.Ferry)
  } else {
    const x = j % 2 ? 2 : -2
    a.box(x, 2.03, 4.2, 0.14, 3.65, 0.14, ivory)
    const tip = (k: number, r: number, y: number) =>
      a.at(x + Math.cos((k * Math.PI) / 5) * r, y, 4.2 + Math.sin((k * Math.PI) / 5) * r)
    for (let i = 0; i < 10; i++) {
      a.b.quad(
        tip(i, 2.82, 3.17),
        tip(i + 1, 2.82, 3.17),
        tip(i + 1, 0.14, 3.94),
        tip(i, 0.14, 3.94),
        i % 2 ? 0xd84135 : salt,
      )
    }
    a.box(x, 1.19, 4.2, 2.98, 0.13, 1.41, 0xd59f55)
    for (const s of [-1, 1]) a.box(x, 0.82, 4.2 + s * 1.13, 3.03, 0.89, 0.61, bronze, 12)
  }
}

export function coastKind(ri: number, i: number, side: number, seed: number) {
  const j = i / 24
  if (ri === 10) {
    if (side === -1 && i >= 336 && i <= 672) return 'promenade'
    if (i < 928 && j % 3 !== 0) return 'terrace'
    if (i >= 936 && i < 1440 && j % 2 === Number(side > 0)) return 'coppice'
  }
  if (ri === 13 || (ri === 10 && i >= 960 && i <= 1430 && seed % 4 === 0)) {
    if ((j + Number(side > 0)) % 4 === 1) return 'palmhouse'
    if (j % 2 === 0 || side < 0) return 'coppice'
  }
  if (ri === 11 && j % 4 === Number(side > 0)) return 'terrace'
}

export function coastUse(a: Front, ri: number, i: number, side: number, seed: number) {
  const kind = coastKind(ri, i, side, seed)
  const j = i / 24
  if (kind === 'promenade') boardwalk(a, j)
  if (kind === 'terrace') terrace(a, j + Number(ri === 10 && side > 0))
  if (kind === 'coppice') garden(a, j)
  if (kind === 'palmhouse') glasshouse(a)
  return kind
}

export function streetDetail(b: Batch, light: GroundLight, ri: number, i: number) {
  if (ri < 10 || alleyMouth(ri,i,undefined,3)) return
  const road = roads[ri]
  const p = road.at(i)
  if (crossing(p, 15) || [-1, 1].some((s) => yardAt(ri, i, s) || facilityAt(ri, i, s, 28))) return
  const w = road.halfWidth + 1.41 + Math.max(furnitureLine(ri,i,1), furnitureLine(ri,i,-1))
  const a = new Front(b, p)
  // Paired braced gates cast a warm pool on to the narrow market street.
  if ((ri === 11 && i % 56 === 0) || (ri === 10 && (i === 176 || i === 624 || i === 1344))) {
    const market = ri === 11
    for (const s of [-1, 1]) {
      const q = offset(p, s * w)
      const foot = ground(q.x, q.z)
      b.beam(pt(q, foot - 0.32), pt(q, a.y + 9.65), 0.23, market ? wine : steel)
      a.box(s * w, 8.32, 0, 0.84, 0.86, 0.92, bronze)
      a.box(s * w, 9.81, 0, 0.43, 0.43, 0.43, ivory, 2)
      b.beam(a.at(s * w, 5.6, 0), a.at(s * (w - 3.15), 8, 0), 0.13, bronze)
      for (let k = 0; k < 3; k++) {
        a.box(s * (w - 1.47 - k * 1.07), 7.14, 0, 0.13, 1.9, 0.12, steel)
        a.box(s * (w - 1.47 - k * 1.07), 6.34, 0, 0.41, 0.83, 0.43, k % 2 === 0 ? 0xff6b21 : gold, 2)
      }
    }
    a.box(0, 8.41, 0, 2 * w + 1.7, 0.73, 0.71, market ? wine : steel)
    a.box(0, 8.86, 0, 2 * w + 2, 0.12, 0.73, ivory, 2)
    a.box(0, 8.13, 0, 9.89, 2.65, 0.81, wine)
    for (const side of [-1, 1]) {
      const face = offset(p, 0, side * 0.421)
      if (side > 0) face.yaw += Math.PI
      new Front(b, face, a.y).label(0, 8.13, 0, 9.61, 2.41, market ? Print.Copper : Print.Aurora)
    }
    light.lamps.add(p, a.y + 7.8, 12, 0.54, 0xff8631)
    light.spot(p, 13.4, 14, 0xff7d3b, 0.96)
  }
  if (ri === 12 && i % 48 === 0) {
    for (const s of [-1, 1]) {
      const q = offset(p, s * w)
      const post = new Front(b, q)
      post.box(0, 1.38, 0, 0.19, 3.22, 0.19, steel)
      post.box(0, 2.86, 0, 0.2, 0.23, 0.24, s < 0 ? mint : gold, 2)
      for (const h of [0.71, 1.16, 1.61]) post.box(0, h, 0, 0.2, 0.22, 0.21, 0xe39b34)
      light.spot(q, 5, 8, s < 0 ? mint : gold, 0.5)
    }
  }
}
