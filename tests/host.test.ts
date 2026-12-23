import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { idle } from '../shared/physics'
import { courseVersion, networkVersion } from '../shared/network'
import { RaceHost, validInput, type Notice } from '../shared/host'
import { validFrame, validLobby, validPodium } from '../src/multiplayer/validation'
import { autopilot } from '../shared/race'

before(async () => {
  await R.init()
})
const cmd = { ...idle, gas: 1, seq: 1, sent: 50 }

test('accepts only finite, bounded controls and valid seat assignments', () => {
  for (const data of [
    undefined,
    '',
    null,
    {},
    { ...cmd, seq: 1.1 },
    { ...cmd, sent: Infinity },
    { ...cmd, gas: 1.01 },
    { ...cmd, brake: -1 },
    { ...cmd, steer: NaN },
    { ...cmd, hand: 0 },
    { ...cmd, reset: 'yes' },
  ]) {
    assert.equal(validInput(data), false)
  }
  assert.ok(validInput({ ...cmd, reset: true, steer: -1 }))
  const host = new RaceHost(99, () => {})
  assert.equal(host.lobby.event, 0)
  assert.ok(host.join('a', -42))
  assert.equal(host.lobby.racers[0].model, 0)
  host.toggle('a')
  assert.ok(!host.game)
  assert.ok(!host.join('a', 1))
  for (const id of ['b', 'c', 'd', 'e', 'f']) assert.ok(host.join(id, 1))
  assert.ok(!host.join('g', 1))
  assert.equal(host.lobby.courseVersion, networkVersion)
  assert.notEqual(networkVersion, courseVersion)
  assert.ok(!validLobby({ ...host.lobby, courseVersion }, 'b'))
  assert.ok(validLobby(host.lobby, 'b'))
  assert.ok(!validLobby(host.lobby, 'z'))
  host.leave('b')
  assert.ok(!host.lobby.racers.some((d) => d.ready))
  for (const id of ['a', 'c', 'd', 'e', 'f']) host.toggle(id)
  assert.ok(host.game)
  assert.ok(!host.join('g', 1))
  host.dispose()
  assert.ok(!host.join('g', 1))
})

function start(emit: (n: Notice) => void) {
  const h = new RaceHost(0, emit)
  for (const id of ['a', 'b']) h.join(id, 0)
  for (const id of ['a', 'b']) h.toggle(id)
  for (const id of ['a', 'b']) h.loaded(id)
  for (let i = 0; i < 101; i++) h.advance(0.04)
  return h
}
test('ignores claimed pose, finish, duplicate input, stale throttle and commands after leaving', () => {
  const h = start(() => {})
  const game = h.game!
  const [a, b] = game.cars
  assert.ok(!h.drive('unknown', cmd))
  assert.ok(h.drive('a', { ...cmd, x: 10000, done: true, id: 'b', gate: 90 }))
  assert.ok(!h.drive('a', cmd))
  for (let i = 0; i < 15; i++) h.advance(0.04)
  assert.ok(a.speed > 1 && a.x < 10 && !game.runs[0].done && game.runs[0].gate === 0)
  assert.ok(Math.abs(b.speed) < 0.1)
  const coast = a.speed
  for (let i = 0; i < 40; i++) h.advance(0.04)
  assert.ok(a.speed < coast + 0.2)
  h.leave('a')
  assert.ok(game.runs[0].failed && !a.body.isEnabled())
  assert.ok(!h.drive('a', { ...cmd, seq: 200 }))
  h.dispose()
})
test('driver can finish, absent car times out after 30 seconds, awards are emitted once', () => {
  const order = ['a', 'b']
  let lastFrame = 0,
    ends = 0,
    finish = 0
  const h = start((notice) => {
    if (notice.type === 'frame') {
      const f = notice.body
      assert.ok(validFrame(f, order, 30))
      assert.ok(!validFrame({ ...f, states: [f.states[0], f.states[0]] }, order, 30))
      assert.ok(f.clock >= lastFrame)
      lastFrame = f.clock
      if (!finish && f.states[0].done) finish = f.clock
    }
    if (notice.type === 'end') {
      ends++
      assert.ok(validPodium(notice.body, order))
      assert.deepEqual(
        notice.body.map((d) => [d.id, d.pos, d.failed, d.prize]),
        [
          ['a', 1, false, 1800],
          ['b', 2, true, 0],
        ],
      )
      assert.ok(finish > 15 && lastFrame - finish >= 30 && lastFrame - finish < 30.1)
    }
  })
  const s = h.game!
  for (let seq = 1; seq <= 2500; seq++) {
    if (!s.run!.done) h.drive('a', { ...autopilot(s.player, s.run!, 0), seq, sent: seq * 40 })
    h.advance(0.04)
  }
  assert.equal(ends, 1)
  h.dispose()
})

test('a dropped driver coasts immediately and needs a newer command to resume', () => {
  const h = start(() => {})
  try {
    const c = h.game!.player
    assert.ok(h.drive('a', cmd))
    for (let i = 0; i < 38; i++) h.advance(0.04)
    assert.ok(h.drive('a', { ...cmd, seq: 2 }))
    const before = c.speed
    h.coast('a')
    assert.ok(!h.drive('a', { ...cmd, seq: 2 }))
    for (let i = 0; i < 11; i++) h.advance(0.04)
    assert.ok(c.speed < before)
    assert.ok(c.body.isEnabled() && !h.game!.run!.done)
    assert.ok(h.drive('a', { ...cmd, seq: 3 }))
    for (let i = 0; i < 11; i++) h.advance(0.04)
    assert.ok(c.speed > before)
  } finally {
    h.dispose()
  }
})
