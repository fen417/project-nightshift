import { palmBark, featherBlade } from './foliageFinish'
import type { AddPalm } from './palmRemaster'
import { edge, facilityAt, yardAt } from '../../../shared/curbs'
import { isLumenRoad } from '../../../shared/lumen'
import { atLayBy } from '../../../shared/sidewalks'
import { alleyHitsRect, alleyMouth } from '../../../shared/serviceAlleys'
import { ground, offset, random, roads } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'
import { Front } from '../frontage'

import type { GroundLight } from '../groundLight'
import { clearance, terrainPoint } from '../streetscape'
import {
  finishedTownhouse,
  finishedArcade,
  finishedFreight,
  yardFinish,
  parkFinish,
} from './roadsideArchitecture'
import { sign } from '../cityAtlas'
import { circle, lathe } from './kit'
import { roadsidePlan, type PocketFamily } from './roadsidePlan'

const concrete = 0x777d7e,
  iron = 0x333f49

const key = (ri: number, s: number, side: number) => ri * 100000 + s * 2 + Number(side > 0)
const byAddress = new Map<number, { w: number; d: number; family: PocketFamily }>()
for (const [ri, plots] of roadsidePlan)
  for (const [s, side, size, family] of plots)
    byAddress.set(key(ri, s, side), { w: size ? 18 : 12, d: size ? 16 : 10, family })
export const roadsideCount = byAddress.size

function seedAt(ri: number, s: number, side: number) {
  let n = Math.imul(ri + 91, 0x45d9f3b) ^ Math.imul(s + 7, 0x119de1f3) ^ Math.imul(side + 2, 0x9e3779b1)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return (n ^ (n >>> 16)) >>> 0
}
function panelGround(a: Front, x: number, z: number, w: number, d: number, color: number) {
  a.b.quad(
    a.at(x - w / 2, 0.016, z - d / 2),
    a.at(x - w / 2, 0.016, z + d / 2),
    a.at(x + w / 2, 0.016, z + d / 2),
    a.at(x + w / 2, 0.016, z - d / 2),
    color,
    10,
    w,
    d,
  )
}
function pad(b: Batch, p: Front['p'], w: number, d: number) {
  const g = []
  for (const x of [-w / 2, 0, w / 2])
    for (const z of [0, d / 2, d]) {
      const q = offset(p, x, z)
      g.push([ground(q.x, q.z), terrainPoint(q.x, q.z)])
    }
  const top = Math.max(...g.map((v) => v[0])) + 0.19
  const a = new Front(b, p, top)
  const corners = [
    [-w / 2 + 0.12, 0.12],
    [w / 2 - 0.12, 0.12],
    [w / 2 - 0.12, d - 0.12],
    [-w / 2 + 0.12, d - 0.12],
  ]
  const bottom = (x: number, z: number): Point => {
    const q = offset(p, x, z)
    return a.at(x, terrainPoint(q.x, q.z) - top - 0.24, z)
  }
  // Coping follows the actual foundation; the retaining wall descends into
  // local terrain at each corner instead of leaving a floating flat box.
  for (let i = 0; i < 4; i++) {
    const [x, z] = corners[i],
      [u, v] = corners[(i + 1) % 4]
    b.quad(bottom(x, z), bottom(u, v), a.at(u, -0.24, v), a.at(x, -0.24, z), 0x636a6a, 15)
    b.quad(a.at(x, -0.24, z), a.at(u, -0.24, v), a.at(u, 0, v), a.at(x, 0, z), concrete, 15)
  }
  a.b.quad(
    a.at(-w / 2 + 0.12, 0, 0.12),
    a.at(-w / 2 + 0.12, 0, d - 0.12),
    a.at(w / 2 - 0.12, 0, d - 0.12),
    a.at(w / 2 - 0.12, 0, 0.12),
    concrete,
    15,
    w,
    d,
  )
  panelGround(a, 0, d / 2, w - 0.48, d - 0.48, 0x656966)
  return a
}
// The shipped alpha-tested canopy atlas has thousands of individually painted
// leaves. Three crossed planes plus physical trunk/branches read as foliage
// at street distance, without the old faceted green spheres.
function leafy(a: Front, x: number, z: number, h: number, seed: number, small = false) {
  const q = offset(a.p, x, z),
    f = new Front(a.b, q, a.y),
    angle0 = seed * 0.037,
    lean = 0.2 * Math.sin(seed)
  const width = Math.min(small ? 2.75 : 4.55, h * 0.81),
    id = seed % 5 === 0 ? 55 : 54
  if (!small) {
    f.b.beam(f.at(0, -0.14, 0), f.at(lean, h * 0.63, 0), 0.14, 0x574639, 12)
    f.b.beam(f.at(lean, h * 0.37, 0), f.at(-0.58, h * 0.74, 0.25), 0.065, 0x67513f, 12)
    f.b.beam(f.at(lean, h * 0.41, 0), f.at(0.62, h * 0.78, -0.24), 0.06, 0x5a473a, 12)
  }
  for (let i = 0; i < 3; i++)
    sign(f.b, { ...q, yaw: angle0 + (i * Math.PI) / 3 }, f.y + h * 0.475, width, id, h, 9)
}
function deciduous(a: Front, x: number, z: number, h: number, seed: number) {
  leafy(a, x, z, h, seed)
}
function palm(a: Front, x: number, z: number, seed: number, remaster?:AddPalm) {
  const h = 5.6 + (seed % 5) * 0.54,
    f = new Front(a.b, offset(a.p, x, z), a.y),
    lean = 0.31 * Math.sin(seed)
  remaster?.({foot:f.at(0,0,0),height:h,crown:.64+Math.sin(seed*.173)*.07,seed,yaw:f.p.yaw})
  f.b.beam(f.at(0, 0, 0), f.at(lean, h, 0), 0.24, 0x826147, palmBark)
  for (let i = 0; i < 9; i++) {
    const phi = (i * circle) / 9 + seed * 0.01,
      l = 2.1 + 0.46 * Math.sin(i * 3.2 + seed)
    const leaf = (u: number, v: number, y: number) =>
      f.at(lean + Math.cos(phi) * l * u - Math.sin(phi) * v, h + y, Math.sin(phi) * l * u + Math.cos(phi) * v)
    f.b.quad(leaf(0, -0.07, 0), leaf(0.45, -0.32, 0.9), leaf(0.45, 0.32, 0.9), leaf(0, 0.07, 0), 0x657d45, featherBlade, 0.45, 1, 2, 0)
    f.b.quad(leaf(0.45, -0.32, 0.9), leaf(1, 0, -0.8), leaf(1, 0, -0.8), leaf(0.45, 0.32, 0.9), 0x7b8d4a, featherBlade, 0.55, 1, 2.45, 0)
  }
}
function bench(a: Front, x: number, z: number, seed: number) {
  const col = seed % 2 ? 0x8d624a : 0x726c60
  for (const dx of [-0.76, 0.76]) a.box(x + dx, 0.24, z, 0.12, 0.48, 0.48, iron)
  for (const dz of [-0.2, 0.0, 0.2]) a.box(x, 0.51, z + dz, 2.01, 0.11, 0.16, col, 12)
  for (const y of [0.83, 1.04]) a.box(x, y, z + 0.25, 2, 0.13, 0.09, col, 12)
}
function lamp(a: Front, x: number, z: number, ink: number) {
  a.box(x, 1.66, z, 0.12, 3.32, 0.12, iron)
  a.box(x, 3.35, z, 0.49, 0.14, 0.48, iron)
  a.box(x, 3.18, z, 0.29, 0.24, 0.28, ink, 2)
  a.box(x, 3.48, z, 0.28, 0.13, 0.28, iron)
}
function garden(a: Front, w: number, d: number, seed: number, coast = false, remaster?:AddPalm) {
  const r = random(seed),
    ink = coast ? 0xffc18a : 0xc2d3b2
  panelGround(a, 0, d * 0.48, w * 0.89, d * 0.83, 0x58634e)
  parkFinish(a, w, d, seed, coast)
  for (const side of [-1, 1]) {
    const x = side * w * 0.27,
      z = d * 0.56
    // Trees grow from the landscaped bed; no second raised slab.
    const t = new Front(a.b, offset(a.p, x, z), a.y + 0.46)
    if (coast) palm(t, 0, 0, seed % 997, remaster)
    else deciduous(t, 0, 0, 5.1 + r() * 1.85, (seed % 10000) + side + 4)
    bench(a, side * w * 0.23, d * 0.22, seed)
    lamp(a, x, d * 0.82, ink)
  }
  // Distinct civic marker, low stone plinth and a metal relief.
  if (w >= 17 && seed % 4 === 1) {
    a.box(0, 0.35, d * 0.78, 2.65, 0.7, 2.65, 0x8d9389, 15)
    lathe(a, 0, d * 0.78, 0.7, 2.55, 0.43, 0.27, 0x717d7c, 0, 10)
    a.box(0, 2.61, d * 0.78, 1.35, 0.18, 1.35, 0x9ea99c)
  }
}
function landscape(b: Batch, p: Front['p'], w: number, d: number, seed: number, airport: boolean) {
  // Natural grade is retained; plant each anchor against the actual terrain.
  const r = random(seed)
  for (let i = 0; i < (w >= 17 ? 3 : 2); i++) {
    const x = (i - (w >= 17 ? 1 : 0.5)) * w * 0.26,
      z = d * 0.48 + ((i % 2) * 0.2 - 0.08) * d
    const q = offset(p, x, z),
      a = new Front(b, q, terrainPoint(q.x, q.z) - 0.12)
    if (airport) {
      leafy(a, 0, 0, 2.2, (seed % 9999) + i, true)
    } else deciduous(a, 0, 0, 4.65 + r() * 2.9, (seed % 9999) + i)
  }
  // Ground cover and angular outcrops close blank soil without a solid cliff.
  for (let i = 0; i < 4; i++) {
    const x = -w * 0.34 + i * w * 0.225,
      z = d * 0.2 + (i % 2) * d * 0.12,
      q = offset(p, x, z),
      a = new Front(b, q, terrainPoint(q.x, q.z) - 0.12),
      h = 0.38 + r() * 0.56
    a.b.quad(
      a.at(-0.8, -0.44, -0.52),
      a.at(0.68, -0.44, -0.63),
      a.at(0.43, h, 0.08),
      a.at(-0.35, h * 0.8, 0.2),
      0x62675f,
      14,
    )
    a.b.quad(
      a.at(-0.8, -0.44, -0.52),
      a.at(-0.35, h * 0.8, 0.2),
      a.at(0.36, h * 0.7, 0.73),
      a.at(-0.51, -0.44, 0.64),
      0x535d50,
      14,
    )
    a.b.quad(
      a.at(0.68, -0.44, -0.63),
      a.at(0.62, -0.44, 0.71),
      a.at(0.36, h * 0.7, 0.73),
      a.at(0.43, h, 0.08),
      0x74796b,
      14,
    )
    const ph = 0.76 + r() * 0.62,
      q2 = offset(p, x * 0.94, z + d * 0.13)
    for (let j = 0; j < 2; j++)
      sign(
        b,
        { ...q2, yaw: p.yaw + (j * Math.PI) / 2 + seed * 0.02 },
        terrainPoint(q2.x, q2.z) + ph * 0.39,
        ph * 1.26,
        54 + j,
        ph,
        9,
      )
  }
}
// A low, terrain-following approach ties the property to the existing
// verge. Nothing solid is added outside the audited plot. The previous
// floating-looking slab had an abrupt 0.8 m front edge; graded paving
// meets the sidewalk elevation and blends at the curb-side end.
function approach(a: Front, w: number, family: PocketFamily) {
  const width = family === 2 ? Math.min(3.2, w * 0.32) : w * 0.88
  const xs = [-width / 2, -width / 4, 0, width / 4, width / 2],
    zs = [-1.9, -0.95, 0.125]
  for (const x of xs)
    for (const z of zs) {
      const q = offset(a.p, x, z)
      if (clearance(q) < 3.8 || Math.abs(a.y - ground(q.x, q.z) - 0.165) > 0.65) return
    }
  const points = (x: number, z: number): Point => {
    const q = offset(a.p, x, z)
    const t = (z + 1.9) / 2.025
    return a.at(x, ground(q.x, q.z) + 0.165 - a.y + (a.y + 0.006 - ground(q.x, q.z) - 0.165) * t, z)
  }
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < zs.length - 1; j++)
      a.b.quad(
        points(xs[i], zs[j]),
        points(xs[i], zs[j + 1]),
        points(xs[i + 1], zs[j + 1]),
        points(xs[i + 1], zs[j]),
        family === 2 ? 0x868d83 : 0x6b716d,
        10,
        xs[i + 1] - xs[i],
        zs[j + 1] - zs[j],
      )
}
export interface RoadsideBuilt {
  family: PocketFamily
  shell: boolean
}
/** Fixed audited sites are evaluated during the existing 128m street batch;
 * no additional streaming objects, physics bodies or road graph changes. */
export function roadsideLot(
  b: Batch,
  light: GroundLight,
  ri: number,
  s: number,
  side: number,
  remaster?:AddPalm,
): RoadsideBuilt | undefined {
  const spec = byAddress.get(key(ri, s, side))
  if (!spec) return
  const { w, d, family } = spec
  if (
    facilityAt(ri, s, side, 52) ||
    yardAt(ri, s, side, 48) ||
    atLayBy(ri, s, side, 20) ||
    alleyMouth(ri, s, side, 26)
  )
    return
  const p = roads[ri].at(s, side * (Math.abs(edge(ri, s, side)) + 7.2))
  p.yaw += (side * Math.PI) / 2
  if (alleyHitsRect(offset(p, 0, d / 2), w + 4, d + 4, 2.3)) return
  // Recheck the road envelope in case a future version adjusts the graph.
  for (const x of [-w / 2, 0, w / 2])
    for (const z of [0, d / 2, d]) if (clearance(offset(p, x, z)) < 3.8) return
  const seed = seedAt(ri, s, side),
    lumen = isLumenRoad(ri)
  if (family === 7) {
    landscape(b, p, w, d, seed, ri === 16)
    return { family, shell: false }
  }
  const a = pad(b, p, w, d)
  if (ri !== 16 && family !== 4) approach(a, w, family)
  let ink = 0xffbf82
  if (family === 0) ink = finishedTownhouse(a, w, d, seed, lumen)
  else if (family === 1) ink = finishedArcade(a, w, d, seed, false)
  else if (family === 2) {
    garden(a, w, d, seed, ri === 45, remaster)
    ink = 0xd3e0c0
  } else if (family === 3 || family === 4) ink = finishedFreight(a, w, d, seed, family === 4, lumen)
  else if (family === 5) ink = yardFinish(a, w, d, seed, ri === 16)
  else if (family === 6) ink = finishedArcade(a, w, d, seed, true)
  const point = offset(p, 0, 1.25)
  light.spot(point, w * 0.65, 10, ink, family === 2 ? 0.34 : 0.53)
  // One restrained source per occupied plot, not lights on every window.
  if (family === 0 || family === 1 || family === 6 || (family === 2 ? seed % 5 === 0 : seed % 3 === 0))
    light.lamps.add(point, a.y + (family === 4 ? 4.4 : 3.45), family === 2 ? 2.3 : 6.1, 0.34, ink)
  return { family, shell: [0, 1, 3, 4, 6].includes(family) }
}
