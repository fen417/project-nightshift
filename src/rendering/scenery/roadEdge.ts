import { zebraCentre, zebraHalf } from '../../../shared/roadGraph'
import { isLumenRoad, lumenFirstRoad, lumenBlocks, lumenRoads, lumenWalk } from '../../../shared/lumen'
import { cityLink, areaOf, ground, roadLayer, northRoadStart, type Pose } from '../../../shared/roads'
import {
  atLayBy,
  furnitureLine,
  pavementService,
  sidewalkDeck,
  sidewalkOffset,
  sidewalkRamp,
} from '../../../shared/sidewalks'
import { type curbs } from '../../../shared/curbs'
import type { Signal } from '../signals'
import { pavementInset } from './streetPrints'
import { pt, type Batch, type Point } from '../geometry'
import { hasFrontageLot, onBridge } from '../streetscape'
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
  // Follow the crossfall of the street all the way to the back edge.
  // Laying a level six-metre slab across a slope left an exposed lip
  // and a step between the two overlapping surfaces at a junction.
  const at = (p: Pose, x: number, h: number) => {
    const q = pt(p, h, x * side)
    q[1] += ground(q[0], q[2])
    return q
  }
  const A = (x: number, h: number) => at(a, x, h)
  const B = (x: number, h: number) => at(b, x, h)
  const landscape = areaOf(ri, start) === 2
  const link = cityLink(ri)
  const urban = isLumenRoad(ri)
  const deck = sidewalkDeck(ri)
  const left = sidewalkOffset(ri, start, side)
  const right = sidewalkOffset(ri, end, side)
  const walk = Math.min(left, right)
  const forest = ri >= northRoadStart
  const shoulder = (forest || landscape || ri === 21 || ri === 18) && ri !== 19 && !onBridge(ri, start)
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
  const hasWalk = Math.max(left, right) > 0.19
  const ds = end - start
  // Negative V selects the road-aligned tiles. Different U ranges encode
  // the kerb cap, bound pavers or crushed-stone edge without another material.
  const kerb = ri === 16 && start > 1580 && end < 3300 ? 0x8b8e98 : ri === 14 ? 0xc7ae99 : 0xa0abb7
  const ra = sidewalkRamp(ri, start, side),
    rb = sidewalkRamp(ri, end, side)
  const rampY = (weight: number) => (urban ? deck : 0.16) * (1 - weight) + weight * (roadLayer(ri) + 0.01)
  const ya = rampY(ra.weight),
    yb = rampY(rb.weight)
  geo.quad(A(ra.x, -0.27), A(ra.x, ya), B(rb.x, yb), B(rb.x, -0.27), kerb, 10, 0.43, -ds, -2, -1 - start)
  geo.quad(A(ra.x, ya), A(0.19, deck), B(0.19, deck), B(rb.x, yb), kerb, 10, 0.24, -ds, -1, -1 - start)
  const apron = furnitureLine(ri, start, side)
  const apronEnd = furnitureLine(ri, end, side)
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
    const crossingTile =
      ds <= 1 && signals.some((s) => Math.abs((s.at - mid) * s.dir - zebraCentre) < zebraHalf)
    if (crossingTile) inset(0.238, 0.046, 0.361, ds - 0.092, 2)
    else if (ds > 3.8) {
      const slot = pavementService(ri, side, start)
      if (slot) inset(slot[0], slot[1], slot[2], slot[3], slot[4])
    }
  }
  if (island) return
  if (hasWalk) {
    // The same geometric shoulder is a stone entrance across the breadth
    // of each existing chalet. Its subtag still enters the original soil
    // shader on Low, including all collision/sidewalk data.
    const station = Math.round(mid / 24) * 24
    const lodgeApron =
      shoulder && !forest &&
      blockUse(ri, station, side, areaOf(ri, station)) === 'chalet' &&
      hasFrontageLot(ri, station, side)
    const industrial =
      link?.role === 'industry' || ri === 4 || ri === 8 || ri === 12 || ri === 16 || ri === 17 || ri === 20
    const stone = urban ? 10.25 : ri === 14 || ri === 10 ? 10.0625 : industrial ? 10.09375 : 10
    geo.quad(
      A(0.19, deck),
      A(left, deck),
      B(right, deck),
      B(0.19, deck),
      forest ? 0x82735a : urban ? lumenRoads[ri - lumenFirstRoad].finish : (link?.finish ?? stoneFinish[ri]),
      shoulder ? (lodgeApron ? 10.4375 : 10.375) : stone,
      (left + right) * 0.5 - 0.19,
      -ds,
      0.19,
      -1 - start,
    )
    // Carry the exposed edge down to the terrain on both ends.
    geo.quad(A(left, deck), A(left, -1.42), B(right, -1.42), B(right, deck), shoulder ? 0x564e42 : 0x454856)
  } else {
    geo.quad(A(0.19, deck), A(0.19, -0.67), B(0.19, -0.67), B(0.19, deck), 0x525562)
  }
}
