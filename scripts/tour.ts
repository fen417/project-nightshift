import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { challenges } from '../shared/challenges'
import { stock } from '../shared/catalog'
import { Session } from '../shared/session'
import { events, autopilot } from '../shared/race'
import { Career } from '../src/career'
import type { Assist } from '../shared/physics'

const mastery = process.argv.includes('--mastery')
function tour(mode?: Assist) {
  // One fresh profile per preset. Purchase the same cars in the same
  // order, carrying damage and credits between events for each driver.
  const career = mode ? new Career() : undefined
  for (const [id, e] of events.entries()) {
    const model = Math.min(6, 2 * e.area)
    if (career) assert.ok(career.open(id) && career.select(model), e.title)
    const b = career?.build ?? stock(model)
    if (mastery && [6, 8].includes(id))
      Object.assign(b.mods, { tires: 3, springs: 2, brakes: 2, engine: 2, turbo: 2 })
    const pace = mastery ? (({ 2: 1.2, 6: 1.24, 8: 0.98 } as Record<number, number>)[id] ?? 1.065) : 1.065
    const s = new Session(
      b,
      mode ?? (mastery && id === 5 ? 'Simulation' : 'Balanced'),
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
    if (career) {
      const paid = career.complete(run)
      assert.ok(paid.first && paid.win, e.title)
      assert.equal(run.hits, 0, e.title)
      assert.equal(run.resets, 0, e.title)
    }
    console.log(
      [
        ...(mode ? [mode] : []),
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
  if (career) {
    const { wins, rep, credits, bonuses, badges } = career.p
    assert.equal(wins.length, events.length)
    assert.ok(badges.includes('Свободный эфир'))
    console.log('Completed', mode, wins.length, rep, credits, bonuses.length)
  }
}

await R.init()
if (process.argv.includes('--presets')) {
  assert.ok(!mastery, 'Run the mastery and preset tours separately')
  for (const mode of ['Arcade', 'Balanced', 'Simulation'] as const) tour(mode)
} else tour()
