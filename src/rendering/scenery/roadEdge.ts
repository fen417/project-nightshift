import { isLumenRoad, lumenFirstRoad, lumenBlocks, lumenRoads, lumenWalk, lumenWalkY } from '../../../shared/lumen'
import { cityLink, areaOf, crossing, ground, roadLayer, offset, type Pose } from '../../../shared/roads'
import { sidewalkOffset, sidewalkRamp } from '../../../shared/sidewalks'
import { facilityAt, type curbs } from '../../../shared/curbs'
import { pt, type Batch } from '../geometry'
import { onBridge } from '../streetscape'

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
  const deck = urban ? lumenWalkY : 0.12
  const walk = urban
    ? lumenWalk
    : link ? (link.role === 'industry' ? 2.6 : 4.8)
    : ri === 14
      ? 7.2
      : ri >= 15
        ? 2.08
        : landscape || onBridge(ri, start)
          ? 2.4
          : 6.8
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
  const hasWalk = urban || (!crossing(a, 2) && !crossing(b, 2) && !facilityAt(ri, mid, side, 12))
  const ds = end - start
  // Negative V selects the road-aligned tiles. Different U ranges encode
  // the kerb cap, bound pavers or crushed-stone edge without another material.
  const kerb = ri === 16 && start > 1580 && end < 3300 ? 0x8b8e98 : ri === 14 ? 0xc7ae99 : 0xa0abb7
  const ra = sidewalkRamp(ri,start,side), rb = sidewalkRamp(ri,end,side)
  const rampY = (p: Pose, ramp: ReturnType<typeof sidewalkRamp>) => {
    const q = offset(p, ramp.x * side)
    return (urban ? deck : .16)*(1-ramp.weight) + ramp.weight*(ground(q.x,q.z)-ground(p.x,p.z)+roadLayer(ri)+.01)
  }
  const ya = rampY(a,ra), yb = rampY(b,rb)
  geo.quad(
    A(ra.x, -0.27),
    A(ra.x, ya),
    B(rb.x, yb),
    B(rb.x, -0.27),
    kerb,
    10,
    0.43,
    -ds,
    -2,
    -1 - start,
  )
  geo.quad(
    A(ra.x, ya),
    A(0.19, deck),
    B(0.19, deck),
    B(rb.x, yb),
    kerb,
    10,
    0.24,
    -ds,
    -1,
    -1 - start,
  )
  const apron = sidewalkOffset(ri,start,side)
  const apronEnd = sidewalkOffset(ri,end,side)
  // A broken contrasting inlay reads as a lay-by edge at speed, even if the
  // paving continues into an island. Painted marks sit above both deck meshes.
  if (Math.min(apron,apronEnd) > .65 && start % 8 === 0)
    geo.quad(A(apron-.16,deck+.012),A(apron-.06,deck+.012),
      B(apronEnd-.06,deck+.012),B(apronEnd-.16,deck+.012),0xc6a06a)
  if (apron > 1 && start % 8 === 0) {
    // Reflective posts delineate the protected pedestrian strip outside the drivable apron.
    geo.box(A(apron+.21, deck+.43), .17,.86,.17, 0x384653, 0, a.yaw)
    geo.box(A(apron+.21, deck+.74), .18,.12,.18, 0xf2c783, 2, a.yaw)
  }
  if (island) return
  if (hasWalk) {
    geo.quad(
      A(0.19, deck),
      A(walk, deck),
      B(walk, deck),
      B(0.19, deck),
      urban ? lumenRoads[ri - lumenFirstRoad].finish : link?.finish ?? stoneFinish[ri],
      10,
      walk - 0.19,
      -ds,
      shoulder ? 12.19 : 0.19,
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
