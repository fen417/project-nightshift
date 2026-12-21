import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { challenges } from '../shared/challenges'
import { stock } from '../shared/catalog'
import { Session } from '../shared/session'
import { events, autopilot } from '../shared/race'

async function tour() {
  await R.init()
  const mastery = process.argv.includes('--mastery')
  for (const [id, e] of events.entries()) {
    const b = stock(Math.min(6, 2 * e.area))
    if (mastery && [6, 8].includes(id))
      Object.assign(b.mods, { tires: 3, springs: 2, brakes: 2, engine: 2, turbo: 2 })
    const pace = mastery
      ? (({ 2: 1.2, 5: 1.1, 6: 1.24, 8: 0.98 } as Record<number, number>)[id] ?? 1.065)
      : 1.065
    const s = new Session(
      b,
      mastery && id === 5 ? 'Simulation' : 'Balanced',
      mastery && [2, 6, 8].includes(id) ? 0 : 5,
      e,
    )
    const run = s.run!
    let max = 0,
      resets = 0
    for (let i = 0; i < 24000 && !run.done; i++) {
      const c = s.player
      const input = autopilot(c, run, 3, pace)
      if (
        mastery &&
        ((id === 2 && run.progress > 532) || (id === 6 && run.progress > 675 && run.progress < 945))
      ) {
        input.gas = 1
        input.brake = 0
      }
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
        run.hits,
        challenges[id].qualifies(run) ? 'bonus' : '-',
        'ai',
        s.runs
          .slice(1)
          .map((r) => [r.gate, Math.round(r.time)])
          .join('|'),
      ].join(' '),
    )
    const result = { finished: run.done, failed: run.failed, position: run.position, checkpoints: run.gate }
    s.dispose()
    if (mastery) {
      assert.ok(challenges[id].qualifies(run), challenges[id].goal)
      assert.equal(resets, 0, e.title)
    }
    assert.deepEqual(
      result,
      { finished: true, failed: false, position: 1, checkpoints: run.gates.length },
      e.title,
    )
  }
}
tour()
