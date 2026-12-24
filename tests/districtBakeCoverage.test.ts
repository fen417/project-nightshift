import test from 'node:test'
import assert from 'node:assert/strict'
import { collectRecipes } from '../scripts/bake-districts'
import { registerWindDetail } from '../src/rendering/scenery/windViaduct'
import { quarryDetail } from '../src/rendering/scenery/worksQuarry'
import type { DetailRecipe } from '../src/rendering/detailStream'

test('every wind-viaduct and quarry runtime detail is present in the offline manifest', () => {
  const runtime: DetailRecipe[] = []
  const ctx = { detail: (r: DetailRecipe) => runtime.push(r) }
  registerWindDetail(ctx)
  quarryDetail(ctx)
  assert.equal(runtime.length, 11)
  const manifest = collectRecipes()
  const byId = new Map(manifest.map((r) => [r.id, r]))
  assert.equal(byId.size, manifest.length)
  for (const r of runtime) {
    const baked = byId.get(r.id)
    assert.ok(baked, r.id)
    assert.deepEqual(
      [baked.x, baked.z, baked.radius, baked.minTier, baked.reach],
      [r.x, r.z, r.radius, r.minTier, r.reach],
    )
  }
})
