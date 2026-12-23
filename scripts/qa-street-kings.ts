// Actual cars, route gates and rivals at the shipping 100 Hz. No recording, teleport or result injection.
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { crownEvents, kings } from '../shared/streetKings'
import { Session } from '../shared/session'
import { stock } from '../shared/catalog'
import { autopilot } from '../shared/race'
import { raceDriver } from './raceDriver'
import { Career } from '../src/career'
import { exportSave, parseSave } from '../src/profiles/codec'
import { hasCrewReward } from '../src/careerKings'
await R.init()
let career = new Career()
for (const [area, e] of crownEvents.entries()) {
  // Seed qualified starts; this test drives the four duels, not the qualification races.
  career.p.wins.push(...[[0,1,2,12,16,18],[3,4,5,13,19,20],[6,7,8,14,22,24],[9,10,15,25,26,27]][area])
  for (const attempt of ['slow', 'race', 'replay'] as const) {
    const b = stock([0, 2, 4, 6][area])
    const s = new Session(b, 'Balanced', 5, e, false, undefined, { difficulty: 0 })
    try {
      for (let i = 0; i < 80000 && !s.complete; i++) {
        const r = s.run!,
          input = attempt === 'slow' ? autopilot(s.player, r, 3, 0.44) : raceDriver(s.player, r, i)
        s.tick(input)
      }
      const r = s.run!,
        m = s.mountain
      console.log(
        JSON.stringify({
          area,
          attempt,
          done: s.complete,
          seconds: s.time,
          place: r.position,
          phase: m?.phase,
          first: m?.firstTime,
          reason: m?.finishReason,
          bank: m?.bank,
          spent: m?.earned,
          gates: r.gate + '/' + r.gates.length,
        }),
      )
      assert.ok(s.complete, e.title)
      const previous = career.p.credits,
        prize = career.complete(r)
      assert.equal(prize.win, attempt !== 'slow', e.title)
      assert.equal(prize.captured, attempt === 'race', e.title)
      assert.equal(hasCrewReward(career.p, kings[area].id), attempt !== 'slow')
      assert.throws(() => career.complete(r))
      if (attempt === 'replay' && area < 3) assert.equal(career.p.credits, previous)
      if (m && attempt !== 'slow') assert.ok(m.phase === 2 && m.firstTime > 0 && m.bank > 0)
      career = new Career(parseSave(exportSave(career.p))!)
    } finally {
      s.dispose()
    }
  }
}
assert.equal(career.territory, 4)
