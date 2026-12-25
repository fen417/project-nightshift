import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { stock } from '../shared/catalog'
import { autopilot, events, Run } from '../shared/race'
import { Session } from '../shared/session'
import { idle } from '../shared/physics'
import { Road } from '../shared/roads'
import { beginnerCompactSlot, Rival } from '../shared/rivals'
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
  // Keep the 0.20 straight as a paired control. The new legal shortcut
  // turns almost 90 degrees 30 m after the parked car, so also run that
  // live grid through the corner, not just to the obstruction.
  for (const fork of [undefined, events[0].fork])
    for (const lane of [-4.8, 4.6]) {
      const s = new Session(stock(), 'Balanced', 5, { ...events[0], fork })
      try {
        s.player.reset(s.run!.route.at(100, lane))
        s.player.body.setBodyType(R.RigidBodyType.Fixed, true)
        const passages: number[] = []
        for (let i = 0; i < (fork ? 1800 : 1400); i++) {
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
          s.runs.slice(1).every((r) => r.progress > (fork ? 240 : 175) && !r.hits && !r.resets),
          'no contact/tow',
        )
      } finally {
        s.dispose()
      }
    }
})

test('civilian highway traffic stays out of scoring in both solo and online grids', async () => {
  await R.init()
  for (const id of [6, 28]) {
    const s = new Session(stock(), 'Balanced', 0, events[id])
    const network = Session.grid(id, [{ id: 'a', model: 0, ready: true }])
    try {
      assert.equal(s.runs.length, 4)
      assert.equal(s.cars.length, 6)
      assert.ok(network.street)
      assert.equal(network.cars.length, network.runs.length + network.street?.cars.length)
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

test('beginner can race an untuned compact against its own class, not a moving difficulty target', async () => {
  await R.init()
  const s = new Session(stock(7), 'Balanced', 0, events[0], false, undefined, { difficulty: 0 })
  try {
    assert.deepEqual(
      s.cars.map((c) => c.build.id),
      [7, 9, 8, 7],
    )
    assert.equal(beginnerCompactSlot(s.player, events[0], 1, 0), undefined)
    assert.equal(beginnerCompactSlot(s.player, events[12], 0, 0), 7)
    assert.equal(beginnerCompactSlot(s.player, events[31], 0, 0), undefined)
    s.player.spec = { ...s.player.spec, hp: 140 }
    assert.equal(beginnerCompactSlot(s.player, events[0], 0, 0), undefined)
  } finally {
    s.dispose()
  }
})

test('a rival uses its own nitrous only on a free acceleration corridor', async () => {
  await R.init()
  const s = new Session(stock(), 'Balanced', 0, events[0])
  try {
    const road = new Road(
      [
        [0, 0],
        [0, 90],
        [0, 180],
        [0, 300],
      ],
      false,
    )
    const c = s.cars[1],
      blocker = s.cars[2]
    function demand(level: number, blocked = false, charge = 1, yaw = 0) {
      const run = new Run({ ...events[0], route: road, length: 285 })
      c.reset(road.at(60, -3.95))
      blocker.reset(road.at(76, -3.95))
      c.yaw += yaw
      c.speed = 20
      c.gear = 2
      c.nitroCharge = charge
      const ai = new Rival(c, run, 0, level)
      return ai.drive(blocked ? [c, blocker] : [c], 0).nitro
    }
    assert.equal(demand(1), true)
    assert.equal(demand(1, true), false, 'stopped car in the same lane')
    assert.equal(demand(1, false, 0.06), false, 'preserve last reserve rather than pulse')
    assert.equal(demand(1, false, 1, 0.25), false, 'not while making a large steering correction')
    assert.equal(demand(0), false, 'no NOS difficulty spike for new players')
  } finally {
    s.dispose()
  }
})

test('seeded airport and service traffic: distinct roles, both directions, brakes behind a stopped car', async () => {
  await R.init()
  const grid = [{ id: 'a', model: 0, ready: true }]
  for (const id of [17, 23]) {
    const create = (seed: number) =>
      new Session(stock(), 'Balanced', 0, events[id], false, undefined, { seed })
    const a = create(61),
      b = create(61),
      other = create(62),
      remote = Session.grid(id, grid)
    try {
      assert.equal(a.runs.length, 4)
      assert.equal(a.street!.cars.length, 3)
      assert.equal(remote.street!.cars.length, 3)
      assert.equal(remote.runs.length, 1)
      const identify = (s: Session) =>
        s.street!.cars.map((c) => [c.build.id, c.build.service, c.x, c.z, c.yaw, c.speed])
      assert.deepEqual(identify(a), identify(b))
      assert.notDeepEqual(identify(a), identify(other))
      assert.deepEqual(
        a
          .street!.cars.map((c) => c.build.service)
          .filter(Boolean)
          .sort(),
        ['maintenance', 'taxi'],
      )
      const route = a.run!.route
      const withTraffic = a.street!.cars.find(
        (c) => Math.cos(c.yaw - route.at(route.nearest(c).s).yaw) > 0.9,
      )!
      assert.ok(withTraffic)
      assert.ok(a.street!.cars.some((c) => Math.cos(c.yaw - route.at(route.nearest(c).s).yaw) < -0.9))
      const start = route.nearest(withTraffic)
      a.player.reset(route.at(start.s + 21, start.lane))
      a.player.body.setBodyType(R.RigidBodyType.Fixed, true)
      let braked = false
      for (let tick = 0; tick < 600; tick++) {
        a.street!.tick(a.cars)
        braked ||= withTraffic.braking
      }
      const gap = route.nearest(a.player).s - route.nearest(withTraffic).s
      assert.ok(
        braked && withTraffic.speed < 0.12 && gap > 4.1 && gap < 8,
        JSON.stringify({ id, gap, speed: withTraffic.speed, braked }),
      )
    } finally {
      a.dispose()
      b.dispose()
      other.dispose()
      remote.dispose()
    }
  }
})
