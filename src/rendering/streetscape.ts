import { skylineCrown } from './scenery/cityElevations'
import { terrainRock } from './scenery/terrainFinish'
import { alleyClearance, alleyHitsRect } from '../../shared/serviceAlleys'
import { roadCouldBeCloser } from '../../shared/roadBounds'
import { terrainNorth } from '../../shared/north'
import { yardAt, facilityAt, facilityModel, facilities, edge } from '../../shared/curbs'
import { areaOf, cityLink, offset, ground, random, roads, type Pose } from '../../shared/roads'
import { Parcel } from './scenery/urbanPlan'
import { siteFence } from './scenery/meridian'
import { gully } from './scenery/windViaduct'
import { quayFoundation } from './scenery/coastalPort'
import { coastKind, coastUse } from './waterfront'
import { blockUse, feature } from './blocks'
import type { CityPlot } from './scenery/urbanDetail'
import { Front, frontage, service } from './frontage'
import { Batch, pt } from './geometry'

const dark = 0x1c2532
// Sample the actual asymmetric road width, including lay-bys. The generous
// margins account for changes in curvature between nearby road samples.
export function publicRoadClearance(p: Pose, bound = Infinity) {
  let d = bound
  for (let ri = 0; ri < roads.length; ri++) {
    const r = roads[ri]
    // The widest possible legacy lay-by in edge() is 8.5 m outside the road.
    if(!roadCouldBeCloser(ri,p,d+r.halfWidth+8.5)) continue
    const q = r.nearest(p)
    d = Math.min(d, q.d - Math.abs(edge(ri, q.s, q.lane < 0 ? -1 : 1)))
  }
  return d
}
// The union is the physical road envelope plus the seven unmapped passages.
// A signed alley bound also lets the existing road-envelope index prune early.
export function clearance(p: Pose) {
  return publicRoadClearance(p, alleyClearance(p))
}

function freight(a: Front, seed: number) {
  quayFoundation(a, false)
  const pick = random(seed)
  const paints = [0xb95144, 0x316381, 0xa17134, 0x537b78, 0x616a7a, 0x9b4134]
  const depth = pick() > 0.6 ? 2 : 1
  for (let i = -1; i <= 1; i++) {
    const stack = depth + Math.floor(pick() * 2)
    for (let j = 0; j < stack; j++) {
      const h = j * 2.88 + 1.47,
        x = i * 6.74
      const color = paints[Math.floor(pick() * paints.length)]
      a.box(x, h, -3, 6.56, 2.84, 5.45, color, 11)
      if (pick() > 0.6) a.label(x, h, -5.76, 3.93, 1.07, pick() > 0.5 ? 34 : 35, 16)
      for (const side of [-1, 1]) a.panel(x + side * 3.14, h, -5.75, 0.124, 2.76, 0x647689)
      a.panel(x, h - 1.37, -5.75, 6.54, 0.14, dark)
      a.panel(x,h+1.315,-5.75,6.54,.14,dark)
      for(const s of [-1,1]){
        const xx=x+s*2.43
        a.panel(xx,h,-5.788,.092,2.54,0xa2a198,88)
        a.panel(xx-s*.18,h-.53,-5.805,.46,.083,0xaca38d,88)
        a.panel(xx+s*.436,h+1.042,-5.782,.312,.19,0xe3a344,0)
      }
    }
  }
  if (pick() > 0.46) {
    a.box(8, 7, -8, 0.21, 14, 0.21, 0x819198)
    a.box(8, 14, -8, 3, 0.35, 0.61, dark)
    a.panel(8, 13.82, -8.38, 2.86, 0.26, 0xffbd73, 2)
  }
}

function crane(a: Front) {
  quayFoundation(a, true)
  // Existing opaque crane solids are painted metal, not facade plaster.
  // 0.4375 retains the exact original base-0 surface family on Low.
  const steelStart = a.b.col.length
  const orange = 0xde7331
  const pale = 0xe3af60
  for (const x of [-7.8, 7.8]) {
    for (const z of [-4, 7]) {
      a.box(x, 0.61, z, 3.52, 2.16, 3.9, dark)
      a.b.beam(a.at(x, 0.72, z), a.at(x * 0.68, 19, z), 0.78, orange)
      a.b.beam(a.at(x * 0.91, 5, z), a.at(-x * 0.7, 18, z), 0.16, orange)
    }
    a.box(x * 0.68, 19.25, 0, 1.74, 1.84, 45, orange)
    a.b.beam(a.at(x * 0.68, 19, -6), a.at(x * 0.68, 34, 3), 0.43, pale)
    for (const end of [-22, 22]) a.b.beam(a.at(x * 0.68, 34, 3), a.at(x * 0.68, 20, end), 0.102, 0x94a5b0)
    a.box(x * 0.68, 34.36, 3, 0.42, 0.5, 0.42, 0xfa2d20, 2)
    for (const z of [-16, -5, 6]) a.box(x * 0.68, 18.27, z, 1.24, 0.19, 1.52, 0xffb456, 2)
  }
  a.box(0, 20, 5, 13.3, 3.19, 8, orange)
  a.box(0, 33.74, 3, 11.6, 0.59, 0.8, orange)
  a.box(0, 20.38, -13, 13.4, 1.06, 3.67, pale)
  for (const s of [-1, 1]) a.b.beam(a.at(1.6 * s, 20, -13), a.at(1.6 * s, 13.5, -13), 0.05, dark)
  a.box(0, 13.25, -13, 5.2, 0.61, 1.5, orange)
  a.box(5.34, 17.36, -6, 3.1, 3.03, 4.18, 0x485266)
  a.panel(5.34, 17.51, -8.13, 2.91, 1.21, 0xffce8b, 2)
  a.label(0, 20.12, 0.94, 7.5, 2.1, 34, 16)
  for (let i=steelStart+3;i<a.b.col.length;i+=4)if(a.b.col[i]===0)a.b.col[i]=.4375
}

function grove(a: Front, seed: number, rock: boolean) {
  const pick = random(seed)
  if (rock) {
    for (let i = 0; i < 4; i++) {
      const x = -8 + 5 * i,
        z = -2 + pick() * 9
      const top = 5 + pick() * 11
      const face = (dx: number, y: number, dz: number) => a.at(x + dx, y, z + dz)
      const tint = [0x344057, 0x414755, 0x4b5263, 0x263848][i]
      const l = top * (0.71 + pick() * 0.32)
      a.b.quad(face(-6, -4, -5), face(6, -4, -5), face(3, l, -1), face(-4, top, 0), tint, terrainRock)
      a.b.quad(face(-6, -4, -5), face(-4, top, 0), face(-2, l, 7), face(-5, -4, 9), 0x282c3c, terrainRock)
      a.b.quad(face(6, -4, -5), face(3, l, -1), face(2, top, 6), face(6, -4, 7), 0x394459, 14)
    }
  }
  for (let j = 0; j < 18; j++) {
    const x = (pick() - 0.5) * 23
    const z = j < 5 ? -10 + pick() * 2 : 1 + pick() * 22
    const h = j < 5 ? 6 + pick() * 5 : 11 + pick() * 12
    a.tree(x, z, h, pick() > 0.5 ? 1 : 0, pick() * Math.PI)
  }
  a.box(0, -0.54, -9, 25, 1.51, 2.55, 0x424b5a, 14)
}

// Determine eligibility before emitting any batch. Adjacent blocks may be built
// independently or in reverse order, so their final footprint must already be fixed.
function proposal(ri: number, i: number, side: number, q: Pose) {
  const road = roads[ri],
    area = areaOf(ri, i)
  if (ri >= 14) {
    const link = cityLink(ri)
    if (!link || link.role === 'industry' || area >= 2) return
    // The promenade is a line of houses behind the old hotels, not another
    // wall of towers around the marina. Leave the water and each quay view clear.
    if ((i / 24 + (side > 0 ? 2 : 0)) % 4 > 1) return
    if (q.x > -879 && q.x < -563 && q.z > -323 && q.z < 545) return
    if (q.x < -997 && q.z > -330 && q.z < 603) return
  }
  if (ri === 0 && i >= 1632 && i <= 1800) return
  if ((ri === 5 && i >= 538 && side < 0) || (ri === 0 && i >= 214 && i < 314 && side < 0)) return
  if (roads.some((r,i) => r !== road && roadCouldBeCloser(i,q,31) && r.nearest(q).d < 31)) return
  // A bent inside shoulder can intersect a footprint even if its centre is clear.
  if ([-11, 0, 11].some((x) => clearance(offset(q, x, -13.7)) < 1.4)) return
  if (alleyHitsRect(offset(q, 0, -12.31), 28, 43, 3.2)) return
  const index = i / 12 + Number(side > 0)
  let seed = Math.imul(137 * ri + index + 3, 0x45d9f3b)
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b)
  const pick = random(seed)
  const residential = ri === 5 || ri === 9 || ri === 13 || ri === 10
  const height =
    ri === 6 || ri === 11
      ? 10 + pick() * 7
      : residential
        ? 13 + pick() * 19
        : area === 0
          ? 35 + pick() * 77
          : 12 + pick() * 23
  const w = 19 + pick() * 3.6
  const coastal = coastKind(ri, i, side, seed)
  const kind = coastal ?? blockUse(ri, i, side, area)
  const urban = area < 2 && !coastal
  const width = urban ? w + (kind === 'loft' || kind === 'arcade' ? 2.22 : 1.05) : 20.6
  const parcel =
    urban || coastal === 'terrace' || coastal === 'palmhouse'
      ? new Parcel(offset(q, 0, -12.31), width, urban ? 24.72 : 20.35)
      : undefined
  return { seed, index, w, height, parcel }
}
const key = (ri: number, i: number, side: number) => ri * 100000 + i * 2 + Number(side > 0)
function planLots() {
  const lots = new Map<number, NonNullable<ReturnType<typeof proposal>>>()
  const reserved: Parcel[] = []
  for (let ri = 0; ri < roads.length; ri++) {
    if (ri >= 14 && !cityLink(ri)) continue
    const road = roads[ri]
    for (let i = 0; i < road.length; i += 24)
      for (const side of [-1, 1]) {
        const q = road.at(i, side * (road.halfWidth + 18.5))
        q.yaw += (side * Math.PI) / 2
        const yard = yardAt(ri, i, side, 0.1)
        if (yard) {
          reserved.push(new Parcel({ ...yard.point, yaw: q.yaw }, 22.2, 11.5, true))
          continue
        }
        if (facilityAt(ri, i, side, 0.1)) {
          reserved.push(new Parcel(offset(facilityModel(ri, i, side), 0, -10.94), 23.25, 23.5, true))
          continue
        }
        const record = proposal(ri, i, side, q)
        if (!record) continue
        lots.set(key(ri, i, side), record)
        if (record.parcel) reserved.push(record.parcel)
      }
  }
  for (let i = 0; i < reserved.length; i++) for (let j = 0; j < i; j++) reserved[i].fit(reserved[j])
  return { lots, reserved }
}
let plan: ReturnType<typeof planLots> | undefined
const layout = () => (plan ??= planLots())
// Road-facing material variants must agree with the same approved parcel
// inventory rather than relying on an address whose lot was rejected.
export const hasFrontageLot = (ri: number, station: number, side: number) =>
  layout().lots.has(key(ri, station, side)) &&
  !yardAt(ri, station, side, 0.1) &&
  !facilityAt(ri, station, side, 0.1)
// Optional freight detailing consumes exactly the same approved lot seed.
// The original base mesh/random sequence is not touched.
export const frontageLotSeed = (ri: number, station: number, side: number) =>
  layout().lots.get(key(ri, station, side))?.seed

// All roadside content is laid out once from the shared road graph. A block can
// always be rebuilt alone: its random sequence does not depend on previous ones.
export function lot(b: Batch, ri: number, i: number, side: number, onUrbanLot?: (p: CityPlot) => void) {
  const road = roads[ri],
    area = areaOf(ri, i),
    q = road.at(i, side * (road.halfWidth + 18.5))
  q.yaw += (side * Math.PI) / 2
  const yard = yardAt(ri, i, side, 0.1)
  if (yard) {
    const a = new Front(b, { ...yard.point, yaw: q.yaw })
    const mint = 0x3df3ad,
      trim = 0x526879,
      shutter = area === 2 ? 0x826657 : 0x415367
    // Keep the canopy above the high side of the graded yard and put
    // its structural wall behind the expanded physics curb.
    const canopy = new Front(b, a.p, a.y + 1.36)
    a.box(0, 2.91, 8.24, 21.7, 7.89, 6.04, 0x27354b)
    canopy.box(0, 4.78, 0, 21.84, 0.32, 8.84, 0x273845)
    canopy.box(0, 4.88, -4.31, 21.89, 0.91, 0.36, dark)
    canopy.box(0, 4.53, -4.52, 21.88, 0.067, 0.055, mint, 2)
    canopy.box(0, 5.33, 0, 21.97, 0.16, 9.01, trim)
    for (const x of [-10.4, -3.54, 3.54, 10.4]) {
      a.box(x, 2.52, 5.12, 0.39, 7.66, 0.62, trim)
      a.box(x, 2.92, 4.76, 0.105, 4.82, 0.092, mint, 2)
      canopy.box(x, 4.53, 0.21, 0.22, 0.24, 9.39, trim)
      // Wall-mounted braces leave the entire approach open to traffic.
      b.beam(canopy.at(x, 2.82, 4.98), canopy.at(x, 4.46, 1.14), 0.17, trim)
    }
    for (const x of [-7, 0, 7]) {
      a.box(x, 2.38, 5.14, 6.33, 6.41, 0.26, shutter)
      for (let j = 0; j < 20; j++) a.panel(x, 0.21 + j * 0.27, 4.99, 6.34, 0.055, dark)
      canopy.box(x, 4.46, -1.41, 4.92, 0.08, 0.23, 0xccfff4, 2)
      for (const s of [-1, 1]) {
        b.beam(canopy.at(x, 4.63, -4.555), canopy.at(x + s * 0.78, 5.08, -4.555), 0.11, mint, 2)
        a.panel(x + s * 2, 2.49, 4.957, 1.56, 0.36, 0x83bcae)
      }
    }
    for (const side of [-1, 1]) {
      const x = side * 10.8
      canopy.box(x, 5.04, -3.36, 0.15, 2.48, 2.1, dark)
      for (const s of [-1, 1]) {
        b.beam(canopy.at(x, 5.69, -3.44), canopy.at(x, 5.24, -3.44 + s * 0.73), 0.11, mint, 2)
        b.beam(canopy.at(x, 5.24, -3.44 + s * 0.73), canopy.at(x, 4.46, -3.44 + s * 0.73), 0.11, mint, 2)
        b.beam(canopy.at(x, 4.46, -3.44 + s * 0.73), canopy.at(x, 4.11, -3.44), 0.11, mint, 2)
      }
    }
    return 'yard'
  }
  const stop = facilityAt(ri, i, side, 0.1)
  if (stop) {
    const model = facilityModel(ri, i, side)
    service(b, model, facilities.indexOf(stop))
    return 'venue'
  }
  const record = layout().lots.get(key(ri, i, side))
  if (!record) return
  const { index, seed, parcel } = record
  const first = b.pos.length
  const pick = random(seed)
  const a = new Front(b, q)
  const use = blockUse(ri, i, side, area)
  const edgePlot = () => new Front(b, offset(q, 0, -12.31))
  const coastal = coastUse(edgePlot(), ri, i, side, seed)
  if (coastal) {
    parcel?.conform(b, first)
    return coastal
  }
  if (area === 2) {
    // Keep the sight lines from the two hairpins to the relay and dome open.
    if (ri === 3 && ((side < 0 && i >= 576 && i <= 672) || (side > 0 && i >= 480 && i <= 552))) {
      a.box(0, -0.47, -13.6, 24, 1.65, 1.51, 0x4f596c, 14)
      for (const x of [-9, -3, 3, 9]) {
        a.tree(x, -10, 2.2 + pick() * 2.9, 1, pick() * Math.PI)
      }
      return 'forest'
    }
    if (use === 'chalet') {
      feature(edgePlot(), 19.3, 11, use, ri, i, side)
      return use
    }
    grove(a, seed, pick() > 0.64)
    return 'forest'
  }
  if (area === 3) {
    if (ri === 4 && side === -1 && i > 236 && i < 691) {
      if (i % 96 === 0) {
        crane(a)
        return 'crane'
      }
      if (i % 72 !== 0) return
    }
    if (i % 144 === 0) {
      crane(a)
      return 'crane'
    }
    if (use === 'refinery' || use === 'shed') {
      feature(edgePlot(), 21.91, 14, use, ri, i, side)
      return use
    }
    freight(a, seed)
    return 'port'
  }
  const { height, w } = record
  const works = ri === 2 && i === 336 && side === 1
  const plot = {
    p: offset(q, 0, -12.31),
    width: w,
    height,
    kind: works ? 'worksite' : (use ?? 'frontage'),
    road: ri,
    station: i,
    side,
    parcel,
  }
  onUrbanLot?.(plot)
  if (works) siteFence(edgePlot())
  else if (use && use !== 'bazaar') feature(edgePlot(), w, height, use, ri, i, side)
  else frontage(b, q, w, height, 24, ri, area, seed + 51, index)
  // The projecting shop counter is reachable from the full sidewalk.
  // Keep the plinth and solid front even when the display is streamed out.
  if (['frontage', 'studio', 'loft'].includes(plot.kind)) {
    const x = w * side * 0.245
    const color = [0x35534d, 0x624038, 0x3d4152][(i / 24 + ri + Number(side > 0)) % 3]
    const front = edgePlot()
    front.box(x, 0.4, -0.86, w * 0.36, 0.37, 1.6, 0x74503c)
    front.box(x, 0.82, -1.48, w * 0.36, 0.88, 0.24, color, 0, true)
    front.box(x, 1.27, -1.48, w * 0.36, 0.06, 0.33, 0x896e48, 88)
  }
  parcel?.conform(b, first)
  return use ?? 'frontage'
}

// Elevated terrain to the east, stepped skyscape to the west, low silhouette at
// the waterfront. The horizon is present even with the smallest street radius.
export function backdrop(b: Batch) {
  const pick = random(603)
  const occupied = layout().reserved.slice()
  const space = (p: Pose, w: number, d: number) => {
    const site = new Parcel(offset(p, 0, -d * 0.5), w, d)
    if (occupied.some((other) => other.overlap(site) > -0.5)) return false
    occupied.push(site)
    return true
  }
  for (let i = 0; i < 760; i++) {
    const p = { x: pick() * 960 - 285, z: pick() * 950 - 519, yaw: 0 }
    if (p.x > -93 && p.x < 42 && p.z > 186 && p.z < 337) continue
    if (p.x > 540 || p.z < -390 || (p.z < -228 && p.x > 82 && p.x < 216) || clearance(p) < 42) continue
    const tall = p.x < 160 || (p.z > 0 && p.x < 321)
    const w = 15 + pick() * 22,
      d = 17 + pick() * 18,
      h = 12 + pick() * (tall ? 105 : 29)
    const mast = tall && pick() > 0.68
    if (!space(p, w, d)) continue
    const a = new Front(b, p)
    const step = tall && i % 3 ? Math.floor((h * 0.22) / 3.4) * 3.4 : 0
    a.box(
      0,
      (h - step) * 0.5 - 4,
      0,
      w,
      h - step + 8,
      d,
      [0x20314a, 0x594641, 0x413846, 0x2c3c42][i % 4],
      i % 3 === 1 ? 22 : 1,
    )
    if (step) {
      a.box(0, h - step * 0.5, 0, w * 0.78, step + 0.1, d * 0.82, 0x45616b, 1)
      a.box(0, h - step - 0.43, 0, w + 0.16, 0.24, d + 0.16, i % 2 ? 0xcd8c55 : 0x4f9aaf, 2)
    }
    a.box(0, h + 0.75, 0, w * 0.63, 1.72, d * 0.71, dark)
    skylineCrown(a,w,d,h,step,i)
    if (mast) {
      a.box(0, h + 4, 0, 0.34, 8, 0.34, 0x355074)
      a.box(0, h + 8, 0, 0.68, 0.69, 0.68, 0xff313b, 2)
    }
  }
  for (let j = 0; j < 115; j++) {
    const p = { x: pick() * 774 - 502, z: pick() * 1008 - 407, yaw: pick() * 0.49 }
    if ((p.x > -237 && p.z < 392) || clearance(p) < 51) continue
    const a = new Front(b, p)
    const h = 11 + pick() * (p.z > 380 ? 25 : 46)
    const w = 17 + pick() * 17
    if (!space(p, w + 0.4, w + 0.4)) continue
    a.box(0, h * 0.5 - 2, 0, w, h + 4, w, j % 2 ? 0x573d46 : 0x534342, j % 3 ? 13 : 1)
    a.box(0, h + 0.7, 0, w * 0.86, 1.6, w * 0.75, dark)
    skylineCrown(a,w,w,h,0,j)
    if (j % 4 === 1) a.box(0, h - 0.69, 0, w + 0.31, 0.25, w + 0.31, 0xff895b, 2)
  }
  for (let row = 0; row < 3; row++) {
    const outer = 2180 + row * 128
    // Move all three overlapping mountain skirts beyond Lumen and the new
    // northern ridge. The old north face passed right through the forest.
    const spot = (i: number, h: number, r: number) => {
      const t = Math.max(0, Math.min(1, (14 - Math.abs(i + 48.5)) / 6))
      const u = Math.max(0, Math.min(1, (26 - Math.abs(i)) / 13))
      const north = u * u * (3 - 2 * u)
      const radius = r + 675 * t * t * (3 - 2 * t) + (terrainNorth - 1920) * north
      return pt({ x: 225, z: 0, yaw: (i * Math.PI) / 64 }, h + 165 * north, 0, radius)
    }
    // Reuse the first peak at the seam. Interleaved ridges share an overlapping
    // foot, so the sky cannot shine through from the high pass or in photo mode.
    const seam = 50 + row * 43
    let height = seam
    for (let i = -64; i < 64; i++) {
      const h = i === 63 ? seam : 47 + pick() * 74 + Math.max(0, Math.sin(i * 0.085)) * 124 + row * 43
      b.quad(
        spot(i, -96, outer - 145),
        spot(i + 1, -96, outer - 145),
        spot(i + 1, h, outer + 37),
        spot(i, height, outer + 37),
        0x2e4157,
        14,
      )
      height = h
    }
  }
}

export { onBridge } from '../../shared/sidewalks'
const pads = facilities.map((f) => {
  const p = facilityModel(f.ri, f.s, f.side),
    lip = offset(p, 0, -12)
  return { ...p, y: ground(lip.x, lip.z) }
})
export function terrainPoint(x: number, z: number) {
  const rim = Math.min(x - 100, 218 - x, -199 - z, z + 435)
  const basin = Math.min(-z - 534, 580 - x, x + 98, z + 695)
  const cut = Math.max(
    0,
    Math.min(
      1,
      Math.max(
        rim,
        basin,
        Math.min(-589 - x, x + 852, z + 293, 516 - z),
        Math.min(-1146 - x, z + 546, 736 - z),
      ) / 25,
    ),
  )
  let base = ground(x, z) - 0.66 - 14 * cut - gully(x, z)
  for (const pad of pads)
    if ((x - pad.x) ** 2 + (z - pad.z) ** 2 < 30 ** 2) base = Math.min(base, pad.y - 0.5)
  return base
}
