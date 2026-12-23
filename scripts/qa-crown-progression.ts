// Entry-level pilot to district transfer, then two complete mountain runs scored on distance.
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { crownEvents } from '../shared/streetKings'
import { Session } from '../shared/session'
import { stock } from '../shared/catalog'
import { autopilot, events } from '../shared/race'
import { raceDriver } from './raceDriver'
import { Career } from '../src/career'
import { registerDriver } from '../src/profiles/start'
await R.init()
const c = new Career(registerDriver('Лиора', 0, 9)!)
for (const e of [...[0,1,2,12,16,18].map(i=>events[i]), crownEvents[0]]) {
  const s = new Session(c.build, 'Balanced', 0, e, false, undefined, { difficulty: 0 })
  try {
    for (let i = 0; i < 65000 && !s.complete; i++) s.tick(raceDriver(s.player, s.run!, i))
    const p = c.complete(s.run!)
    console.log('starter path', e.title, s.time, p.win, p.captured, c.territory, s.run!.resets)
    assert.ok(p.win && s.run!.resets === 0)
    assert.equal(c.controls(0), !!e.crown)
  } finally {
    s.dispose()
  }
}
assert.ok(c.open(3))
for (const targetGap of [24, 7]) {
  const e = crownEvents[2],
    s = new Session(stock(4), 'Balanced', 0, e, false, undefined, { difficulty: 0 })
  let switched = false,
    firstGates = 0
  try {
    for (let i = 0; i < 45000 && !s.complete; i++) {
      const m = s.mountain!,
        r = s.run!,
        other = s.runs[1],
        input = autopilot(s.player, r, 3, 1.1)
      const gap = other.progress - r.progress,
        desired = m.phase === 1 ? 10 : -targetGap,
        v = Math.max(4, s.cars[1].speed + (gap - desired) * 0.68),
        dif = s.player.speed - v
      // Controller follows the physical vehicle it sees, never moves a car or edits Run.
      if (dif > 0) {
        input.gas = 0
        input.brake = Math.max(input.brake, Math.min(1, dif * 0.22))
      }
      const phase = m.phase
      s.tick(input)
      if (phase === 1 && Number(m.phase) === 2) {
        firstGates = other.gate
        switched = true
      }
    }
    console.log(
      'mountain line',
      targetGap,
      s.time,
      s.mountain?.firstTime,
      s.run?.position,
      s.mountain?.finishReason,
      s.mountain?.bank,
      s.mountain?.earned,
      firstGates,
      s.runs.map((r) => r.gate),
      s.runs.map((r) => r.resets),
    )
    assert.ok(
      s.complete && switched && firstGates === s.run!.gates.length && s.run!.gate === s.run!.gates.length,
    )
    assert.equal(s.run!.position, targetGap === 24 ? 1 : 2)
  } finally {
    s.dispose()
  }
}
