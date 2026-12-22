import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { autopilot, events, kinds, type Kind } from '../shared/race'
import { Session } from '../shared/session'
import { idle } from '../shared/physics'
import { Career } from '../src/career'

before(async () => {
  await R.init()
})

const slower: Partial<Record<Kind, number>> = { sprint: 0.65, circuit: 0.65, highway: 0.88, duel: 0.88 }
// Only driver inputs vary. Car dynamics, AI, gate order and rewards all run
// through the same fixed-step code as the single-player game.
function attempt(career: Career, id: number, fast: boolean) {
  const e = events[id]
  const s = new Session(career.build, 'Balanced', 5, e)
  try {
    const r = s.run!
    const pace = fast ? 1.065 : (slower[e.kind] ?? 0.47)
    for (let i = 0; i < 24000 && !r.done; i++) {
      const input = autopilot(s.player, r, 3, pace)
      if (fast && e.kind === 'drift' && Math.abs(input.steer) > 0.22 && i % 200 < 65 && s.player.speed > 12) {
        input.hand = true
        input.steer *= 1.4
      }
      s.tick(input)
    }
    assert.ok(r.done, e.title)
    assert.equal(r.resets, 0, e.title)
    assert.equal(r.splits.length, r.gate, e.title)
    assert.equal(r.failed, !fast && !['sprint', 'circuit', 'duel'].includes(e.kind), e.title)
    if (!r.failed) {
      assert.equal(r.position === 1, fast, e.title)
      assert.equal(r.gate, r.gates.length, e.title)
      assert.equal(r.time, r.splits.at(-1))
      if (e.kind === 'duel' || e.kind === 'circuit') {
        assert.equal(r.laps.length, e.kind === 'duel' ? 2 : 1)
        assert.ok(Math.abs(r.laps.reduce((a, b) => a + b, 0) - r.time) < 1e-8)
      }
    }
    if (e.kind === 'trap') assert.equal(r.traps.length, r.gates.length)
    if (e.kind === 'knockout') {
      const eliminated = s.runs.filter((q) => q.failed).sort((a, b) => a.time - b.time)
      assert.equal(s.eliminated, fast ? 3 : 1)
      assert.deepEqual(
        eliminated.map((q) => q.time),
        fast ? [21, 42, 63] : [21],
      )
      assert.deepEqual(
        eliminated.map((q) => q.position),
        fast ? [4, 3, 2] : [4],
      )
      if (fast) assert.ok(s.cars.slice(1).every((car) => !car.body.isEnabled()))
    }
    const prior = career.p.credits
    const paid = career.complete(r)
    assert.equal(paid.win, fast, e.title)
    assert.equal(paid.first, fast, e.title)
    assert.equal(paid.rep, fast ? 100 + e.area * 20 : 0)
    if (!fast) {
      assert.equal(paid.credits, r.failed ? 0 : Math.floor(e.reward * 0.11))
      assert.equal(paid.bonus, 0)
      assert.ok(!career.p.records[id] && !career.p.sections[id])
    }
    s.tick(idle)
    s.reset()
    assert.throws(() => career.complete(r))
    assert.equal(career.p.credits, prior + paid.credits)
  } finally {
    s.dispose()
  }
}

test('all nine rules in one career: lose, retry, win, unlock and never pay twice', () => {
  const c = new Career()
  assert.equal(new Set(events.map((e) => e.kind)).size, Object.keys(kinds).length)
  for (const [i, e] of events.entries()) {
    assert.ok(c.open(i))
    assert.ok(c.select(e.area * 2))
    attempt(c, i, false)
    assert.equal(c.p.wins.length, i)
    attempt(c, i, true)
    assert.equal(c.p.wins.length, i + 1)
  }
  assert.equal(c.p.rep, 2080)
  assert.equal(c.p.races, events.length * 2)
  assert.ok(c.p.badges.includes('Свободный эфир'))
})

test('the network grid starts after exactly four seconds, without an extra waiting tick', () => {
  const s = Session.grid(0, [
    { id: 'a', model: 0, ready: true },
    { id: 'b', model: 1, ready: true },
  ])
  try {
    const controls = [idle, idle]
    for (let i = 0; i < 400; i++) s.tick(idle, controls)
    assert.equal(s.time, 0)
    assert.equal(s.countdown, 0)
    s.tick(idle, controls)
    assert.equal(s.time, 0.01)
    assert.deepEqual(
      s.runs.map((r) => r.time),
      [0.01, 0.01],
    )
  } finally {
    s.dispose()
  }
})
