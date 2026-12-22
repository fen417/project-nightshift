import test from 'node:test'
import assert from 'node:assert/strict'
import { plateText } from '../shared/catalog'
import { Career } from '../src/career'
import { Garage } from '../src/ui/garage'
import { decodeProfile, exportSave, parseSave } from '../src/profiles/codec'
import { districts, events, finale } from '../shared/race'
import { districtFor } from '../shared/territories'
import { starts } from '../src/world/venues'
import { Roam } from '../src/world/roam'
import { roads } from '../shared/roads'
import { frameCrop } from '../src/rendering/photoCamera'

test('all starts and the territory map agree, including all four outer districts', () => {
  assert.equal(starts.length, 32)
  for (const p of starts) {
    const e = events[p.id]
    assert.equal(districtFor(p.point), e.area, p.label)
    if (e.route && !e.route.loop) assert.ok(e.start + e.length <= e.route.length)
  }
  const c = new Career()
  for (const [i] of districts.entries()) {
    assert.equal(c.territory, i)
    assert.ok(!c.open(finale))
    assert.ok(c.open(i * 3) && c.open(12 + i))
    c.p.wins.push(i * 3)
    assert.equal(c.controls(i), false)
    c.p.wins.push(12 + i)
    assert.ok(c.controls(i))
    if (i < 3) assert.equal(events[c.next].area, i + 1)
  }
  assert.equal(c.next, finale)
  assert.equal(c.territory, 4)
  const restored = new Career(parseSave(exportSave(c.p))!)
  assert.equal(restored.territory, 4)
  assert.equal(restored.next, finale)
})

test('street location and custom registration survive import without modifying another vehicle', () => {
  const c = new Career()
  const r = new Roam(
    c,
    () => {},
    () => {},
  )
  const p = roads[10].at(314)
  r.remember({ ...p, yaw: p.yaw + Math.PI })
  const g = new Garage(c)
  g.act('tab', 'style')
  g.draft.plate = plateText('яр19-юё7ABCD')
  assert.equal(g.price, 0)
  assert.ok(g.changed && g.act('apply', ''))
  assert.equal(c.build.plate, 'ЯР19ЮЁ7A')
  assert.equal(c.p.credits, 6500)
  const save = parseSave(exportSave(c.p))!
  assert.equal(save.cars[0].plate, c.build.plate)
  assert.equal(save.street!.ri, 10)
  assert.equal(save.street!.dir, -1)
  assert.ok(Math.abs(save.street!.s - 314) < 0.01)
  g.act('stockplate', '')
  g.act('apply', '')
  assert.equal(c.build.plate, '')
  assert.equal(save.cars[0].plate, 'ЯР19ЮЁ7A')
  assert.equal(decodeProfile({ ...c.p, street: { ri: 10, s: 1e8, dir: 1 } })?.street, undefined)
  assert.equal(plateText(['ABC']), '')
  assert.equal(plateText('"><#%🎲'), '')
})

test('photo crop keeps the centre in landscape and portrait', () => {
  assert.deepEqual(frameCrop(1920, 1080, 1), { x: 420, y: 0, width: 1080, height: 1080 })
  assert.deepEqual(frameCrop(1080, 1920, 4 / 5), { x: 0, y: 285, width: 1080, height: 1350 })
  assert.deepEqual(frameCrop(1200, 702, 0), { x: 0, y: 0, width: 1200, height: 702 })
})
