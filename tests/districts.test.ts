import { crowned, qualifiedIds, normalIds } from './crownFixture'
import test from 'node:test'
import assert from 'node:assert/strict'
import { plateText } from '../shared/catalog'
import { Career } from '../src/career'
import { Garage } from '../src/ui/garage'
import { decodeProfile, exportSave, parseSave } from '../src/profiles/codec'
import { districts, events, finale, rivalCount, Run } from '../shared/race'
import { districtFor } from '../shared/territories'
import { messages } from '../src/world/sms'
import { transmissions } from '../src/ui/radio'
import { starts } from '../src/world/venues'
import { Roam } from '../src/world/roam'
import { roads } from '../shared/roads'
import { frameCrop } from '../src/rendering/photoCamera'

test('all starts and the territory map agree, including all four outer districts', () => {
  assert.equal(starts.filter(p => !events[p.id].lumen).length, 32)
  assert.equal(starts.length, events.length)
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
    c.p.wins.push([0, 4, 6, 9][i])
    assert.equal(c.controls(i), false)
    c.p.wins.push(12 + i)
    assert.equal(c.controls(i),false)
    assert.ok(!c.challengeOpen(i))
    c.p.wins.push(...qualifiedIds(i).filter(id => !c.p.wins.includes(id)))
    assert.ok(c.challengeOpen(i))
    crowned(c,i)
    assert.ok(c.controls(i))
    if (i < 3) assert.equal(events[c.next].area, i + 1)
  }
  assert.ok(c.open(finale))
  assert.equal(c.territory, 4)
  const restored = new Career(parseSave(exportSave(c.p))!)
  assert.equal(restored.territory, 4)
  assert.equal(restored.next,c.next)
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

const soloPairs = [[1, 2], [3, 5], [8, 14], [10, 15]]

test('two solo wins are partial progress; only a head-to-head win transfers the district and its story once', () => {
  let c = new Career()
  const finish = (id: number, position = 1) => {
    const run = new Run(events[id])
    run.careerRivals = rivalCount(run.event)
    run.done = true
    run.position = position
    run.time = 64
    return c.complete(run)
  }
  for (const [area, pair] of soloPairs.entries()) {
    for (const id of pair) {
      assert.equal(rivalCount(events[id]), 0)
      const prize = finish(id)
      assert.ok(!prize.captured)
      assert.deepEqual(prize.unlocks, [])
    }
    assert.ok(!c.challengeOpen(area))
    const next = normalIds(area).filter(id => !pair.includes(id)).sort((a,b) => rivalCount(events[b])-rivalCount(events[a])).slice(0,4)
    for (const [i,id] of next.entries()) {
      const res=finish(id)
      assert.deepEqual(res.unlocks, area===3 && i===3 ? [finale] : [])
    }
    c = new Career(parseSave(exportSave(c.p))!)
    assert.equal(c.territory, area)
    assert.equal(c.open(finale),area===3)
    assert.equal(c.needsRival(area), true)
    assert.ok(!transmissions(c).some((q) => q.area > area))
    const id = c.next
    assert.equal(events[id].area, area)
    assert.ok(c.challengeOpen(area))
    assert.match(messages(c).at(-1)!.text, /победи лидера/)
    assert.equal(messages(c).at(-1)!.target, starts[id])
    assert.equal(crowned(c,area,false).captured, false)
    assert.equal(c.territory, area)
    const prize = crowned(c,area)
    assert.ok(prize.captured)
    if (area < 3) assert.ok(prize.unlocks.length > 0)
    assert.equal(c.territory, area + 1)
    assert.equal(crowned(c,area).captured, false)
    assert.equal(c.captureEvent(area), area===3 ? finale : -1-area)
    if (area < 3) assert.equal(transmissions(c).filter((q) => q.key === 'city.' + (area + 1)).length, 1)
  }
  assert.ok(c.p.wins.includes(finale))
})

test('pre-0.20 districts survive import but the exemption never spreads to new areas', () => {
  const old = (wins: number[]) => new Career(decodeProfile({ ...new Career().p, legacyDistricts: undefined, crowns: undefined, wins })!)
  const legacy = old(soloPairs.flat())
  assert.equal(legacy.territory, 4)
  assert.equal(legacy.next, finale)
  assert.equal(new Career(parseSave(exportSave(legacy.p))!).territory, 4)
  const partial = old([1, 2, 3])
  assert.match(messages(partial)[2].text, /Сити твой/)
  partial.p.wins.push(5)
  const reloaded = new Career(parseSave(exportSave(partial.p))!)
  assert.equal(reloaded.territory, 1)
  assert.ok(!reloaded.needsRival(1))
  assert.ok(!reloaded.open(6))
})
