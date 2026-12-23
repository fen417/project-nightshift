import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import R from '#rapier'
import { HumanTurnSignal, deliberateTurn } from '../shared/vehicle/turnSignal'
import { Controls } from '../src/input'
import { settings } from '../src/settings'
import { stock } from '../shared/catalog'
import { idle } from '../shared/physics'
import { Session } from '../shared/session'
import { events } from '../shared/race'
import { RaceHost, validInput, type Notice } from '../shared/host'
import { validFrame } from '../src/multiplayer/validation'
import { Tape } from '../src/replay/tape'
before(async () => {
  await R.init()
})
test('a held turn needs 1.20 continuous seconds, flashes immediately, stops on release/reversal', () => {
  const t = new HumanTurnSignal()
  const hold = (steer: number, ticks: number) =>
    Array.from({ length: ticks }, () => {
      t.tick({ steer })
      return t.lit
    })
  assert.ok(hold(0.65, 500).every((x) => x === 0))
  for (let i = 0; i < 4; i++) assert.ok([...hold(-1, 55), ...hold(1, 55)].every((x) => x === 0))
  t.reset()
  assert.ok(hold(-1, 119).every((x) => x === 0))
  assert.ok(hold(0, 1).every((x) => x === 0))
  assert.ok(hold(-1, 119).every((x) => x === 0))
  assert.deepEqual(hold(-1, 35), Array(35).fill(-1))
  assert.deepEqual(hold(-1, 35), Array(35).fill(0))
  assert.equal(hold(-1, 1)[0], -1)
  assert.ok(hold(1, 119).every((x) => x === 0))
  assert.equal(hold(1, 1)[0], 1)
  assert.equal(hold(0.2, 1)[0], 0)
  assert.ok(hold(1, 119).every((x) => x === 0))
})
test('digital, touch and analogue use real held input rather than a buffered tap or amplified wheel angle', () => {
  const c = new Controls()
  const saved = settings.sensitivity,
    dz = settings.dead
  let axis = 0
  c.gamepad = () => ({ axes: [axis], buttons: [] }) as unknown as Gamepad
  const side = () => {
    const i = c.sample()
    return i.turnIntent ?? deliberateTurn(i.steer)
  }
  try {
    settings.sensitivity = 0.3
    settings.dead = 0.1
    c.press(settings.keys.left)
    assert.equal(c.sample().steer, -0.3)
    assert.equal(side(), -1)
    c.keys.clear()
    assert.equal(side(), 0)
    c.clear()
    c.press('right', true)
    assert.equal(side(), 1)
    c.touch.clear()
    assert.equal(side(), 0)
    c.clear()
    settings.sensitivity = 1.4
    axis = 0.65
    assert.ok(c.sample().steer > 0.68)
    assert.equal(side(), 0)
    settings.sensitivity = 0.3
    axis = -0.96
    assert.ok(c.sample().steer > -0.3)
    assert.equal(side(), -1)
    axis = 0.05
    assert.equal(side(), 0)
  } finally {
    settings.sensitivity = saved
    settings.dead = dz
  }
})
test('session arms only humans; towing cancels a hold and seeking a replay restores the actual light, not an angle', () => {
  const event = events[0],
    s = new Session(stock(), 'Balanced', 0, event),
    copy = new Session(stock(), 'Balanced', 0, event)
  try {
    s.countdown = 0
    const tape = new Tape(s, 110)
    assert.equal(s.cars[1].turnSignal, undefined)
    for (let n = 0; n < 192; n++) {
      const i = { ...idle, steer: 1 }
      s.tick(i)
      tape.record(s, i)
    }
    assert.equal(s.player.turnSignal!.lit, 1)
    for (const [time, side] of [
      [1.24, 1],
      [1.16, 0],
      [1.6, 0],
      [1.92, 1],
      [0.76, 0],
    ]) {
      tape.read(time, copy)
      assert.equal(copy.player.turnSignal!.lit, side, 'sample ' + time)
    }
    s.reset()
    assert.equal(s.player.turnSignal!.lit, 0)
    for (let i = 0; i < 100; i++) s.tick({ ...idle, steer: 1 })
    assert.equal(s.player.turnSignal!.lit, 0)
  } finally {
    s.dispose()
    copy.dispose()
  }
})
test('network authority times the remote driver intention; new cosmetic state is optional in 0.21 frames', () => {
  let note: Notice | undefined
  const h = new RaceHost(0, (n) => {
    note = n
  })
  try {
    for (const id of ['self', 'other']) h.join(id, 0)
    for (const id of ['self', 'other']) h.toggle(id)
    for (const id of ['self', 'other']) h.loaded(id)
    const s = h.game!
    s.countdown = 0
    for (let n = 0; n < 30; n++) {
      h.drive('other', { ...idle, steer: -0.3, turnIntent: -1, seq: n + 1, sent: n })
      h.advance(0.04)
    }
    assert.ok(note?.type === 'frame')
    const f = note.body,
      order = ['self', 'other'],
      gates = s.run!.gates.length
    assert.equal(f.states[1].turnLamp, -1)
    assert.equal(f.states[0].turnLamp, 0)
    assert.ok(validFrame(f, order, gates))
    delete f.states[1].turnLamp
    assert.ok(validFrame(f, order, gates))
    assert.equal(validInput({ ...idle, turnIntent: 1.5, seq: 10, sent: 4 }), false)
    h.drive('other', { ...idle, turnIntent: 0, seq: 80, sent: 42 })
    h.advance(0.04)
    assert.equal(s.cars[1].turnSignal!.lit, 0)
  } finally {
    h.dispose()
  }
})

test('release and re-press between steps cannot accumulate separate taps into a continuous hold', () => {
  for (const touch of [false, true]) {
    const c = new Controls(),
      t = new HumanTurnSignal()
    c.gamepad = () => undefined
    const key = touch ? 'right' : settings.keys.right
    c.press(key, touch)
    const tick = () => {
      t.tick(c.sample())
      c.consumed()
      return t.lit
    }
    for (let i = 0; i < 110; i++) assert.equal(tick(), 0)
    for (let n = 0; n < 4; n++) {
      ;(touch ? c.touch : c.keys).delete(key)
      c.press(key, touch)
      // Multiple render-only samples must not consume the release before a tick.
      c.sample()
      c.sample()
      assert.equal(tick(), 0)
      for (let i = 0; i < 75; i++) assert.equal(tick(), 0)
    }
    for (let i = 0; i < 44; i++) assert.equal(tick(), 0)
    assert.equal(tick(), 1)
  }
})
