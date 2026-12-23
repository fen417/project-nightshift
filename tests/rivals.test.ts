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
    const s = new Session(stock(), 'Balanced', 2, events[id], false, undefined, { finishField: true })
    for (let i = 0; i < 18000 && s.runs.some((r) => !r.done); i++)
      s.tick(s.run!.done ? idle : autopilot(s.player, s.run!, 3, 1.1))
    console.log(
      events[id].title,
      s.runs.map((r) => [r.gate, Math.round(r.time), r.position, r.failed]),
    )
    assert.ok(s.run!.done)
    if (!id) {
      const bots = s.runs.slice(1)
      assert.equal(bots.length, 3)
      assert.ok(bots.every((r) => r.done && !r.failed && r.gate === r.gates.length && !r.resets))
      assert.ok(Math.min(...bots.map((r) => r.time)) < s.run!.time * 1.12)
    } else assert.ok(s.eliminated > 0)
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

test('physical opponents pass a stationary car on either racing line instead of waiting for a tow', async () => {
  await R.init()
  for (const lane of [-4.8, 4.6]) {
    const s = new Session(stock(), 'Balanced', 5, events[0])
    try {
      s.player.reset(s.run!.route.at(100, lane))
      s.player.body.setBodyType(R.RigidBodyType.Fixed, true)
      const passages: number[] = []
      for (let i = 0; i < 1400; i++) {
        s.tick(idle)
        for (const [j, rival] of s.runs.slice(1).entries()) {
          if (passages[j] === undefined && rival.progress > 100) {
            passages[j] = rival.route.nearest(s.cars[j + 1]).lane
          }
        }
      }
      assert.equal(passages.filter(Number.isFinite).length, 3)
      assert.ok(
        passages.every((actual) => Math.abs(actual - lane) > 2.15),
        'whole car cleared obstruction',
      )
      assert.ok(
        s.runs.slice(1).every((r) => r.progress > 175 && !r.hits && !r.resets),
        'no contact/tow',
      )
    } finally {
      s.dispose()
    }
  }
})

test('civilian highway traffic stays out of race scoring and out of peer grids', async () => {
  await R.init()
  for (const id of [6, 28]) {
    const s = new Session(stock(), 'Balanced', 0, events[id])
    const network = Session.grid(id, [{ id: 'a', model: 0, ready: true }])
    try {
      assert.equal(s.runs.length, 4)
      assert.equal(s.cars.length, 6)
      assert.equal(network.street, undefined)
      assert.equal(network.cars.length, network.runs.length)
      const route = s.run!.route
      const civilians = s.street!.cars
      const initial = civilians.map((c) => route.nearest(c))
      for (let tick = 0; tick < 400; tick++) s.tick(idle)
      const after = civilians.map((c) => route.nearest(c))
      assert.ok(after[0].s > initial[0].s + 5 && after[1].s < initial[1].s - 5)
      assert.ok(after[0].lane * after[1].lane < 0)
      assert.equal(s.eliminated, 0)
    } finally {
      s.dispose()
      network.dispose()
    }
  }
})

test('recovery attempts reverse before towing, never tows into a car or beyond a validated gate', async () => {
  await R.init()
  const s = new Session(stock(), 'Balanced', 0, events[0])
  try {
    const r = s.runs[1],
      ai = s.rivals[0],
      rival = s.cars[1]
    const first = r.gates[0]
    r.last = r.progress = first
    r.gate = 1
    rival.reset(r.route.at(first + 18, 15))
    s.player.reset(r.respawn)
    ai.drive(s.cars, 0)
    r.time = 1.5
    const escape = ai.drive(s.cars, 0)
    assert.equal(ai.state, 'recover')
    assert.ok(escape.brake > 0 && !escape.gas && !r.resets, 'backs out using ordinary inputs')
    r.time = 6
    const serial = rival.resetSerial
    ai.drive(s.cars, 0)
    assert.equal(rival.resetSerial, serial, 'blocked destination, keep trying without teleporting')
    s.player.body.setEnabled(false)
    r.time += 0.01
    ai.drive(s.cars, 0)
    assert.equal(r.resets, 1)
    assert.equal(r.gate, 1)
    assert.equal(r.progress, first - 3)
    const pose = r.route.nearest(rival)
    assert.ok(Math.abs(pose.s - (first - 3)) < 0.1)
  } finally {
    s.dispose()
  }
})
