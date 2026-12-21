import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { stock } from '../shared/catalog'
import { Session } from '../shared/session'
import { events, autopilot } from '../shared/race'

async function tour() {
  await R.init()
  for (const [id, e] of events.entries()) {
    const b = stock(Math.min(6, 2 * e.area))
    const s = new Session(b, 'Balanced', 5, e)
    const run = s.run!
    let max = 0,
      resets = 0
    for (let i = 0; i < 24000 && !run.done; i++) {
      const c = s.player
      const input = autopilot(c, run, 3, 1.065)
      if (e.kind === 'drift' && Math.abs(input.steer) > 0.22 && i % 200 < 65 && c.speed > 12) {
        input.hand = true
        input.steer *= 1.4
      }
      s.tick(input)
      max = Math.max(max, Math.abs(c.speed * 3.6))
      if (run.stall > 2) {
        s.reset()
        resets++
      }
    }
    console.log(
      [
        id,
        e.kind,
        b.id,
        Math.round(run.time),
        run.done,
        run.failed,
        run.position,
        run.gate + '/' + run.gates.length,
        Math.round(run.score),
        Math.floor(max),
        resets,
        'ai',
        s.runs
          .slice(1)
          .map((r) => [r.gate, Math.round(r.time)])
          .join('|'),
      ].join(' '),
    )
    const result = { finished: run.done, failed: run.failed, position: run.position, checkpoints: run.gate }
    s.dispose()
    assert.deepEqual(
      result,
      { finished: true, failed: false, position: 1, checkpoints: run.gates.length },
      e.title,
    )
  }
}
tour()
