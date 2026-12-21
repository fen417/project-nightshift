import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { stock } from '../shared/catalog'
import { autopilot, events } from '../shared/race'
import { Session } from '../shared/session'
import { idle } from '../shared/physics'
test('four-car sprint and knockout use physical drivers', async () => {
  await R.init()
  for (const id of [0, 7]) {
    const s = new Session(stock(), 'Balanced', 2, events[id])
    for (let i = 0; i < 15000 && !s.run!.done; i++) s.tick(autopilot(s.player, s.run!, 3, 1.1))
    console.log(
      events[id].title,
      s.runs.map((r) => [r.gate, Math.round(r.time), r.position, r.failed]),
    )
    assert.ok(s.run!.done)
    if (!id) assert.ok(s.runs.some((r) => r.gate === r.gates.length))
    else assert.ok(s.eliminated > 0)
    s.dispose()
  }
})
test('civilian vehicles turn at junctions, react and stay finite', async () => {
  await R.init()
  const s = new Session(stock(), 'Balanced', 0, undefined, true)
  let braking = false
  const drivers = s.traffic!.drivers,
    initial = drivers.map((d) => d.road)
  for (let i = 0; i < 1200; i++) {
    s.tick(idle)
    braking ||= drivers.some((d) => d.c.braking)
  }
  assert.ok(braking && drivers.some((d, i) => d.road !== initial[i]))
  assert.ok(s.cars.every((c) => Number.isFinite(c.x + c.z + c.y)))
  s.dispose()
})
