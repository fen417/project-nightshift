import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { events } from '../shared/race'
import { Session } from '../shared/session'
import { raceDriver } from '../scripts/raceDriver'

before(() => R.init())

test('steep Cape climb keeps suspension load transfer and permits a clean checkpoint run', () => {
  // On the real Cape route the uphill grade exceeds the visual pitch cap.
  // Zeroing the angular rate just because its rendered angle saturated
  // removed the damper's compensation on the rear axle and spun the car.
  const event = events.find((e) => e.title === 'Семь ветров')!
  assert.equal(event.kind, 'checkpoint')
  const session = new Session(stock(0), 'Balanced', 5, event, false, undefined, { difficulty: 0 })
  try {
    const run = session.run!
    for (let i = 0; i < 16000 && !run.done; i++) {
      const input = raceDriver(session.player, run, i, 1.065)
      session.tick(input)
    }
    assert.equal(run.done, true)
    assert.equal(run.failed, false)
    assert.equal(run.gate, run.gates.length)
    assert.equal(run.hits, 0)
    assert.equal(run.resets, 0)
  } finally {
    session.dispose()
  }
})
