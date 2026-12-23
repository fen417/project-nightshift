import test from 'node:test'
import assert from 'node:assert/strict'
import { hasCrewReward } from '../src/careerKings'
import { kings, crownEvents, signatureCar, MountainMatch } from '../shared/streetKings'
import { registerDriver } from '../src/profiles/start'
import { events, finale, districts, Run } from '../shared/race'
import { decodeProfile, exportSave, parseSave } from '../src/profiles/codec'
import { Career } from '../src/career'
import { crowned } from './crownFixture'
import { styles } from '../shared/challenges'
test('district heats do not mutate the online event list; each distinct boss kit is an actual build', () => {
  assert.equal(events.length, 32)
  assert.ok(events.every((e) => !e.crown))
  assert.equal(crownEvents.length, 4)
  assert.ok(crownEvents.every((e, i) => e.crown && e.kind === 'duel' && e.area === i && !events.includes(e)))
  assert.equal(crownEvents[3].length, events[finale].length)
  assert.equal(crownEvents[3].laps, 2)
  assert.equal(new Set(kings.map((_, i) => signatureCar(i).plate)).size, 4)
  assert.equal(new Set(kings.map((_, i) => signatureCar(i).id)).size, 4)
  for (const [i, k] of kings.entries()) {
    const b = signatureCar(i)
    assert.equal(b.id, districts[i].car)
    assert.equal(b.paint, k.color)
    assert.ok(b.vinyl)
    assert.ok(styles[i].style)
  }
})
test('new career: two victories only qualify; no reward for loss, replay or invalid event', () => {
  let c = new Career(registerDriver('Короли', 0, 9)!)
  for (const [area, pair] of [
    [0, 1],
    [3, 4],
    [6, 7],
    [9, 10],
  ].entries()) {
    assert.throws(() => crowned(c, area))
    c.p.wins.push(pair[0])
    assert.ok(!c.challengeOpen(area))
    c.p.wins.push(pair[1])
    assert.ok(c.challengeOpen(area))
    assert.ok(!c.controls(area))
    const before = c.p.credits
    assert.equal(crowned(c, area, false).captured, false)
    const prize = crowned(c, area)
    assert.ok(prize.captured && prize.win)
    const again = crowned(c, area)
    if (area < 3) assert.equal(again.credits, 0)
    assert.ok(!again.captured && !again.first)
    assert.ok(c.p.credits >= before + prize.credits)
    assert.equal(c.p.crowns.length, area + 1)
    assert.ok(hasCrewReward(c.p, kings[area].id))
    const fake = new Run({ ...crownEvents[area] })
    fake.done = true
    fake.time = 60
    assert.throws(() => c.complete(fake))
    c = new Career(parseSave(exportSave(c.p))!)
    assert.equal(c.p.crowns.length, area + 1)
  }
})
test('0.23 imported: only actually captured districts inherited, money/records/partial wins unchanged', () => {
  const raw = {
    ...registerDriver('Старый', 1, 7)!,
    wins: [0, 1, 3],
    records: { 0: 52, 1: 51, 3: 65 },
    credits: 300,
    crowns: undefined,
  }
  let c = new Career(decodeProfile(raw)!)
  assert.deepEqual(c.p.records, raw.records)
  assert.ok(c.controls(0))
  assert.ok(!c.controls(1))
  assert.equal(c.p.credits, 300)
  assert.ok(hasCrewReward(c.p, 'crew-mika'))
  assert.ok(!hasCrewReward(c.p, 'crew-yan'))
  c.p.wins.push(4)
  c = new Career(parseSave(exportSave(c.p))!)
  assert.ok(c.needsRival(1))
  assert.equal(c.p.crowns.length, 1)
  assert.ok(!c.open(6))
  assert.ok(!hasCrewReward(c.p, 'not-a-reward'))
})
test('mountain scoring is distance based: no idle/reverse farming, sustained breaks only', () => {
  const m = new MountainMatch()
  m.update(25, 13, 1000, 0.01, false)
  const score = m.earned
  for (let n = 0; n < 100; n++) m.update(25, 13, 1000, 0.01, false)
  m.update(18, 10, 1000, 0.01, false)
  m.update(25, 13, 1000, 0.01, false)
  assert.equal(m.earned, score)
  assert.equal(m.update(200, 10, 1000, 2, false), undefined)
  m.update(200, 190, 1000, 0.01, false)
  assert.equal(m.update(200, 10, 1000, 3.99, false), undefined)
  assert.equal(m.update(200, 10, 1000, 0.02, false), 'lost')
  m.swap(30)
  assert.equal(m.phase, 2)
  assert.ok(m.bank > 0)
  assert.equal(m.earned, 0)
})
