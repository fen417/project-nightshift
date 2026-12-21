import test from 'node:test'
import assert from 'node:assert/strict'
import { Garage } from '../src/ui/garage'
import { Career } from '../src/career'
import { models, stock, tune } from '../shared/catalog'
import { features, variants, fitGear, prices } from '../shared/customization'

test('style previews do not spend money or copy an unowned car', () => {
  const c = new Career(),
    g = new Garage(c)
  const original = structuredClone(c.build)
  assert.ok(g.act('browse', '1'))
  assert.ok(!g.act('apply', ''))
  assert.deepEqual(c.build, original)
  g.act('tab', 'style')
  for (const k of ['neon', 'hood', 'roof', 'sticker', 'rims', 'front', 'rear', 'vinyl']) g.act('style', k)
  assert.equal(g.draft.id, c.p.car)
  assert.deepEqual(c.build, original)
  const price =
    prices.neon +
    prices.hood +
    prices.roof +
    prices.sticker +
    prices.rims +
    prices.front +
    prices.rear +
    prices.vinyl
  assert.equal(g.price, price)
  c.p.credits = price - 1
  assert.ok(!g.act('apply', ''))
  assert.deepEqual(c.build, original)
  c.p.credits = price
  assert.ok(g.act('apply', ''))
  assert.equal(c.p.credits, 0)
  assert.equal(g.price, 0)
  assert.equal(c.build.sticker, 1)
  assert.equal(c.build.neon, 1)
})
test('fifteen options cycle within compatible views, ratio tuning preserves descending gear spacing', () => {
  for (let id = 0; id < models.length; id++) {
    const b = stock(id)
    const c = new Career()
    c.p.cars = [b]
    c.p.car = id
    const g = new Garage(c)
    for (const k of features) {
      for (let i = 0; i < variants(id, k); i++) {
        g.act('style', k)
        assert.ok(g.draft[k] >= 0 && g.draft[k] < variants(id, k))
      }
      assert.deepEqual(g.draft, b)
    }
    const original = tune(b)
    for (let i = 0; i < 500; i++) {
      const gear = i % b.gearing.length
      fitGear(b, gear, gear % 2 ? 1 : -1)
      const m = tune(b)
      assert.ok(m.gears.every((value, j) => !j || value < m.gears[j - 1]))
      assert.ok(b.gearing.every((a) => a >= 0.9 && a <= 1.1))
    }
    assert.notDeepEqual(tune(b).gears, original.gears)
    g.act('factory', '')
    assert.deepEqual(tune(b).gears, original.gears)
  }
})
