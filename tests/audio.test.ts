import test from 'node:test'
import assert from 'node:assert/strict'
import { models } from '../shared/catalog'
import { Run, events } from '../shared/race'
import type { Car } from '../shared/physics'
import { voices, harmonics, combustion } from '../src/audio/engine'
import { relative, doppler } from '../src/audio/city'
import { charts, hz, urgency } from '../src/audio/score'
import { ceiling } from '../src/audio/mixer'

test('each engine bank follows the firing order of its model and produces a distinct spectrum', () => {
  const fingerprints = new Set<string>()
  for (const { shape, cylinders } of models) {
    assert.equal(voices[shape].bank.length, cylinders)
    const { real, imag } = harmonics(shape)
    assert.ok(real.every(Number.isFinite) && imag.every(Number.isFinite))
    assert.equal(real[0], 0)
    assert.equal(imag[0], 0)
    const power = Array.from(real, (v, i) => Math.hypot(v, imag[i]))
    assert.ok(power[cylinders] > 0.18, shape)
    fingerprints.add(
      power
        .slice(1, 17)
        .map((v) => v.toFixed(3))
        .join('/'),
    )
    assert.notDeepEqual(real, harmonics(shape, true).real)
  }
  assert.equal(fingerprints.size, models.length)
})

test('launch revs, shifting, limiter, reverse and spectator telemetry remain independent of input changes', () => {
  const car = { gear: 1, rpm: 3200, gearbox: { limiter: false, shifting: 0 } } as Car
  const loaded = combustion(car, 1, 0)
  assert.ok(loaded.rpm === 3200 && loaded.load === 1)
  assert.ok(combustion(car, 1, 3).rpm > loaded.rpm)
  car.gearbox.shifting = 0.1
  assert.ok(combustion(car, 1, 0).load < 0.3)
  car.gearbox.limiter = true
  assert.ok(combustion(car, 1, 0).load < 0.1)
  const replay = Object.freeze({ gear: -1, rpm: 1340 }) as Car
  assert.equal(combustion(replay, 1, 0, 0).load, 0)
  assert.equal(combustion(replay, 0, 0, 0.89).load, 0.89)
})

test('rotating into a pass exchanges front and right and the Doppler shift changes sign after passing', () => {
  const driver = { x: 0, y: 1, z: 0, yaw: 0, speed: 21, lateral: 0 }
  const other = { x: 4, y: 2, z: 23, yaw: Math.PI, speed: 15, lateral: 0 }
  const p = relative(driver, other)
  assert.equal(p.x, 4)
  assert.equal(p.y, 1)
  assert.equal(p.z, -23)
  assert.ok(doppler(driver, other) > 1)
  assert.equal(doppler(driver, { ...other, yaw: 0, speed: driver.speed }), 1)
  assert.ok(doppler(driver, { ...other, z: -23 }) < 1)
  const q = relative({ ...driver, yaw: Math.PI * 0.5 }, other)
  assert.ok(Math.abs(q.x + 23) < 0.001 && Math.abs(q.z + 4) < 0.001)
  assert.equal(doppler(driver, driver), 1)
})

test('district patterns remain in range and race intensity builds with progress', () => {
  assert.equal(charts.length, 4)
  assert.equal(hz(69), 440)
  for (const chart of charts) {
    assert.equal(chart.changes.length, 8)
    assert.equal(chart.hook.length, 16)
    assert.ok(chart.kick.concat(chart.rhythm).every((i) => i >= 0 && i < 16))
    assert.ok(chart.hook.every((k) => hz(chart.root + 36 + k) < 2600))
  }
  for (const event of events) {
    const run = new Run(event)
    const start = urgency(15, run)
    assert.ok(start > urgency(15))
    run.progress = event.length * 0.95
    assert.ok(urgency(15, run) > start)
    assert.equal(urgency(95, run), 1)
  }
})
test('output knee is monotonic, symmetric and transparent at normal levels', () => {
  let previous = 0
  for (let i = 1; i <= 2048; i++) {
    const v = i / 1024,
      s = ceiling(v)
    if (v <= 0.74) assert.equal(s, v)
    assert.ok(s >= previous && s < 0.95)
    assert.equal(ceiling(-v), -s)
    previous = s
  }
})
