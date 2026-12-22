import { test } from 'node:test'
import assert from 'node:assert/strict'
import { roads } from '../shared/roads'
import { Batch } from '../src/rendering/geometry'
import { registerVectorDetail } from '../src/rendering/scenery/vectorDetail'
import { registerFoundryDetail } from '../src/rendering/scenery/foundryDetail'
import { vectorFlight, vectorFlightDuration } from '../src/rendering/scenery/vectorFlight'
import type { Landscape } from '../src/rendering/scenery/kit'
import type { DetailRecipe } from '../src/rendering/detailStream'

test('Vector / works detail recipes are lazy local batches, outside the driving surface', () => {
  const recipes: DetailRecipe[] = []
  const ctx = { detail: (r: DetailRecipe) => recipes.push(r) } satisfies Pick<Landscape, 'detail'>
  registerVectorDetail(ctx)
  registerFoundryDetail(ctx)
  assert.equal(new Set(recipes.map((r) => r.id)).size, recipes.length)
  const samples: { x: number; z: number; edge: number }[] = []
  for (const road of roads)
    for (let s = 0; s < road.length; s += 3) {
      const p = road.at(s)
      samples.push({ x: p.x, z: p.z, edge: road.halfWidth })
    }
  for (const r of recipes) {
    assert.ok(r.minTier >= 1, r.id)
    const solid = new Batch(),
      glow = new Batch()
    r.build(solid, glow)
    const tris = (solid.idx.length + glow.idx.length) / 3
    assert.ok(tris > 0 && tris <= 1800, r.id + ': budget ' + tris)
    const near = samples.filter((p) => Math.hypot(p.x - r.x, p.z - r.z) < r.radius + p.edge + 4)
    for (const b of [solid, glow]) {
      assert.equal(b.pos.length / 3, b.norm.length / 3)
      assert.equal(b.pos.length / 3, b.uv.length / 2)
      for (const index of b.idx) assert.ok(index >= 0 && index < b.pos.length / 3)
      for (let i = 0; i < b.pos.length; i += 3) {
        const x = b.pos[i],
          y = b.pos[i + 1],
          z = b.pos[i + 2]
        assert.ok(Number.isFinite(x + y + z))
        assert.ok(Math.hypot(x - r.x, z - r.z) <= r.radius, r.id + ': out of bounds')
        for (const p of near) assert.ok(Math.hypot(p.x - x, p.z - z) > p.edge + 1, r.id + ': road overlap')
      }
    }
  }
})
test('Vector flight touches down without popping and turns around at taxi speed', () => {
  const e = 0.0001
  for (const t of [0, 17, 87, 87 + (2 * (622 + 727)) / (62 + 2.6), vectorFlightDuration]) {
    const l = vectorFlight(t - e),
      r = vectorFlight(t + e)
    assert.ok(Math.hypot(l.x - r.x, l.z - r.z, l.height - r.height) < 0.016)
    assert.ok(Math.abs(Math.sin(l.yaw - r.yaw)) < 0.002)
    assert.ok(Math.abs(l.pitch - r.pitch) < 0.002)
  }
  for (let t = 0; t < vectorFlightDuration; t += 0.25) {
    const f = vectorFlight(t)
    assert.ok(f.height >= 0 && Number.isFinite(f.x + f.z + f.pitch + f.yaw))
    if (f.height < 0.01 && f.visible) assert.ok(f.z >= -740 && f.z < 635 && f.x >= 1410 && f.x < 1426)
  }
  assert.equal(vectorFlight(87).height, 0)
  assert.deepEqual(vectorFlight(0), vectorFlight(vectorFlightDuration))
})

test('formerly empty airport and foundry verges are inside a real Medium+ scenery pocket on Ultra', () => {
  const recipes: DetailRecipe[] = []
  const ctx = { detail: (r: DetailRecipe) => recipes.push(r) }
  registerVectorDetail(ctx)
  registerFoundryDetail(ctx)
  const pockets = recipes.filter((r) => r.id.startsWith('works-route-') || r.id.startsWith('vector-route-'))
  assert.equal(pockets.length, 11)
  const survey: [number, number[][]][] = [
    [
      16,
      [
        [108, 912],
        [1146, 1466],
        [3416, 3690],
        [3848, 4040],
        [4316, 4852],
      ],
    ],
    [
      17,
      [
        [224, 832],
        [874, 1130],
        [2692, 3226],
      ],
    ],
    [20, [[0, 394]]],
  ]
  for (const [road, spans] of survey)
    for (const [start, end] of spans) {
      for (let s = start; s <= end; s += 2) {
        const p = roads[road].at(s)
        assert.ok(
          pockets.some((r) => Math.hypot(p.x - r.x, p.z - r.z) - r.radius < Math.min(240, r.reach)),
          road + ':' + s,
        )
      }
    }
})
