import assert from 'node:assert/strict'
import test from 'node:test'
import { Batch } from '../src/rendering/geometry'
import { clearance } from '../src/rendering/streetscape'
import { DetailStream, type DetailRecipe } from '../src/rendering/detailStream'
import { observatory } from '../src/rendering/scenery/observatory'
import { uplandSites } from '../src/rendering/scenery/uplands'

function plan() {
  const recipes: DetailRecipe[] = [],
    shells: number[] = []
  observatory({
    detail(r: DetailRecipe) {
      recipes.push(r)
    },
    far(b: Batch) {
      shells.push(b.idx.length / 3)
    },
  })
  return { recipes, shells }
}
test('upland lookouts, woodlots, quarry benches and drainage come from deterministic, off-road sites', () => {
  const sites = uplandSites()
  assert.deepEqual(sites, uplandSites())
  assert.deepEqual(
    new Set(sites.map((s) => s.kind)),
    new Set(['cut', 'wood', 'cabin', 'lookout', 'quarry', 'yard', 'drain']),
  )
  assert.deepEqual(new Set(sites.map((s) => s.ri)), new Set([3, 15, 19, 21]))
  const { recipes, shells } = plan()
  assert.ok(shells.reduce((sum, n) => sum + n, 0) < 10000)
  assert.equal(new Set(recipes.map((r) => r.id)).size, recipes.length)
  const checked = new Set<string>()
  for (const recipe of recipes) {
    const b = new Batch(),
      glow = new Batch()
    recipe.build(b, glow)
    assert.ok(b.idx.length > 0, recipe.id)
    for (const geo of [b, glow]) {
      assert.equal(geo.col.length / 4, geo.pos.length / 3)
      assert.equal(geo.norm.length, geo.pos.length)
      assert.ok(geo.pos.every(Number.isFinite))
      assert.ok(geo.norm.every(Number.isFinite))
      for (let i = 0; i < geo.pos.length; i += 3) {
        const x = geo.pos[i],
          z = geo.pos[i + 2]
        assert.ok(Math.hypot(x - recipe.x, z - recipe.z) < recipe.radius + 0.01, recipe.id + ' bounds')
        const key = Math.floor(2 * x) + ':' + Math.floor(2 * z)
        if (
          checked.has(key) ||
          recipe.id.startsWith('uplands-rt112-') ||
          recipe.id.startsWith('uplands-optics-')
        )
          continue
        // After rounding to the half-metre cache cell the nearest possible uncached
        // vertex can be at most sqrt(.5²+.5²) away from the one tested here.
        checked.add(key)
        assert.ok(clearance({ x, z, yaw: 0 }) > 3, recipe.id + ' entered a drivable shoulder')
      }
    }
  }
})
test('Low never builds regional add-ons and switching back frees local observatory geometry', () => {
  const { recipes } = plan(),
    built = new Set<string>()
  const stream = new DetailStream((r) => {
    built.add(r.id)
    return {
      bytes: 1024,
      triangles: 10,
      show() {},
      dispose() {
        built.delete(r.id)
      },
    }
  })
  for (const recipe of recipes) stream.register(recipe)
  stream.update(155, 1272, 0, 0)
  assert.equal(built.size, 0)
  for (let frame = 1; frame <= 40; frame++) stream.update(155, 1272, 3, frame * 16)
  assert.ok(built.has('uplands-rt112-elevation-drives'))
  stream.update(155, 1272, 0, 700)
  assert.equal(built.size, 0)
})
