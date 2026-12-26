import { isLumenRoad, lumenFirstRoad, lumenBlocks, lumenRoads, lumenWalk } from '../../../shared/lumen'
import { cityLink, areaOf, crossing, ground, roadLayer, offset, type Pose } from '../../../shared/roads'
import { atLayBy, pavingWidth, sidewalkDeck, sidewalkOffset, sidewalkRamp } from '../../../shared/sidewalks'
import { facilityAt, type curbs } from '../../../shared/curbs'
import type { Signal } from '../signals'
import { pavementInset } from './streetPrints'
import { pt, type Batch, type Point } from '../geometry'
import { clearance, hasFrontageLot, onBridge } from '../streetscape'
import { blockUse } from '../blocks'

// One finish per road. Swatches are unlit colours, not screen-space tints.
// The pavement shader lays blocks and kerbstones in metres along the verge.
export const stoneFinish = [
  0x777683, 0x827975, 0x757274, 0x777c70, 0x6c7477, 0x88776e, 0x9b765e, 0x7c8071, 0x777572, 0x846f69,
  0x9a9180, 0x957364, 0x79756e, 0x777d74, 0xb5a295, 0x67695f, 0x787f8d, 0x746057, 0x76716c, 0x7c8590,
  0x83695a, 0x877259,
] as const
// Premap only the few parcels a road owns. Sampling inside the walking strip
// avoids duplicate coplanar tiles without assuming a rectangular district.
const islandsByRoad = new Map<number, typeof lumenBlocks>()
for (const block of lumenBlocks)
  for (const id of block.edges) {
    const blocks = islandsByRoad.get(id) ?? []
    blocks.push(block)
    islandsByRoad.set(id, blocks)
  }
type Curb = (typeof curbs)[number][number]

/** Compose the lid and the backing with shared vertices along the actual
 * asymmetric physics curb. Never bridge a split at a junction or driveway. */
export function roadEdge(
  geo: Batch,
  ri: number,
  { a, b, side, start, end }: Curb,
  signals: readonly Signal[],
) {
  const A = (x: number, h: number) => pt(a, ground(a.x, a.z) + h, x * side)
  const B = (x: number, h: number) => pt(b, ground(b.x, b.z) + h, x * side)
  const landscape = areaOf(ri, start) === 2
  const link = cityLink(ri)
  const urban = isLumenRoad(ri)
  const deck = sidewalkDeck(ri)
  const walk = pavingWidth(ri, start)
  const shoulder = (landscape || ri === 21 || ri === 18) && ri !== 19 && !onBridge(ri, start)
  const mid = (start + end) * 0.5
  // Grid sidewalks inside the blocks are coherent islands (single material at each corner).
  // Once both orthogonal street strips are drawn there, they z-fight over a 6x6m patch.
  const qx = (a.x + b.x) / 2 + 2 * side * Math.cos(a.yaw),
    qz = (a.z + b.z) / 2 - 2 * side * Math.sin(a.yaw)
  const island = islandsByRoad
    .get(ri)
    ?.some(
      (block) =>
        qx >= block.x0 - lumenWalk &&
        qx <= block.x1 + lumenWalk &&
        qz >= block.z0 - lumenWalk &&
        qz <= block.z1 + lumenWalk,
    )
  const hasWalk =
    urban ||
    sidewalkOffset(ri, mid, side) > 0 ||
    (!crossing(a, 2) && !crossing(b, 2) && !facilityAt(ri, mid, side, 12))
  const ds = end - start
  // Negative V selects the road-aligned tiles. Different U ranges encode
  // the kerb cap, bound pavers or crushed-stone edge without another material.
  const kerb = ri === 16 && start > 1580 && end < 3300 ? 0x8b8e98 : ri === 14 ? 0xc7ae99 : 0xa0abb7
  const ra = sidewalkRamp(ri, start, side),
    rb = sidewalkRamp(ri, end, side)
  const rampY = (p: Pose, ramp: ReturnType<typeof sidewalkRamp>) => {
    const q = offset(p, ramp.x * side)
    return (
      (urban ? deck : 0.16) * (1 - ramp.weight) +
      ramp.weight * (ground(q.x, q.z) - ground(p.x, p.z) + roadLayer(ri) + 0.01)
    )
  }
  const ya = rampY(a, ra),
    yb = rampY(b, rb)
  geo.quad(A(ra.x, -0.27), A(ra.x, ya), B(rb.x, yb), B(rb.x, -0.27), kerb, 10, 0.43, -ds, -2, -1 - start)
  geo.quad(A(ra.x, ya), A(0.19, deck), B(0.19, deck), B(rb.x, yb), kerb, 10, 0.24, -ds, -1, -1 - start)
  const apron = sidewalkOffset(ri, start, side)
  const apronEnd = sidewalkOffset(ri, end, side)
  const bay = atLayBy(ri, start, side)
  // A broken contrasting inlay reads as a lay-by edge at speed, even if the
  // paving continues into an island. Painted marks sit above both deck meshes.
  if (bay && Math.min(apron, apronEnd) > 0.65 && start % 8 === 0)
    geo.quad(
      A(apron - 0.16, deck + 0.012),
      A(apron - 0.06, deck + 0.012),
      B(apronEnd - 0.06, deck + 0.012),
      B(apronEnd - 0.16, deck + 0.012),
      0xc6a06a,
    )
  // Keep details inside an actual uncut walking strip. Interpolate both
  // edges of the original quad so insets track its local grade and bend.
  if (hasWalk && !shoulder && ds > 0.94 && walk > 1.84 && Math.min(apron, apronEnd) > 1.54) {
    const slot = (start / 4 + ri * 3 + (side > 0 ? 4 : 0)) % 12
    const inset = (x: number, along: number, w: number, len: number, id: number) => {
      const p = (u: number, v: number, rise = 0): Point => {
        const left = A(x + u, deck + 0.009),
          right = B(x + u, deck + 0.009)
        const t = (along + v) / ds
        return [
          left[0] + (right[0] - left[0]) * t,
          left[1] + (right[1] - left[1]) * t + rise,
          left[2] + (right[2] - left[2]) * t,
        ]
      }
      geo.quad(
        p(-0.021, -0.021),
        p(w + 0.021, -0.021),
        p(w + 0.021, len + 0.021),
        p(-0.021, len + 0.021),
        0x342e29,
      )
      pavementInset(geo, [p(0, 0, 0.006), p(w, 0, 0.006), p(w, len, 0.006), p(0, len, 0.006)], id)
    }
    // Junction strips are subdivided every metre. Follow the same stop
    // approach and 14.37 m zebra centre as the asphalt program.
    const crossingTile = ds <= 1 && signals.some((s) => Math.abs((s.at - mid) * s.dir - 14.37) < 1.65)
    if (crossingTile) inset(0.238, 0.046, 0.361, ds - 0.092, 2)
    else if (ds > 3.8) {
      if (slot === 3 || slot === 9) inset(0.23, 1.19, 0.369, 0.686, 0)
      else if (slot === 5) inset(0.727, 1.33, 0.677, 0.818, 1)
    }
  }
  const marker = ri >= 5 && start % 16 === 8 && !crossing(a, 4) && apron + 0.3 < walk
  if (apron > 1 && (bay ? start % 8 === 0 : marker) && clearance(offset(a, side * (apron + 0.21))) > 0.36) {
    // Reflective posts delineate the protected pedestrian strip outside the drivable apron.
    const post = (height: number, diameter: number, dy: number, col: number, kind: number) =>
      geo.box(A(apron + 0.21, deck + height), diameter, dy, diameter, col, kind, a.yaw)
    post(0.057, 0.281, 0.114, 0x343c43, 88)
    post(0.454, 0.154, 0.68, bay ? 0x344d57 : 0x475461, 88)
    post(0.685, 0.164, 0.084, 0xe8c18d, 2)
    post(0.814, 0.184, 0.065, 0x8c9396, 88)
  }
  if (island) return
  if (hasWalk) {
    // The same geometric shoulder is a stone entrance across the breadth
    // of each existing chalet. Its subtag still enters the original soil
    // shader on Low, including all collision/sidewalk data.
    const station = Math.round(mid / 24) * 24
    const lodgeApron =
      shoulder &&
      blockUse(ri, station, side, areaOf(ri, station)) === 'chalet' &&
      hasFrontageLot(ri, station, side)
    const industrial =
      link?.role === 'industry' || ri === 4 || ri === 8 || ri === 12 || ri === 16 || ri === 17 || ri === 20
    const stone = urban ? 10.25 : ri === 14 || ri === 10 ? 10.0625 : industrial ? 10.09375 : 10
    geo.quad(
      A(0.19, deck),
      A(walk, deck),
      B(walk, deck),
      B(0.19, deck),
      urban ? lumenRoads[ri - lumenFirstRoad].finish : (link?.finish ?? stoneFinish[ri]),
      shoulder ? (lodgeApron ? 10.4375 : 10.375) : stone,
      walk - 0.19,
      -ds,
      0.19,
      -1 - start,
    )
    const y = (p: Pose) => {
      const x = p.x + walk * side * Math.cos(p.yaw),
        z = p.z - walk * side * Math.sin(p.yaw)
      return Math.min(-0.48, ground(x, z) - ground(p.x, p.z) - 1.42)
    }
    // An exposed lip is visible looking back uphill or across a hairpin.
    geo.quad(A(walk, deck), A(walk, y(a)), B(walk, y(b)), B(walk, deck), shoulder ? 0x564e42 : 0x454856)
  } else {
    geo.quad(A(0.19, deck), A(0.19, -0.67), B(0.19, -0.67), B(0.19, deck), 0x525562)
  }
}
