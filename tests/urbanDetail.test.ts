import test from 'node:test'
import assert from 'node:assert/strict'
import { roads, ground } from '../shared/roads'
import { Batch } from '../src/rendering/geometry'
import { lot, clearance } from '../src/rendering/streetscape'
import { registerCityDetail, trainTrimBody } from '../src/rendering/scenery/urbanDetail'
import type { DetailRecipe } from '../src/rendering/detailStream'

test('0.18 urban detail is optional, rooted at admitted lots and above the traffic envelope', () => {
  const recipes: DetailRecipe[] = []
  const onLot = registerCityDetail({ detail: (r) => recipes.push(r) })
  const uses = new Set<string>()
  for (const ri of [0, 1, 2, 5, 6, 9, 11, 13]) {
    for (let station = 0; station < roads[ri].length; station += 24)
      for (const side of [-1, 1]) {
        const b = new Batch(),
          hooked: string[] = []
        lot(b, ri, station, side, (p) => {
          onLot(p)
          hooked.push(p.kind)
          uses.add(p.kind)
        })
        // Existing far shell and explicit rail topology must not depend on selecting an upgraded tier.
        if (station === 24 || station === 120) {
          const legacy = new Batch()
          lot(legacy, ri, station, side)
          assert.deepEqual(b.pos, legacy.pos)
          assert.deepEqual(b.idx, legacy.idx)
        }
        assert.ok(hooked.length <= 1)
      }
  }
  assert.ok(uses.has('cinema') && uses.has('hotel') && uses.has('loft') && uses.has('terminal'))
  assert.ok(recipes.length > 50)
  assert.equal(new Set(recipes.map((r) => r.id)).size, recipes.length)
  let triangles = 0,
    worst = 0,
    nearest = Infinity
  const tiers: number[] = [0, 0, 0, 0]
  for (const r of recipes) {
    assert.ok(r.minTier >= 1 && r.minTier <= 3)
    const b = new Batch(),
      g = new Batch()
    r.build(b, g)
    assert.ok(g.pos.length === 0, 'opaque pass only')
    if (!b.idx.length) continue
    const tri = b.idx.length / 3
    triangles += tri
    worst = Math.max(worst, tri)
    tiers[r.minTier] += tri
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity
    let prevX = Infinity,
      prevZ = Infinity
    for (let i = 0; i < b.pos.length; i += 3) {
      const x = b.pos[i],
        y = b.pos[i + 1],
        z = b.pos[i + 2]
      assert.ok(Number.isFinite(x + y + z), r.id)
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minZ = Math.min(minZ, z)
      maxZ = Math.max(maxZ, z)
      assert.ok(Math.hypot(x - r.x, z - r.z) < r.radius + 1, r.id + ' exceeds stream radius')
      // Sample exact geometry wherever a driver could touch it; no claim of measured GPU performance.
      if (
        y - ground(x, z) > -0.22 &&
        y - ground(x, z) < 3.3 &&
        (Math.abs(x - prevX) > 0.6 || Math.abs(z - prevZ) > 0.6)
      ) {
        const gap = clearance({ x, z, yaw: 0 })
        nearest = Math.min(nearest, gap)
        assert.ok(gap > -0.05, r.id + ' intersects driving surface: ' + gap.toFixed(3))
        prevX = x
        prevZ = z
      }
    }
    assert.ok(maxX > minX && maxZ > minZ, r.id)
  }
  assert.ok(tiers.slice(1).every((t) => t > 100))
  assert.ok(worst < 18000)
  console.log(
    'Urban geometry:',
    recipes.length,
    'recipes;',
    triangles,
    'possible triangles;',
    tiers.slice(1).join('/'),
    'additive M/H/U;',
    worst,
    'largest recipe;',
    nearest.toFixed(2),
    'm minimum sampled playable-edge clearance',
  )
})
test('North Line overlay is a single reusable carriage batch whose couplers and track gauge remain clear', () => {
  const b = trainTrimBody()
  assert.ok(b.idx.length > 500)
  assert.ok(b.idx.length < 12000)
  for (let i = 0; i < b.pos.length; i += 3) {
    assert.ok(Math.abs(b.pos[i]) < 2.1)
    assert.ok(b.pos[i + 1] >= 0 && b.pos[i + 1] < 4.25)
    assert.ok(Math.abs(b.pos[i + 2]) < 7.37)
  }
})
