import assert from 'node:assert/strict'
import test from 'node:test'
import R from '#rapier'
import { RaceHost, type Notice } from '../shared/host'
import { events, kinds, autopilot, standings } from '../shared/race'
import { Session } from '../shared/session'
import { gridLane, strip } from '../shared/drag'
import { idle, step } from '../shared/physics'
import { venues, raceCapacity, type Lobby, type Result, type Snapshot } from '../shared/network'
import { packFrame, unpackFrame } from '../shared/raceWire'
import { Link } from '../src/client'
import { validFrame } from '../src/multiplayer/validation'
import { raceDriver } from '../scripts/raceDriver'
await R.init()
function start(id: number, n = 2, bots = 0) {
  let frame!: Snapshot, podium: Result[] | undefined, lobby!: Lobby
  const host = new RaceHost(
    id,
    (m: Notice) => {
      if (m.type === 'frame') frame = m.body
      else if (m.type === 'end') podium = m.body
      else if (m.type === 'start') lobby = structuredClone(m.body)
    },
    123,
  )
  for (let i = 0; i < n; i++) assert.ok(host.join('p' + i, 0))
  if (bots) assert.ok(host.setBots('p0', bots))
  for (let i = 0; i < n; i++) host.toggle('p' + i)
  for (let i = 0; i < n; i++) assert.ok(host.loaded('p' + i))
  const session = host.game!
  return { host, session, lobby, frame: () => frame, podium: () => podium }
}
test('all career race kinds available; entering and switching narrower grids obeys mode capacity', () => {
  assert.equal(venues.length, events.length)
  assert.equal(new Set(venues.map((i) => events[i].kind)).size, Object.keys(kinds).length)
  const h = new RaceHost(0, () => {}, 42)
  try {
    for (let i = 0; i < 3; i++) assert.ok(h.join('p' + i, 0))
    assert.ok(h.setBots('p0', 3))
    assert.equal(h.setEvent('p0', 11), false)
    assert.equal(h.lobby.racers.filter((d) => !d.bot).length, 3)
    assert.ok(h.setEvent('p0', 16))
    assert.equal(h.lobby.racers.length, 4)
    assert.equal(h.setBots('p0', 2), false)
    assert.equal(h.join('fourth', 0), false)
  } finally {
    h.dispose()
  }
})
test('all drag courses have identical along-course start with four distinct 4m lanes; each human controls its own launch', () => {
  for (const id of venues.filter((i) => events[i].kind === 'drag')) {
    const { host: h, session: s, frame } = start(id, 4)
    try {
      assert.equal(raceCapacity(id), 4)
      const route = s.run!.route
      for (let i = 0; i < 4; i++) {
        const p = route.nearest(s.cars[i])
        assert.ok(Math.abs(p.s - events[id].start) < 0.1)
        assert.ok(Math.abs(p.lane - strip[gridLane[i]]) < 0.1)
      }
      for (let tick = 0; tick < 400; tick++) {
        for (let i = 0; i < 4; i++)
          h.drive('p' + i, { ...idle, gas: i === 1 ? 0 : Number(tick >= 326), seq: tick, sent: tick })
        h.advance(step)
      }
      assert.equal(s.countdown, 0)
      assert.equal(s.time, 0)
      assert.ok(s.cars[0].rpm > 3900 && s.cars[1].rpm < 1500)
      for (let i = 0; i < 4; i++) h.drive('p' + i, { ...idle, gas: 1, seq: 400, sent: 400 })
      h.advance(step)
      assert.ok(s.runs[0].drag!.launch && !s.runs[1].drag!.launch)
      assert.ok(frame().states[0].mode?.launch === 1 && frame().states[1].mode?.launch === 0)
      const encoded = packFrame(
        frame(),
        h.lobby.racers.map((d) => d.id),
      )!
      assert.deepEqual(
        unpackFrame(
          encoded,
          h.lobby.racers.map((d) => d.id),
        ),
        frame(),
      )
    } finally {
      h.dispose()
    }
  }
})
test('actual drag completes with reliable once-only shift pulses and a driving bot', () => {
  const { host: h, session: s, podium } = start(16, 1, 1)
  try {
    for (let tick = 0; tick < 400; tick++) {
      h.drive('p0', { ...idle, gas: Number(tick >= 326), seq: tick, sent: tick })
      h.advance(step)
    }
    let held = 0
    for (let tick = 400; tick < 9000 && !h.ended; tick++) {
      const d = autopilot(s.player, s.run!, 3, 1)
      const seq = tick
      if (d.shift && !held) {
        assert.ok(h.pulse('p0', { seq, sent: seq, shift: d.shift }))
        assert.ok(!h.pulse('p0', { seq, sent: seq, shift: d.shift }))
      }
      held = d.shift ?? 0
      h.drive('p0', { ...d, shift: undefined, seq, sent: seq })
      h.advance(step)
    }
    assert.ok(podium())
    assert.ok(s.run!.done && !s.run!.failed && s.run!.drag!.shifts >= 2)
    assert.ok(s.runs[1].drag!.shifts >= 2)
    console.log(
      'actual drag',
      s.runs.map((r) => ({ time: r.time, failed: r.failed, shifts: r.drag!.shifts, score: r.score })),
    )
  } finally {
    h.dispose()
  }
})
test('score modes classify later high scorer ahead of early finisher, even after 31 seconds; replicas receive authoritative score & combo', () => {
  for (const id of [5, 2]) {
    const { host: h, session: s, lobby, frame, podium } = start(id, 2)
    const link = new Link({
      grid() {},
      start() {},
      finish() {},
      disconnected() {
        assert.fail('disconnect')
      },
    })
    try {
      link.receive('test', 'p1', { type: 'start', body: lobby })
      s.countdown = 0
      s.time = 10
      const [a, b] = s.runs
      a.done = true
      a.score = events[id].target + 20
      a.time = 10
      a.gate = a.gates.length
      a.progress = a.event.length
      a.position = 1
      b.score = events[id].target + 40
      b.time = 9
      if (b.drift) {
        b.drift.chain = 90
        b.drift.distance = 8
        b.drift.remaining = 1.5
      }
      // Isolate classification from motion: remaining driver can still score, does not get cut off.
      s.cars[1].body.setEnabled(false)
      h.advance(step)
      assert.ok(standings(b, a) < 0)
      assert.equal(frame().states[1].pos, 1)
      const ids = lobby.racers.map((d) => d.id)
      const unpacked = unpackFrame(packFrame(frame(), ids)!, ids)!
      assert.deepEqual(unpacked, frame())
      assert.ok(validFrame(unpacked, ids, a.gates.length))
      link.receive('test', 'p1', { type: 'frame', body: unpacked })
      assert.equal(link.s!.run!.score, b.score)
      if (b.drift) assert.equal(link.s!.run!.drift!.chain, 90)
      s.time = 42
      h.advance(step)
      assert.equal(h.ended, false)
      b.done = true
      b.time = 43
      b.gate = b.gates.length
      b.progress = b.event.length
      h.advance(step)
      assert.equal(podium()?.[0].id, 'p1')
      assert.equal(podium()?.[0].score, b.score)
    } finally {
      link.leave()
      link.s?.dispose()
      h.dispose()
    }
  }
})
test('drift bot earns real points from physical handbrake inputs; no score injection', () => {
  const { host: h, session: s } = start(5, 1, 1)
  try {
    for (let tick = 0; tick < 19000 && !h.ended; tick++) {
      const d = raceDriver(s.player, s.run!, tick)
      h.drive('p0', { ...d, seq: tick, sent: tick })
      h.advance(step)
    }
    console.log(
      'physical drift',
      s.runs.map((r) => ({
        score: r.score,
        done: r.done,
        failed: r.failed,
        progress: r.progress,
        time: r.time,
      })),
    )
    assert.ok(s.runs[1].score > 0)
  } finally {
    h.dispose()
  }
})
test('checkpoint limit extends, time expiry rejects late entrants; knockout eliminates once per interval independent of finishing seat', () => {
  for (const id of [1, 3, 7]) {
    const s = Session.grid(
      id,
      [
        { id: 'a', model: 0, ready: true },
        { id: 'b', model: 0, ready: true },
        { id: 'c', model: 0, ready: true },
      ],
      true,
    )
    try {
      s.countdown = 0
      if (id === 7) {
        for (let tick = 0; tick < 5801; tick++) s.tick(idle, [idle, idle, idle])
        assert.equal(s.eliminated, 2)
        assert.equal(s.runs.filter((r) => !r.failed).length, 1)
        assert.deepEqual(
          s.runs
            .filter((r) => r.failed)
            .sort(standings)
            .map((r) => r.position),
          [2, 3],
        )
      } else {
        for (const r of s.runs) r.time = r.limit
        s.tick(idle, [idle, idle, idle])
        assert.ok(s.runs.every((r) => r.done && r.failed))
      }
    } finally {
      s.dispose()
    }
  }
})
