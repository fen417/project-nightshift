/** Input-only contract acceptance. No staged gates, resets, disabled police, or warps. */
import assert from 'node:assert/strict'
import R from '#rapier'
import { Session } from '../shared/session'
import { stock, models } from '../shared/catalog'
import { events } from '../shared/race'
import { raceDriver } from './raceDriver'
import { Rival } from '../shared/rivals'
import { idle } from '../shared/physics'
await R.init()
for (const [id, model, pace, difficulty] of [
  [26, 3, 0.94, 1],
  [12, 1, 1, 2],
]) {
  if (process.argv[2] && Number(process.argv[2]) !== id) continue
  const s = new Session(stock(model), 'Balanced', 0, events[id], false, undefined, {
    hotRun: true,
    difficulty,
  })
  try {
    const r = s.run!,
      hot = s.hotRun!,
      q = s.pursuit!
    // The coastal junction needs a pilot that reads real traffic and picks its lane.
    // Any AI recovery invalidates the run, just as a player reset would.
    const trafficPilot = id === 12 ? new Rival(s.player, r, 1, difficulty) : undefined
    let dispatch = 0,
      peak = 0
    for (let frame = 0; frame < 22000 && !r.done && !s.complete && !r.resets; frame++) {
      const input = trafficPilot
        ? s.countdown > 0
          ? idle
          : trafficPilot.drive(s.cars, s.weather.wet)
        : raceDriver(s.player, r, frame, pace)
      s.tick(input)
      if (q.active && !dispatch) dispatch = s.time
      peak = Math.max(peak, q.unitCount)
    }
    console.log(
      JSON.stringify({
        id,
        difficulty,
        car: models[model].name,
        gates: r.gate,
        total: r.gates.length,
        dispatch: +dispatch.toFixed(2),
        peakPolice: peak,
        time: +s.time.toFixed(2),
        phase: hot.phase,
        position: hot.finish?.position,
        resets: r.resets,
      }),
    )
    assert.equal(r.gate, r.gates.length)
    assert.equal(hot.phase, 'escape')
    assert.equal(s.complete, false)
    assert.ok(dispatch > 0 && dispatch < r.time && peak > 0)
    assert.equal(r.resets, 0)
  } finally {
    s.dispose()
  }
}
