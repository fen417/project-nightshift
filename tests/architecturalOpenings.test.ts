import test from 'node:test'
import assert from 'node:assert/strict'
import { Batch } from '../src/rendering/geometry'
import { Front, frontage } from '../src/rendering/frontage'
import { deepShop, shopPodium } from '../src/rendering/scenery/architecturalOpenings'
import { buildLumenShell } from '../src/rendering/scenery/lumenArchitecture'
import { buildRetailBayShell } from '../src/rendering/scenery/retailArcade'
import { retailBays } from '../src/rendering/scenery/lumenRetailDesign'
import { lumenParcels } from '../shared/lumenParcels'
import { lumenBlocks } from '../shared/lumen'
const p = { x: 0, z: 0, yaw: 0 }
const point = (b: Batch, i: number) => b.pos.slice(i * 3, i * 3 + 3)
function firstHit(b: Batch, x: number, y: number) {
  let depth = Infinity
  for (let i = 0; i < b.idx.length; i += 3) {
    const [a, q, r] = b.idx.slice(i, i + 3).map((j) => point(b, j))
    const d = (q[0] - a[0]) * (r[1] - a[1]) - (q[1] - a[1]) * (r[0] - a[0])
    if (Math.abs(d) < 1e-8) continue
    const u = ((x - a[0]) * (r[1] - a[1]) - (y - a[1]) * (r[0] - a[0])) / d
    const v = ((q[0] - a[0]) * (y - a[1]) - (q[1] - a[1]) * (x - a[0])) / d
    if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8)
      depth = Math.min(depth, a[2] + u * (q[2] - a[2]) + v * (r[2] - a[2]))
  }
  return depth
}
test('Liora podium is geometrically hollow below the lintel instead of painted windows', () => {
  const b = new Batch(),
    a = new Front(b, p, 0)
  shopPodium(a, 20, 24, -3.4, 30, 0x6b584d, 23)
  assert.ok(firstHit(b, 1, 2.1) > 2.4)
  assert.ok(firstHit(b, 1, 5) < 0.35)
  deepShop(a, 8, 3, 0xffb565)
  for (const u of [-2.1, 0.4, 1.2]) assert.ok(firstHit(b, u, 2.05) > 1.8, 'clear sight line ' + u)
  assert.ok(b.idx.length / 3 < 260, 'both new side-return shop fronts remain bounded')
})
test('all Lumen occupied bay shells remove oversized atlas posters and maintain real room depth', () => {
  let count = 0
  for (const raw of lumenParcels(lumenBlocks).flatMap(retailBays)) {
    if (raw.service) continue
    const b = new Batch(),
      a = new Front(b, p, 0)
    buildRetailBayShell(a, raw)
    count++
    assert.ok(!b.col.some((v, i) => i % 4 === 3 && v === 8), raw.parcel.id)
    const hits = [-0.29, -0.16, -0.05, 0.08, 0.21].map((t) => firstHit(b, raw.w * (t - 0.14), 2.15))
    assert.ok(hits.filter((d) => d >= 1.8 && d <= 2.42).length >= 3, raw.parcel.id + ': ' + hits)
  }
  assert.ok(count > 400)
})
test('Lumen podium cross-section genuinely alternates mineral piers and recessed bays', () => {
  for (const orig of lumenParcels(lumenBlocks)) {
    const lot = { ...orig, front: p, baseY: 0 },
      b = new Batch()
    buildLumenShell(b, lot)
    const left = -lot.width / 2 + 0.14 + Math.min((lot.width - 0.28) * 0.17, (lot.depth - 0.3) * 0.19, 0.42)
    const n = lot.width > 31 ? 4 : lot.width > 19 ? 3 : 2
    const span = (-2 * left) / n
    // Camera perpendicular to the podium: same storey, different depths.
    const pier = firstHit(b, left + 0.08, 5.65),
      window = firstHit(b, left + span * 0.5, 5.65)
    assert.ok(pier < 0.18 && window > pier + 0.31, lot.id + ' ' + [pier, window])
  }
})

test('resident Liora near-block geometry never carries unoffset Orbit cabin or turbine motion markers', () => {
  const forbidden = new Set([18, 19, 20, 21, 56])
  for (const ri of [0, 1, 2, 5, 6, 9, 11, 13]) {
    for (let i = 0; i < 12; i++) {
      const b = new Batch()
      frontage(b, p, 20, i % 2 ? 18 : 39, 24, ri, ri === 6 || ri === 11 ? 1 : 0, 49 + i, i)
      for (let j = 3; j < b.col.length; j += 4)
        assert.ok(!forbidden.has(b.col[j]), `road ${ri}, lot ${i}: raw animated tag ${b.col[j]}`)
    }
  }
})
