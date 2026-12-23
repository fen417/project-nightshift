import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { Car, step, idle, type Input } from '../shared/physics'
import { stepNitro, nitroRules as n } from '../shared/vehicle/nitro'
import { Controls } from '../src/input'
import { defaults, restoreSettings } from '../src/settings'
import { RaceHost, validInput, type Notice } from '../shared/host'
import { validFrame } from '../src/multiplayer/validation'
import { Session } from '../shared/session'
import { events } from '../shared/race'
import { Tape } from '../src/replay/tape'

before(async () => {
  await R.init()
})
test('finite nitro: spool, paid tail, no hold-to-refill or stationary refill, timed moving recovery', () => {
  const s = { nitroCharge: 1, nitroDelay: 0, nitroLevel: 0 }
  let integral = 0
  const tick = (held: boolean, rolling = true, can = true) => {
    const drive = stepNitro(s, step, held, rolling, can)
    integral += ((drive - 1) * step) / n.extraDrive
    assert.ok(s.nitroCharge >= 0 && s.nitroCharge <= 1 && s.nitroLevel >= 0 && s.nitroLevel <= 1)
  }
  tick(true)
  assert.ok(s.nitroLevel > 0 && s.nitroLevel < 0.05)
  for (let i = 0; i < 40; i++) tick(true)
  assert.equal(s.nitroLevel, 1)
  const charge = s.nitroCharge
  tick(false)
  assert.ok(s.nitroLevel > 0 && s.nitroLevel < 1 && s.nitroCharge < charge)
  for (let i = 0; i < 3000; i++) tick(true)
  assert.equal(s.nitroLevel, 0)
  assert.equal(s.nitroCharge, 0)
  assert.ok(Math.abs(integral - n.duration) < 1e-7)
  for (let i = 0; i < 290; i++) tick(false)
  assert.equal(s.nitroCharge, 0)
  for (let i = 0; i < 1000; i++) tick(false, false)
  assert.equal(s.nitroCharge, 0)
  for (let i = 0; i < 50; i++) tick(false)
  const small = s.nitroCharge
  tick(true)
  assert.ok(small > 0 && small < n.startCharge)
  assert.equal(s.nitroLevel, 0)
  for (let i = 0; i < 2300; i++) tick(false)
  assert.equal(s.nitroCharge, 1)
  tick(true, true, false)
  assert.equal(s.nitroCharge, 1)
})

test('wheel-driven nitro beats the stock exit speed on every drivetrain; reset does not refill', () => {
  const results = []
  for (const id of [0, 1, 3, 7]) {
    const speeds = []
    for (const nitro of [false, true]) {
      const w = new R.World({ x: 0, y: -9.81, z: 0 })
      w.timestep = step
      const c = new Car(w, stock(id), { x: 0, z: 0, yaw: 0 })
      try {
        const tick = (input: Input) => {
          c.before(input, 0)
          w.step()
          c.after()
        }
        let count = 0
        while (c.speed * 3.6 < 80 && count++ < 2400) tick({ ...idle, gas: 1 })
        assert.ok(count < 2400)
        for (let i = 0; i < 300; i++) tick({ ...idle, gas: 1, nitro })
        speeds.push(c.groundSpeed * 3.6)
        assert.equal(c.nitroActive, nitro)
        const q = c.nitroCharge
        c.reset({ x: 0, z: 0, yaw: 0 })
        assert.equal(c.nitroCharge, q)
        assert.equal(c.nitroLevel, 0)
        for (let i = 0; i < 20; i++) tick({ ...idle, nitro: true })
        assert.equal(c.nitroCharge, q)
      } finally {
        w.free()
      }
    }
    results.push({ model: stock(id).id, base: speeds[0].toFixed(1), boost: speeds[1].toFixed(1) })
    assert.ok(speeds[1] > speeds[0] + 2, JSON.stringify(results))
  }
  console.log('Stock, dry, 80 km/h + 3 s of throttle (km/h):', results)
})

test('keyboard, assigned touch control and LB request nitro; drag keeps LB as a downshift', () => {
  const c = new Controls()
  c.gamepad = () => undefined
  c.press('ShiftLeft')
  assert.equal(c.sample().nitro, true)
  c.clear()
  c.press('nitro', true)
  assert.equal(c.sample().nitro, true)
  c.clear()
  c.gamepad = () =>
    ({
      axes: [0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ value: +(i === 4), pressed: i === 4 })),
    }) as unknown as Gamepad
  assert.equal(c.sample().nitro, true)
  assert.equal(c.sample(true).nitro, undefined)
  assert.equal(c.sample(true).shift, -1)
  const legacy = structuredClone(defaults)
  legacy.keys.hand = 'ShiftLeft'
  delete (legacy.keys as Partial<typeof legacy.keys>).nitro
  const saved = restoreSettings(legacy)
  assert.equal(saved.keys.hand, 'ShiftLeft')
  assert.notEqual(saved.keys.nitro, 'ShiftLeft')
  assert.equal(new Set(Object.values(saved.keys)).size, Object.keys(saved.keys).length)
})

test('host consumes authoritative boost, rejects malformed control and resource snapshots', () => {
  let notice: Notice | undefined
  const h = new RaceHost(0, (n) => {
    notice = n
  })
  try {
    for (const id of ['p', 'q']) h.join(id, 0)
    for (const id of ['p', 'q']) h.toggle(id)
    for (const id of ['p', 'q']) h.loaded(id)
    const s = h.game!,
      c = s.player
    s.countdown = 0
    let seq = 0
    const drive = (nitro: boolean) => {
      for (const id of ['p', 'q'])
        assert.ok(
          h.drive(id, {
            ...idle,
            gas: +(id === 'p'),
            nitro: id === 'p' && nitro,
            seq: ++seq,
            sent: seq,
            nitroCharge: 99,
          }),
        )
      h.advance(0.04)
    }
    for (let i = 0; i < 100 && c.speed < 12; i++) drive(false)
    assert.ok(c.speed >= 12)
    for (let i = 0; i < 10; i++) drive(true)
    assert.ok(notice?.type === 'frame')
    assert.equal(notice.body.states[0].nitroCharge, c.nitroCharge)
    assert.equal(notice.body.states[0].nitroLevel, c.nitroLevel)
    assert.ok(c.nitroCharge < 1 && c.nitroLevel > 0.5)
    assert.equal(s.cars[1].nitroCharge, 1)
    assert.ok(validFrame(notice.body, ['p', 'q'], s.run!.gates.length))
    const bad = structuredClone(notice.body)
    bad.states[0].nitroCharge = 1.1
    assert.ok(!validFrame(bad, ['p', 'q'], s.run!.gates.length))
    assert.ok(!validInput({ ...idle, nitro: 42, seq: seq + 1, sent: 1000 }))
  } finally {
    h.dispose()
  }
})

test('replay restores boost levels per vehicle; drag never spends either reservoir', () => {
  const id = events.findIndex((e) => e.kind === 'drag')
  const s = new Session(stock(), 'Balanced', 0, events[id])
  const copy = new Session(stock(), 'Balanced', 0, events[id])
  try {
    s.countdown = 0
    const tape = new Tape(s, 5)
    for (let i = 0; i < 420; i++) s.tick({ ...idle, gas: 1, nitro: true })
    for (const c of s.cars) {
      assert.equal(c.nitroCharge, 1)
      assert.equal(c.nitroLevel, 0)
    }
    for (let i = 0; i < 8; i++) {
      s.time += step
      s.cars[0].nitroCharge = 0.61
      s.cars[0].nitroLevel = 0.4
      s.cars[1].nitroLevel = 0.85
      tape.record(s, idle)
    }
    tape.read(tape.end, copy)
    assert.ok(Math.abs(copy.player.nitroCharge - 0.61) < 0.00001)
    assert.ok(Math.abs(copy.player.nitroLevel - 0.4) < 0.00001)
    assert.ok(Math.abs(copy.cars[1].nitroLevel - 0.85) < 0.00001)
  } finally {
    s.dispose()
    copy.dispose()
  }
})
