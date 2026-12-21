import test from 'node:test'
import assert from 'node:assert/strict'
import { Garage } from '../src/ui/garage'
import { Career } from '../src/career'
import { models, stock, tune } from '../shared/catalog'
import { features, variants, fitGear, prices } from '../shared/customization'
import { decodeProfile } from '../src/profiles/codec'

test('original save slots survive a garage round trip and city builds stay distinct', () => {
  assert.deepEqual(
    models.slice(0, 7).map((m) => m.shape),
    ['coupe', 'hatch', 'fastback', 'sedan', 'suv', 'gt', 'sport'],
  )
  const c = new Career()
  c.p.cars = models.slice(0, 7).map((_, id) => stock(id))
  c.p.cars[3].paint = '#57fe27'
  c.p.cars[0].mods.engine = 2
  const legacy = structuredClone(c.p.cars)
  for (const id of [7, 8, 9]) {
    c.p.credits = 6500
    const g = new Garage(c)
    assert.ok(g.act('model', String(id)))
    assert.ok(g.act('buy', ''))
    assert.equal(c.p.credits, 6500 - models[id].price)
    assert.equal(c.build.id, id)
    assert.equal(c.build.gearing.length, 5)
    assert.ok(g.act('tab', 'style'))
    assert.ok(g.act('kit', '1'))
    assert.ok(g.act('compare', ''))
    assert.equal(g.preview.wing, 0)
    assert.ok(!g.act('apply', ''))
    assert.ok(g.act('compare', ''))
    assert.equal(g.preview.wing, 1)
    assert.ok(g.act('apply', ''))
  }
  const saved = decodeProfile(JSON.parse(JSON.stringify(c.p)))!
  assert.deepEqual(saved.cars.slice(0, 7), legacy)
  assert.equal(saved.cars.length, 10)
  assert.equal(saved.car, 9)
  assert.ok(saved.cars.slice(7).every((b) => b.front === 1 && b.wing === 1))
})

test('presets respect fitment and factory reset only changes aero', () => {
  for (const [id] of models.entries()) {
    const c = new Career()
    c.p.cars = [stock(id)]
    c.p.car = id
    const g = new Garage(c)
    g.act('tab', 'style')
    g.act('style', 'rims')
    const original = structuredClone(g.draft)
    for (const level of ['1', '2', '0']) {
      assert.ok(g.act('kit', level))
      for (const k of features) assert.ok(g.draft[k] < variants(id, k))
    }
    assert.deepEqual(g.draft, original)
  }
})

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
