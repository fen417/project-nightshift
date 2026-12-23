import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Drift, Run, events, standings } from '../shared/race'
import { Road, ring } from '../shared/roads'
import type { Car } from '../shared/physics'

test('drift chains reward fresh metres only, cap at x3 and break after a gap, reversing or a hit', () => {
  const drift = new Drift()
  const car = { speed: 20, lateral: 4, impact: 0 } as Car
  const points = 2 * Math.atan2(4, 20) * Math.hypot(20, 4)
  const step = (metres = 1, forward = 20) => drift.tick(car, 0.05, metres, forward)
  assert.equal(step(), points)
  for (let i = 1; i < 80; ++i) step()
  assert.equal(drift.multiplier, 3)
  assert.equal(step(), 3 * points)
  assert.equal(step(0), 0)
  const best = drift.chain
  for (let i = 1; i < 49; ++i) step(0)
  assert.equal(drift.chain, best)
  for (let i = 0; i < 2; ++i) step(0)
  assert.equal(drift.multiplier, 1)
  assert.equal(drift.chain, 0)
  assert.equal(step(100), points)
  assert.equal(step(1, -1), 0)
  assert.equal(drift.chain, 0)
  step()
  car.impact = 0.2
  assert.equal(step(), 0)
  assert.equal(drift.chain, 0)
  assert.equal(drift.best, best)
})

// A straight section makes the exact crossing instant and lateral offset known.
const straight = new Road(
  [
    [0, 0],
    [0, 280],
  ],
  false,
)
const race = (id: number, length: number, target = events[id].target) =>
  new Run({ ...events[id], start: 0, route: straight, length, target })
function sample(r: Run, metres: number, speed = 20, side = 0, dt = 0.01, lateral = 0) {
  r.tick({ ...straight.at(metres, side), speed, lateral, impact: 0 } as Car, dt)
}

test('gates require a forward crossing between the uprights, in order', () => {
  const r = race(2, 150, 90)
  sample(r, 74.9, 20, 10.8)
  sample(r, 75.1, 20, 10.7)
  sample(r, 75.3, 20, 10.4)
  assert.equal(r.gate, 0, 'pulling in after passing the outside of a post')
  sample(r, 150)
  assert.equal(r.gate, 0, 'shortcut to a later gate')
  sample(r, 75.2, -20)
  sample(r, 75.3, 20)
  assert.equal(r.gate, 0, 'turning around on the far side of the gate')
  sample(r, 74.8, -20)
  sample(r, 75.1)
  assert.deepEqual(r.traps, [72])
  sample(r, 74.9, -20)
  sample(r, 75.1)
  sample(r, 149.8, 30)
  sample(r, 150.1, 30)
  assert.ok(r.done && !r.failed)
  assert.equal(r.score, 90)
  assert.deepEqual(r.traps, [72, 108])
  const time = r.time
  sample(r, 150.2, 60)
  r.recover()
  assert.equal(r.resets, 0)
  assert.equal(r.time, time)
  assert.equal(r.splits.length, 2)
})

test('radar scores accept an exact average and reject a genuinely slower pass', () => {
  const route = new Road(
    [
      [0, 0],
      [0, 750],
    ],
    false,
  )
  for (const difference of [0, 0.01]) {
    const r = new Run({ ...events[2], route, start: 0, length: 664 })
    r.tick({ ...route.at(0), speed: 0, lateral: 0, impact: 0 } as Car, 0)
    for (const kmh of [92, 58, 83, 47, 63, 55, 91, 59, 109 - difference]) {
      r.tick({ ...route.at(r.next), speed: kmh / 3.6, lateral: 0, impact: 0 } as Car, 3)
    }
    assert.ok(r.done)
    assert.equal(r.failed, difference > 0)
    if (!difference) assert.equal(r.score, 73)
  }
})

test('the finish order uses valid gates, then the crossing instant within a simulation step', () => {
  const early = race(0, 80),
    late = race(0, 80),
    miss = race(0, 80)
  sample(late, 79.82)
  sample(late, 80.02)
  sample(early, 79.98)
  sample(early, 80.18)
  sample(miss, 79.9, 20, 10.8)
  sample(miss, 80.1, 20, 10.8)
  assert.equal(late.time, early.time)
  assert.ok(early.done && late.done && !miss.done)
  assert.ok(early.finishFraction < late.finishFraction)
  assert.deepEqual([miss, late, early].sort(standings), [early, late, miss])
  const validated = race(0, 150),
    skipped = race(0, 150)
  sample(validated, 74.9)
  sample(validated, 75)
  sample(validated, 71, -20)
  sample(skipped, 82)
  assert.ok(standings(validated, skipped) < 0)
})

test('checkpoint extensions at 17.00 and 20.35 seconds count, an overdue gate never awards a split', () => {
  const r = race(3, 240, 17),
    late = race(3, 240, 17)
  for (const run of [r, late]) {
    for (let i = 1; i <= 1700; i++) sample(run, (80 * i) / 1700)
    assert.equal(run.limit, 20.35)
    const ticks = run === r ? 335 : 336
    for (let i = 1; i <= ticks; i++) sample(run, 80 + (80 * i) / ticks)
  }
  assert.deepEqual(late.splits, [17])
  assert.equal(late.limit, 20.35)
  assert.ok(late.done && late.failed)
  assert.equal(r.limit, 23.7)
  for (let i = 1; i <= 335; i++) sample(r, 160 + (80 * i) / 335)
  assert.ok(r.done && !r.failed)
  assert.equal(r.limit, 23.7, 'no extension on the finish')
  assert.deepEqual(r.splits, [17, 20.35, 23.7])
})

test('time trial and highway limits include the exact target, but no extra tick', () => {
  for (const [id, limit] of [
    [1, events[1].target],
    [6, 9],
  ]) {
    for (const extra of [0, 0.01]) {
      const r = race(id, 230)
      sample(r, 0, 0, 0, 0)
      for (let i = 0; i < r.gates.length; i++) sample(r, r.next, 30, 0, (limit + extra) / r.gates.length)
      assert.ok(r.done)
      assert.equal(r.failed, extra > 0)
      assert.equal(r.gate, r.gates.length - Number(id === 1 && extra > 0))
    }
  }
})

test('a reset cannot farm drift score on already travelled asphalt', () => {
  const r = race(5, 150)
  for (let i = 1; i <= 120; i++) sample(r, i, 20, 0, 0.05, 4)
  const points = r.score
  assert.ok(points > 0)
  r.recover()
  assert.equal(r.progress, 72)
  for (let i = 72; i <= 120; i++) sample(r, i, 20, 0, 0.05, 7)
  assert.equal(r.score, points)
  for (let i = 121; i <= 150; i++) sample(r, i, 20, 0, 0.05, 4)
  assert.ok(r.done && !r.failed && r.score > points)
  assert.equal(r.resets, 1)
})

test('a wide slide scores by road velocity, shallow lane changes do not start or sustain it', () => {
  const r = race(5, 150)
  function slide(at: number, degrees: number, kmh: number) {
    const yaw = (degrees * Math.PI) / 180
    const speed = kmh / 3.6
    r.tick(
      {
        ...straight.at(at),
        yaw,
        speed: Math.cos(yaw) * speed,
        lateral: -Math.sin(yaw) * speed,
        impact: 0,
      } as Car,
      0.05,
    )
  }
  slide(1, 4, 80)
  slide(2, 4, 160)
  slide(3, 6, 72)
  assert.equal(r.score, 0)
  slide(4, 60, 72)
  assert.ok(r.score > 0)
  assert.ok(Math.abs(r.drift!.distance - 1) < 1e-8)
  const base = r.score
  slide(5, 6, 72)
  assert.ok(r.score > base)
  const end = r.score
  slide(6, 4, 160)
  slide(7, 6, 72)
  assert.equal(r.score, end)
  assert.equal(Math.round(r.peak), 160)
})

for (const id of [0, 9, 31]) {
  test(
    'fork ' + id + ': physical entry only, each branch validates all gates, rejects shortcuts and rewinds',
    () => {
      const e = events[id],
        fork = e.fork!,
        main = e.route ?? ring
      const start = new Run(e, true).forkDistance
      assert.ok(start > 100 && start < e.length - 140)
      assert.ok(fork.to > fork.from && fork.to - fork.from > 200)
      for (const branch of [false, true]) {
        const r = new Run(e, true),
          path = branch ? fork.bypass : main
        let activated = -1,
          checked = false
        for (let d = -1; d <= e.length + 1; d += 0.5) {
          r.tick({ ...path.at(e.start + d), speed: 25, lateral: 0, impact: 0 } as Car, 0.02)
          if (r.alternate && activated < 0) activated = d
          if (!checked && d > start + 160) {
            checked = true
            assert.equal(r.alternate, branch)
            const at = path.nearest(r.respawn)
            assert.ok(Math.abs(at.d) < 0.1)
            assert.ok(r.last < r.next && r.last <= r.progress)
          }
        }
        if (branch) assert.ok(activated >= start - 3 && activated < start + 25)
        assert.ok(r.done && !r.failed && r.gate === r.gates.length)
        assert.equal(r.splits.length, r.gates.length)
      }
      const replay = new Run(e, true),
        at = start + Math.min(170, (fork.to - fork.from) / 2)
      const first = replay.checkpoint(at)
      replay.alternate = true
      const other = replay.checkpoint(at)
      assert.ok(Math.hypot(first.x - other.x, first.z - other.z) > 10)
      replay.alternate = false
      assert.deepEqual(replay.checkpoint(at), first)
      replay.tick({ ...fork.bypass.at(fork.to + 2), speed: 20, lateral: 0, impact: 0 } as Car, 0.01)
      assert.equal(replay.gate, 0)
      assert.equal(replay.alternate, false)
      const remote = new Run(e)
      assert.equal(remote.fork, undefined)
      remote.alternate = true
      assert.equal(remote.route, main)
    },
  )
}
