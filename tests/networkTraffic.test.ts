import test from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { getMessageBytes, Protocol } from '@colyseus/core'
import { RaceHost, type Notice } from '../shared/host'
import { publicTrafficPattern } from '../shared/raceTraffic'
import { raceCapacity } from '../shared/network'
import { Session } from '../shared/session'
import { idle } from '../shared/physics'
import { networkVersion, venues, type CivilianState, type Snapshot } from '../shared/network'
import { packFrame, unpackFrame } from '../shared/raceWire'
import { distance } from '../shared/roads'
import { Link } from '../src/client'
import { validFrame, validPodium } from '../src/multiplayer/validation'
const drivers = Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, model: i, ready: true, bot: i >= 4 }))
test('sparse deterministic civilian grid, safely away from racers on all eligible routes', async () => {
  await R.init()
  for (const event of venues) {
    const cap=raceCapacity(event), a = Session.grid(event, drivers.slice(0,cap), true),
      b = Session.grid(event, drivers.slice(0,cap))
    try {
      assert.equal(a.runs.length, cap)
      assert.equal(b.runs.length, cap)
      assert.deepEqual(a.street?.snapshot(), b.street?.snapshot())
      const n = a.street?.cars.length ?? 0
      assert.equal(n, publicTrafficPattern(event) ? event === 17 || event === 23 ? 3 : 2 : 0, 'event ' + event)
      assert.equal(a.cars.length, cap + n)
      for (const c of a.street?.cars ?? []) {
        assert.equal(c.body.bodyType(), R.RigidBodyType.KinematicPositionBased)
        assert.ok(a.cars.slice(0, cap).every((r) => distance(r, c) >= 120))
        assert.notEqual(c.body.collider(0).collisionGroups(), 0)
      }
    } finally {
      a.dispose()
      b.dispose()
    }
  }
})
test('4 humans plus 2 bots share one civilian stream through fresh codec and ordered snapshots, never seats or standings', async () => {
  await R.init()
  const ids = ['human-0', 'human-1', 'human-2', 'human-3']
  let now = 0,
    frame: Snapshot | undefined
  const links = ids.map(
    () =>
      new Link(
        {
          start() {},
          grid() {},
          finish() {},
          disconnected() {
            assert.fail('disconnected')
          },
        },
        () => now,
      ),
  )
  const h = new RaceHost(
    17,
    (n: Notice) => {
      if (n.type === 'frame') frame = n.body
      const roster = h.lobby.racers.map((d) => d.id)
      links.forEach((link, i) => {
        const body =
          n.type === 'frame' && !n.body.loading && i % 2
            ? { type: 'frame' as const, body: unpackFrame(packFrame(n.body, roster)!, roster)! }
            : structuredClone(n)
        link.receive('r', ids[i], body)
      })
    },
    23,
  )
  try {
    ids.forEach((id, i) => assert.ok(h.join(id, i)))
    assert.ok(h.setBots(ids[0], 2))
    ids.forEach((id) => h.toggle(id))
    const auth = h.game!
    const roster = h.lobby.racers.map((d) => d.id)
    const initial = auth.street!.snapshot()
    assert.equal(roster.length, 6)
    assert.ok(links.every((l) => l.order.length === 6 && l.s!.runs.length === 6 && l.s!.cars.length === 9 + (auth.racePolice?.cars.length ?? 0)))
    ids.forEach((id) => h.loaded(id))
    for (let n = 0; n < 150; n++) {
      now += 40
      ids.forEach((id) => h.drive(id, { ...idle, gas: 1, seq: n, sent: now }))
      h.advance(0.04)
      for (let t = 0; t < 4; t++) links.forEach((l) => l.predict({ ...idle, gas: 1 }))
    }
    assert.ok(frame && frame.clock > 1 && frame.traffic?.length === 3)
    assert.equal(frame!.states.length, 6)
    assert.ok(
      validFrame(
        frame!,
        roster,
        auth.run!.gates.length,
        initial.map((c) => c.model),
      ),
    )
    assert.ok(distance(frame!.traffic![0], initial[0]) > 1)
    for (const l of links) assert.deepEqual(l.latest?.traffic, frame!.traffic)
    for (const l of links) {
      for (const [i, c] of l.s!.street!.cars.entries()) {
        const state: CivilianState = frame!.traffic![i]
        assert.equal(c.build.id, state.model)
        assert.equal(c.body.isEnabled(), state.enabled)
        assert.equal(c.braking, state.brake)
        assert.equal(c.body.collider(0).collisionGroups(), 0)
        assert.ok(distance(c, state) < 2.4, 'bounded civil interpolation')
      }
      assert.ok(
        !validPodium(
          [...roster, 'traffic-0'].map((id, i) => ({ id, pos: i + 1, time: 1, prize: 0, failed: false })),
          l.order,
        ),
      )
    }
    const malformed = structuredClone(frame!)
    malformed.traffic![0].model = 999
    assert.ok(
      !validFrame(
        malformed,
        roster,
        auth.run!.gates.length,
        initial.map((c) => c.model),
      ),
    )
    assert.ok(
      !validFrame(
        { ...frame!, traffic: undefined },
        roster,
        auth.run!.gates.length,
        initial.map((c) => c.model),
      ),
    )
    const plain = { ...frame!, traffic: undefined }
    delete plain.traffic
    const bareWire = packFrame(plain, roster)!.byteLength
    const trafficWire = packFrame(frame!, roster)!.byteLength
    assert.equal(trafficWire - bareWire, 3 * 58)
    assert.equal(trafficWire, 1000 + (3 + (frame!.police?.length ?? 0)) * 58)
    console.log(
      'six-seat snapshot bytes',
      JSON.stringify({
        traffic: frame!.traffic!.length,
        binaryBefore: bareWire,
        binaryAfter: trafficWire,
        colyseusBefore: getMessageBytes.raw(Protocol.ROOM_DATA, 'frame', plain).length,
        colyseusAfter: getMessageBytes.raw(Protocol.ROOM_DATA, 'frame', frame!).length,
      }),
    )
    assert.equal(networkVersion, 19)
    // Actual disabled kinematic slot is carried over the next authoritative stream.
    auth.street!.cars[0].body.setEnabled(false)
    now += 40
    h.advance(0.04)
    links.forEach((l) => l.predict(idle))
    assert.ok(links.every((l) => !l.s!.street!.cars[0].body.isEnabled()))
  } finally {
    links.forEach((l) => {
      l.leave()
      l.s?.dispose()
    })
    h.dispose()
  }
})

test('actual host Rapier collision with a civilian, not an independent client obstacle', async () => {
  await R.init()
  const h = Session.grid(0, drivers.slice(0, 2), true)
  try {
    h.countdown = 0
    const car = h.player,
      civil = h.street!.cars[0]
    // Stage a physical approach. The civilian's lane state and controller are
    // untouched; it continues advancing normally on the authority's 100Hz clock.
    car.reset({
      x: civil.x - Math.sin(civil.yaw) * 6.5,
      z: civil.z - Math.cos(civil.yaw) * 6.5,
      yaw: civil.yaw,
    })
    car.speed = 28
    car.body.setLinvel({ x: Math.sin(car.yaw) * 28, y: 0, z: Math.cos(car.yaw) * 28 }, true)
    for (const t of car.tires) t.speed = 28
    let hit = 0,
      impact = 0
    for (let i = 0; i < 110; i++) {
      h.tick(idle, [{ ...idle, gas: 1 }, idle])
      hit = Math.max(hit, car.collision)
      impact = Math.max(impact, car.impact)
    }
    assert.ok(hit > 1.5 && impact > 0.08, 'real authority collision: ' + JSON.stringify({ hit, impact }))
    assert.equal(h.runs.length, 2)
    assert.equal(civil.body.bodyType(), R.RigidBodyType.Dynamic)
    assert.ok(civil.speed > 12, 'contact imparted real forward momentum')
    console.log('authoritative civilian contact', JSON.stringify({ hit, impact }))
  } finally {
    h.dispose()
  }
})
