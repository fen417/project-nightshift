// Deterministic, input-only acceptance of two personal street-list challenges.
// The garage and two unlocked events are initial conditions, not a career-unlock tour.
// No forced gate crossings, resets, synthetic scores, teleports, hidden AI or tuned rules.
import assert from 'node:assert/strict'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { events } from '../shared/race'
import { Session } from '../shared/session'
import { fileRace, claimed } from '../src/fame'
import { exportSave, fresh, parseSave } from '../src/profiles/codec'
import { raceDriver } from './raceDriver'
await R.init()
const car = stock(2)
Object.assign(car.mods, { tires: 3, springs: 2, brakes: 2, engine: 2, turbo: 2 })
let pilot = fresh()
pilot.car = car.id
pilot.cars = [car]
for (const id of [2, 5]) {
  const session = new Session(structuredClone(car), 'Balanced', 0, events[id], false, undefined, {
    difficulty: 0,
  })
  try {
    const r = session.run!
    for (let i = 0; i < 20000 && !session.complete; i++) session.tick(raceDriver(session.player, r, i, 1.2))
    assert.ok(r.done && !r.failed && r.position === 1)
    assert.equal(r.gate, r.gates.length)
    assert.equal(r.resets, 0)
    assert.equal(r.hits, 0)
    const result = fileRace(pilot, car.id, r)
    assert.equal(result.credits, id === 2 ? 0 : 3050)
    pilot = parseSave(exportSave(pilot))!
    assert.equal(fileRace(pilot, car.id, r).gained, 0)
    console.log(id, { gates: r.gate, time: r.time, score: r.score, lastRadar: r.traps.at(-1), result })
  } finally {
    session.dispose()
  }
}
assert.ok(claimed(pilot, 0) && claimed(pilot, 2))
assert.equal(pilot.credits, 6500 + 950 + 2100)
