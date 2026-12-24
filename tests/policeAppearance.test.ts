import test from 'node:test'
import assert from 'node:assert/strict'
import {
  equipment,
  policeVisualBuild,
  detailBudget,
  trafficDetailScore,
} from '../src/rendering/policeAppearance'
import { policeKit } from '../src/rendering/pursuitProps'
import { policeLiveryLibrary } from '../src/rendering/policeLivery'
import { divisions } from '../shared/police/fleet'
import { models, stock } from '../shared/catalog'
import type { Unit } from '../shared/police/unit'
import profiles from '../shared/bodyProfiles.json'

test('every police division has its own low profile equipment and actual chamfered optical geometry', () => {
  const signatures = new Set<string>()
  for (const [tier, d] of divisions.entries()) {
    const spec = models[d.model],
      cfg = equipment(tier),
      p = profiles[spec.shape]
    const kit = policeKit({ tier, spec: d, car: { spec } } as Unit)
    assert.deepEqual(Object.keys(kit), ['metal', 'red', 'blue', 'ruby', 'ice'])
    assert.ok(cfg.width <= 2 * p.roof_width + 0.1, 'bar must not hang far outside roof')
    let count = 0
    for (const batch of Object.values(kit)) {
      assert.ok(batch.pos.every(Number.isFinite) && batch.norm.every(Number.isFinite))
      assert.ok(batch.idx.every((i) => i >= 0 && i < batch.pos.length / 3))
      assert.equal(batch.col.length, (batch.pos.length / 3) * 4)
      count += batch.idx.length / 3
    }
    assert.ok(count >= 1000 && count <= 1750, 'bounded authored kit: ' + count)
    for (let i = 0; i < kit.metal.pos.length; i += 3) {
      const [x, y, z] = kit.metal.pos.slice(i, i + 3)
      assert.ok(
        Math.abs(x) <= 1.055 &&
          y >= 0.2 &&
          y <= p.height + 0.5 &&
          z <= p.front_end + 0.24 &&
          z >= -p.rear_end - 0.07,
        'fitted equipment ' + tier + ' ' + [x, y, z],
      )
    }
    assert.equal(kit.red.idx.length, kit.blue.idx.length)
    assert.ok(kit.red.col.some((x, i) => i % 4 === 3 && x === 2))
    assert.ok(kit.ruby.idx.length === 6 * 3 && kit.ice.idx.length === 6 * 3)
    signatures.add(JSON.stringify([cfg.width, cfg.depth, cfg.height, cfg.guard, cfg.spokes]))
  }
  assert.equal(signatures.size, 5)
})
test('visual police trim never mutates saved/authority vehicle physics or stock civilian build', () => {
  for (const [i, d] of divisions.entries()) {
    const b = stock(d.model)
    b.vinyl = 1
    b.tint = 2
    b.mods.brakes = 2
    b.mods.tires = 2
    const before = structuredClone(b),
      visual = policeVisualBuild(b, i)
    assert.deepEqual(b, before)
    assert.equal(visual.id, b.id)
    assert.equal(visual.vinyl, 0)
    assert.equal(visual.tint, equipment(i).tint)
    assert.deepEqual(visual.mods, b.mods)
    assert.equal(visual.height, b.height)
    assert.equal(visual.compound, b.compound)
    assert.equal(policeVisualBuild(b), b)
  }
})
test('police detail stays budgeted: Low uses procedural kit, Medium one police, High/Ultra reuse the existing total budget', () => {
  assert.deepEqual([0, 1, 2, 3].map(detailBudget), [0, 1, 2, 4])
  assert.equal(trafficDetailScore(1, true, true, 0), Infinity)
  assert.equal(trafficDetailScore(1, false, false, 1), Infinity)
  assert.ok(trafficDetailScore(20, true, true, 1) < Infinity)
  assert.ok(trafficDetailScore(25, true, true, 2) < trafficDetailScore(17, false, false, 2))
  assert.ok(trafficDetailScore(24, true, true, 3) < trafficDetailScore(23, true, false, 3))
  assert.ok(policeLiveryLibrary.includes('plWord'))
})
