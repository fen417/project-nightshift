import { isLumenRoad, lumenFirstRoad, lumenBlocks, lumenRoads, lumenWalk } from '../../../shared/lumen'
import { cityLink, areaOf, crossing, ground, roadLayer, offset, type Pose } from '../../../shared/roads'
import { atLayBy, pavingWidth, sidewalkDeck, sidewalkOffset, sidewalkRamp } from '../../../shared/sidewalks'
import { facilityAt, type curbs } from '../../../shared/curbs'
import { pt, type Batch } from '../geometry'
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
export function roadEdge(geo: Batch, ri: number, { a, b, side, start, end }: Curb) {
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
  const marker = ri >= 5 && start % 16 === 8 && !crossing(a, 4) && apron + 0.3 < walk
  if (apron > 1 && (bay ? start % 8 === 0 : marker)) {
    // Reflective posts delineate the protected pedestrian strip outside the drivable apron.
    geo.box(A(apron + 0.21, deck + 0.43), 0.17, 0.86, 0.17, 0x384653, 0, a.yaw)
    geo.box(A(apron + 0.21, deck + 0.74), 0.18, 0.12, 0.18, 0xf2c783, 2, a.yaw)
  }
  if (island) return
  if (hasWalk) {
    // The same geometric shoulder is a stone entrance across the breadth
    // of each existing chalet. Its subtag still enters the original soil
    // shader on Low, including all collision/sidewalk data.
    const station = Math.round(mid / 24) * 24
    const lodgeApron = shoulder && blockUse(ri, station, side, areaOf(ri, station)) === 'chalet' && hasFrontageLot(ri, station, side)
    geo.quad(
      A(0.19, deck),
      A(walk, deck),
      B(walk, deck),
      B(0.19, deck),
      urban ? lumenRoads[ri - lumenFirstRoad].finish : (link?.finish ?? stoneFinish[ri]),
      shoulder ? (lodgeApron ? 10.4375 : 10.375) : urban ? 10.25 : 10,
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
