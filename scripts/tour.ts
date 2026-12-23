import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { challenges } from '../shared/challenges'
import { stock } from '../shared/catalog'
import { Session } from '../shared/session'
import { raceDriver } from './raceDriver'
import { crownEvents } from '../shared/streetKings'
import { events } from '../shared/race'
import { Career } from '../src/career'
import type { Assist } from '../shared/physics'

const mastery = process.argv.includes('--mastery')
function tour(mode?: Assist) {
  // One fresh profile per preset. Purchase the same cars in the same
  // order, carrying damage and credits between events for each driver.
  const career = mode ? new Career() : undefined
  const order = career ? events.map((_, i) => i).sort((a,b) => events[a].area-events[b].area || Number(events[a].kind==='duel')-Number(events[b].kind==='duel') || a-b) : events.map((_,i)=>i)
  for (const id of order) {
    const e = events[id]
    const model = mastery && id === 14 ? 5 : Math.min(6, 2 * e.area)
    if(career && e.area>0 && !career.open(id) && career.challengeOpen(e.area-1)) {
      const meet=new Session(career.build,mode ?? 'Balanced',5,crownEvents[e.area-1],false,undefined,{difficulty:0})
      try {
        for(let j=0;j<80000 && !meet.complete;j++) meet.tick(raceDriver(meet.player,meet.run!,j))
        assert.ok(career.complete(meet.run!).captured,meet.event!.title)
      } finally { meet.dispose() }
    }
    if (career) assert.ok(career.open(id) && career.select(model), e.title)
    const b = career?.build ?? stock(model)
    const tuned = mastery && [2, 6, 14, 20, 23, 28].includes(id)
    if (tuned) Object.assign(b.mods, { tires: 3, springs: 2, brakes: 2, engine: 2, turbo: 2 })
    const pace = tuned ? 1.2 : 1.065
    const s = new Session(b, mode ?? 'Balanced', tuned ? 0 : 5, e, false, undefined, { solo: !career, difficulty: 0 })
    const run = s.run!
    let max = 0,
      resets = 0
    for (let i = 0; i < Math.max(24000, e.length * 9) && !run.done; i++) {
      const c = s.player
      const input = raceDriver(c, run, i, pace)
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
    const result = { finished: run.done, failed: run.failed, checkpoints: run.gate }
    s.dispose()
    if (mastery) {
      assert.ok(challenges[id].qualifies(run), challenges[id].goal)
      assert.equal(resets, 0, e.title)
    }
    assert.deepEqual(result, { finished: true, failed: false, checkpoints: run.gates.length }, e.title)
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
