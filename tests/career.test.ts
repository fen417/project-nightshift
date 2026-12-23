import { crowned, careerOrder } from './crownFixture'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Career } from '../src/career'
import { events, Run, kinds, rivalCount } from '../shared/race'
import { models, tune } from '../shared/catalog'
import { ring } from '../shared/roads'
import type { Car } from '../shared/physics'
import { Weather } from '../shared/weather'

function drive(i: number, speed = 32, lateral = 4) {
  const r = new Run(events[i])
  r.careerRivals = rivalCount(r.event) // representative populated grid in this timing-only fixture
  for (let s = 0; s < r.event.length + 2 && !r.done; s++) {
    const c = {
      ...r.route.at(r.event.start + s, r.drag ? (s < 390 ? -6 : s < 685 ? 2 : 6) : 0),
      speed,
      lateral: r.drift ? 2 * lateral : lateral,
    } as Car
    r.tick(c, 1 / speed)
  }
  return r
}
test('ten rules, ordered gates, fail conditions and unlocks', () => {
  const c = new Career()
  assert.equal(new Set(events.map((e) => e.kind)).size, Object.keys(kinds).length)
  const skip = new Run(events[0])
  skip.tick({ ...ring.at(skip.gates[1]), speed: 28, lateral: 0 } as Car, 0.01)
  assert.equal(skip.gate, 0)
  assert.throws(() => c.complete(skip))
  assert.throws(() => c.complete(drive(4)))
  assert.ok(!c.open(3) && !c.select(6))
  for (const i of careerOrder) {
    if ([3,6,9].includes(i)) crowned(c,events[i].area-1)
    assert.equal(c.open(i), true)
    const r = drive(i)
    assert.ok(r.done && !r.failed, events[i].title)
    const result = c.complete(r)
    assert.ok(result.first && result.win && result.credits >= events[i].reward)
    if (i === 0) {
      assert.ok(!c.open(3))
      assert.ok(!c.complete(drive(i)).first)
      assert.equal(c.p.rep, 100)
    }
    if (i === 9) assert.ok(!c.open(11))
  }
  assert.equal(c.p.wins.length, events.length)
  assert.equal(c.p.badges.at(-1), 'Свободный эфир')
  for (const i of [1, 2, 3, 5, 6, 8, 10]) assert.ok(drive(i, 11, 0).failed)
  assert.ok(c.select(6))
  assert.equal(c.p.car, 6)
})
test('money, upgrades, repair and serialization', () => {
  const c = new Career(),
    m = models[0]
  assert.ok(c.improve('engine'))
  assert.ok(tune(c.build).hp > m.hp)
  c.build.wear[3] = 1
  assert.equal(c.fix(), true)
  assert.equal(c.build.wear[3], 0)
  assert.equal(c.select(1), false)
  assert.equal(c.p.credits, 5110)
  const load = new Career(JSON.parse(JSON.stringify(c.p)))
  assert.equal(load.build.mods.engine, 1)
})
test('weather approaches dry gradually', () => {
  const a = new Weather(5)
  const rain = a.wet
  a.update(90, 0.1)
  assert.ok(a.wet < rain && a.wet > rain - 0.1)
  for (let i = 0; i < 300; i++) a.update(90, 0.1)
  assert.ok(a.wet < 0.1 && a.rain < 0.01)
})
