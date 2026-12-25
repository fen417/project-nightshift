import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { RaceHost, loadTimeoutSeconds, type Notice } from '../shared/host'
import {
  botId,
  maxRaceEntrants,
  networkVersion,
  venues,
  raceCapacity,
  colors,
  type Snapshot,
  type Result,
} from '../shared/network'
import { idle, step } from '../shared/physics'
import { Session } from '../shared/session'
import { autopilot } from '../shared/race'
import { Link } from '../src/client'
import { validFrame, validLobby, validPodium } from '../src/multiplayer/validation'
before(async () => {
  await R.init()
})
const cmd = { ...idle, gas: 1, seq: 1, sent: 1 }
test('capacity includes AI; stable bot seats, own model only, owner-only race and bot count, no stale ready state', () => {
  const h = new RaceHost(0, () => {})
  try {
    assert.ok(h.join('a', 7))
    assert.ok(h.join('b', 9))
    assert.equal(h.lobby.owner, 'a')
    assert.ok(!h.join(botId(1), 4))
    assert.ok(!h.setBots('b', 4))
    assert.ok(!h.setEvent('b', 12))
    for (const v of [-1, 0.4, 5, 6, NaN, '1']) assert.ok(!h.setBots('a', v))
    h.toggle('b')
    assert.ok(h.lobby.racers[1].ready)
    assert.ok(h.setBots('a', 4))
    assert.ok(!h.lobby.racers[1].ready)
    assert.equal(h.lobby.racers.length, 6)
    assert.ok(h.lobby.racers.slice(2).every((x) => x.bot && x.ready))
    assert.ok(!h.join('c', 2))
    assert.ok(!h.changeModel(botId(1), 5))
    assert.ok(!h.changeModel('b', { id: 'a', model: 0 }))
    assert.ok(!h.changeModel('b', 10.5))
    h.toggle('a')
    assert.ok(h.changeModel('b', 8))
    assert.ok(h.lobby.racers[0].ready)
    assert.deepEqual(
      h.lobby.racers.slice(0, 2).map((d) => d.model),
      [7, 8],
    )
    assert.ok(h.setEvent('a', 12))
    assert.equal(h.lobby.event, 12)
    assert.ok(!h.setEvent('a', 999))
    const ids = h.lobby.racers.slice(2).map((x) => x.id)
    h.setBots('a', 3)
    assert.ok(h.join('c', 1))
    assert.deepEqual(
      h.lobby.racers.slice(3).map((x) => x.id),
      ids.slice(0, 3),
    )
    assert.ok(validLobby(h.lobby, 'c'))
    assert.ok(!validLobby(h.lobby, botId(1)))
    h.leave('a')
    assert.equal(h.lobby.owner, 'b')
    assert.ok(!h.setBots('c', 1))
    assert.ok(h.setBots('b', 4))
    h.leave('b')
    h.leave('c')
    assert.equal(h.lobby.owner, '')
    assert.deepEqual(h.lobby.racers, [])
    assert.ok(h.join('new-owner', 0))
    assert.ok(h.setBots('new-owner', 5))
    h.toggle('new-owner')
    assert.ok(h.loading)
    assert.equal(h.game!.runs.length, 6)
    assert.ok(!h.changeModel('new-owner', 5))
    assert.ok(!h.setBots('new-owner', 0))
    assert.ok(!h.setEvent('new-owner', 4))
    assert.ok(!h.loaded(botId(1)))
    assert.ok(!h.drive(botId(4), cmd))
    assert.ok(h.loaded('new-owner'))
    assert.ok(!h.loading)
    assert.ok(!h.loaded('new-owner'))
  } finally {
    h.dispose()
  }
})
test('car changes preserve each ready state while settings and roster changes invalidate readiness', () => {
  const host = new RaceHost(0, () => {})
  try {
    host.join('a', 0, undefined, 'Тень')
    host.join('b', 1, undefined, 'Быстрый')
    host.join('c', 2, undefined, '<b>Кот</b>')
    host.setBots('a', 2)
    const revision = host.lobby.revision!
    assert.deepEqual(host.lobby.racers.slice(0,3).map(d => d.name), ['Тень', 'Быстрый', 'bКотb'])
    assert.ok(host.setReady('a', { revision, ready: true }))
    assert.ok(host.setReady('a', { revision, ready: true }))
    assert.ok(host.setReady('b', { revision, ready: true }))
    assert.ok(host.changeModel('c', 2))
    assert.equal(host.lobby.revision, revision)
    assert.ok(host.lobby.racers[0].ready && host.lobby.racers[1].ready)
    assert.ok(!host.changeModel('c', 1000))
    assert.equal(host.lobby.revision, revision)
    assert.ok(host.changeModel('a', 6))
    assert.ok(host.changeModel('c', 3))
    assert.ok(host.lobby.revision! > revision)
    assert.deepEqual(host.lobby.racers.slice(0, 3).map(d => d.ready), [true,true,false])
    assert.ok(host.lobby.racers.slice(3).every(d => d.ready))
    assert.equal(host.setReady('a', { revision, ready: true }), false)
    assert.equal(host.setReady('b', null), false)
    assert.equal(host.setReady(botId(1), {revision: host.lobby.revision, ready: false}), false)
    assert.deepEqual(host.lobby.racers.slice(0, 3).map(d => d.ready), [true,true,false])
    for (const {id} of host.lobby.racers.slice(0,3)) {
      assert.ok(host.setReady(id, {revision: host.lobby.revision, ready: true}))
    }
    assert.ok(host.game && host.loading)
  } finally { host.dispose() }
})
test('loading heartbeat refreshes the watchdog with an identical timestamp; slow seat holds all motion and green', () => {
  let clock = 10,
    starts = 0,
    last: Snapshot | undefined,
    acks = 0
  const l = new Link(
    {
      grid() {},
      start() {
        starts++
      },
      finish() {},
      disconnected() {},
    },
    () => clock,
  )
  const h = new RaceHost(0, (n) => {
    if (n.type === 'frame') last = n.body
    l.receive('r', 'a', n)
  })
  try {
    h.join('a', 7)
    h.join('b', 8)
    h.setBots('a', 2)
    h.toggle('a')
    h.toggle('b')
    const s = h.game!,
      poses = s.cars.map((c) => [c.x, c.z])
    Object.assign(l, {
      connection: {
        loaded() {
          acks++
        },
        close() {},
      },
    })
    l.loaded()
    l.loaded()
    assert.equal(acks, 1)
    assert.ok(h.loaded('a'))
    assert.ok(h.loaded('a'))
    assert.ok(!h.loaded('not-a-seat'))
    assert.ok(!h.drive('a', cmd))
    assert.ok(!h.drive(botId(1), cmd))
    for (let i = 0; i < 100; i++) {
      clock += 80
      h.advance(0.08)
      l.predict(cmd)
    }
    assert.equal(starts, 1)
    assert.ok(l.loading)
    assert.equal(l.received, clock)
    assert.ok(acks > 2)
    assert.deepEqual([last!.clock, last!.countdown, last!.loaded, last!.required], [0, 4, 1, 2])
    assert.deepEqual(
      s.cars.map((c) => [c.x, c.z]),
      poses,
    )
    assert.ok(h.loaded('b'))
    h.advance(0.004) // stamp still -4: must process barrier release even before a fixed tick
    assert.ok(!l.loading && !h.loading)
    assert.equal(s.countdown, 4)
    h.advance(0.04)
    assert.ok(s.countdown < 4)
    l.receive('r', 'a', {
      type: 'frame',
      body: { ...last!, clock: 0, countdown: 4, loading: true, loaded: 1, required: 2 },
    })
    assert.ok(!l.loading)
  } finally {
    l.leave()
    l.s?.dispose()
    h.dispose()
  }
})
test('pre-green timeout cancels without a podium; a disconnected seat cannot block prepared humans or bots', () => {
  for (const bots of [0, 1]) {
    let end = '',
      payouts = 0
    const h = new RaceHost(0, (n) => {
      if (n.type === 'cancel') end = n.body
      if (n.type === 'end') payouts++
    })
    try {
      h.join('a', 0)
      h.join('b', 1)
      h.setBots('a', bots)
      h.toggle('a')
      h.toggle('b')
      h.loaded('a')
      if (!bots) {
        h.advance(loadTimeoutSeconds + 0.1)
        assert.equal(end, 'load-timeout')
        assert.ok(h.ended)
      } else {
        h.leave('b')
        assert.ok(!h.loading && !h.ended)
        assert.ok(h.game!.runs[1].failed)
        assert.ok(!h.drive('b', cmd))
        h.advance(0.04)
        assert.ok(h.game!.countdown < 4)
      }
      assert.equal(payouts, 0)
    } finally {
      h.dispose()
    }
  }
})
test('six physical seats are distinct everywhere; public frames and standings accept exactly the known roster', () => {
  const drivers = Array.from({ length: maxRaceEntrants }, (_, i) => ({ id: 'p' + i, model: i, ready: true }))
  for (const id of venues) {
    const cap=raceCapacity(id), s = Session.grid(id, drivers.slice(0,cap))
    try {
      assert.equal(new Set(s.cars.slice(0,s.runs.length).map((c) => c.build.paint)).size, cap)
      assert.equal(new Set(colors).size, 6)
      for (let i = 0; i < cap; i++)
        for (let j = i + 1; j < cap; j++)
          assert.ok(
            Math.hypot(s.cars[i].x - s.cars[j].x, s.cars[i].z - s.cars[j].z) > (cap===4?3.8:4.2),
            'overlap on ' + id,
          )
    } finally {
      s.dispose()
    }
  }
  assert.ok(
    !validLobby(
      {
        owner: 'p0',
        courseVersion: networkVersion,
        event: 0,
        racers: [...drivers, { id: 'p6', model: 0, ready: true }],
      },
      'p0',
    ),
  )
})
test('two human input seats and four actual 100 Hz AI drivers race to finite classified results', () => {
  let podium: Result[] | undefined, state: Snapshot | undefined
  const h = new RaceHost(
    0,
    (n: Notice) => {
      if (n.type === 'end') podium = n.body
      else if (n.type === 'frame') state = n.body
    },
    232,
  )
  try {
    h.join('a', 0)
    h.join('b', 0)
    h.setBots('a', 4)
    h.toggle('a')
    h.toggle('b')
    h.loaded('a')
    h.loaded('b')
    const s = h.game!,
      order = h.lobby.racers.map((d) => d.id),
      peak = s.runs.map(() => 0)
    for (let i = 0; !h.ended && i < 6200; i++) {
      for (let j = 0; j < 2; j++)
        h.drive(order[j], { ...autopilot(s.cars[j], s.runs[j], j, 1), seq: i, sent: i * 40 })
      h.advance(step * 4)
      s.cars.slice(0,s.runs.length).forEach((c, i) => (peak[i] = Math.max(peak[i], c.groundSpeed)))
    }
    console.log('six-seat authoritative race', JSON.stringify({ peak, results: podium }))
    assert.ok(podium && validPodium(podium, order))
    assert.ok(validFrame(state!, order, s.run!.gates.length))
    assert.ok(peak.slice(2).every((v) => v > 12))
    assert.ok(s.runs.slice(2).every((r) => r.gate > 0))
    assert.ok(podium.filter((x) => !x.failed && x.id.startsWith('ai-')).length >= 3)
    assert.deepEqual(
      podium.map((r) => r.pos),
      [1, 2, 3, 4, 5, 6],
    )
    assert.ok(podium.every((r) => Number.isFinite(r.prize)))
  } finally {
    h.dispose()
  }
})
