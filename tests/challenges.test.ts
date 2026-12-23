import { crowned, careerOrder } from './crownFixture'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Career } from '../src/career'
import { Run, events, rivalCount } from '../shared/race'
import { challenges } from '../shared/challenges'
import { exportSave, parseSave } from '../src/profiles/codec'
import type { Car } from '../shared/physics'
import { radio, transmissions, unread } from '../src/ui/radio'
import { locate, roads, angle } from '../shared/roads'
function pass(id: number, v = 50) {
  const r = new Run(events[id])
  r.careerRivals = rivalCount(r.event) // representative populated grid in this timing-only fixture
  for (let s = 0; s < r.event.length + 2 && !r.done; s++) {
    r.tick(
      {
        ...r.route.at(r.event.start + s, r.drag ? (s < 390 ? -6 : s < 685 ? 2 : 6) : 0),
        speed: r.drag ? v + 9 : v,
        lateral: r.drift ? 10 : 0,
        impact: 0,
      } as Car,
      1 / v,
    )
  }
  if (r.drag) r.drag.perfect = 3
  return r
}
test('bonuses and captures apply once, even across export, profile import and retry', () => {
  let c = new Career()
  assert.equal(unread(c), 1)
  assert.ok(radio(c).includes('Проверка связи'))
  assert.equal(unread(c), 0)
  let payout = 0
  for (const i of careerOrder) {
    const e = events[i]
    if ([3,6,9].includes(i)) payout+=crowned(c,e.area-1).credits
    const a = pass(i)
    const reward = c.complete(a)
    assert.ok(reward.first && reward.win)
    assert.equal(reward.bonus, challenges[i].prize, e.title)
    assert.throws(() => c.complete(a))
    payout += reward.credits
    c = new Career(parseSave(exportSave(c.p))!)
    assert.deepEqual(c.p.sections[i], a.splits)
    assert.equal(c.p.credits, 6500 + payout)
    const retry = c.complete(pass(i, 41))
    assert.equal(retry.bonus, 0)
    assert.equal(retry.credits, Math.floor(e.reward * 0.32))
    assert.equal(retry.rep, 0)
    assert.equal(c.p.records[i], a.time)
    payout += retry.credits
    if (i === 1) {
      assert.equal(unread(c), 2)
      assert.deepEqual(reward.unlocks, [])
      assert.ok(!c.challengeOpen(0) && !c.open(3))
    }
    if (i === 27) assert.deepEqual(reward.unlocks, [11])
  }
  assert.equal(c.p.bonuses.length, events.length)
  assert.equal(c.p.topSpeed, 212)
  assert.equal(transmissions(c).length, events.length + 4)
  assert.equal(unread(c), events.length + 3)
})
test('missed goal stays claimable until the first qualifying victory', () => {
  const c = new Career()
  const dent = pass(0)
  dent.hits = 1
  assert.equal(c.complete(dent).bonus, 0)
  const replay = pass(0)
  replay.resets = 1
  assert.equal(c.complete(replay).bonus, 0)
  const loss = pass(0)
  loss.position = 2
  assert.equal(c.complete(loss).bonus, 0)
  const clean = c.complete(pass(0))
  assert.equal(clean.first, false)
  assert.equal(clean.bonus, challenges[0].prize)
  assert.equal(c.complete(pass(0)).bonus, 0)
})
test('traps use only passed gates, limits cannot be revived after zero, no repeated drift points', () => {
  const trap = new Run(events[2])
  const tick = (r: Run, x: number, t = 0.01) =>
    r.tick({ ...r.route.at(r.event.start + x), speed: 20, lateral: 6 } as Car, t)
  tick(trap, trap.next - 1)
  tick(trap, trap.next + 1)
  assert.equal(trap.score, 72)
  assert.equal(trap.traps.length, 1)
  const check = new Run(events[3])
  tick(check, check.next + 1, check.limit + 0.1)
  assert.ok(check.done && check.failed)
  const drift = new Run(events[5])
  for (let i = 0; i < 50; i++) tick(drift, i)
  const total = drift.score
  for (let i = 0; i < 50; i++) tick(drift, i)
  assert.ok(total > 0)
  assert.equal(drift.score, total)
})
test('reset in free drive stays on the same road and keeps direction', () => {
  const at = roads[1].at(132, 4)
  at.yaw += Math.PI
  const center = locate(at)
  assert.ok(roads[1].nearest(center).d < 0.03)
  assert.ok(Math.abs(angle(center.yaw - at.yaw)) < 0.03)
})
