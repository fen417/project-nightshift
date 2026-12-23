import test from 'node:test'
import assert from 'node:assert/strict'
import { streetCorner, advanceRack } from '../shared/vehicle/steeringRack'
import { Tire } from '../shared/vehicle/tire'
import { Controls } from '../src/input'
import { settings } from '../src/settings'
import { idle } from '../shared/physics'
test('city corner reserve never turns uncommanded, in reverse, in a handbrake slide, in Simulation or at highway speed', () => {
  for (const steer of [-0.95, 0.95]) {
    assert.ok(streetCorner(18, steer, 0, 1, false) > streetCorner(18, steer, 0, 0.55, false))
    for (const [v, lat, a, h] of [
      [18, 0, 0, false],
      [18, 0, 1, true],
      [18, 4, 1, false],
      [-18, 0, 1, false],
      [38, 0, 1, false],
      [2, 0, 1, false],
    ] as const)
      assert.equal(streetCorner(v, steer, lat, a, h), 0)
  }
  assert.equal(streetCorner(18, 0, 0, 1, false), 0)
  const sample = (scale: number, side: number) => {
    const t = new Tire()
    t.speed = 16
    t.solve(0.01, 3300, 1.1, 16, side, 1500, 0, false, 11.4, 0.55, 1.1, 0.19, scale)
    return t
  }
  const a = sample(1, 4),
    b = sample(1.4, 4)
  assert.equal(b.fx, a.fx)
  assert.equal(b.fy, a.fy * 1.4)
  assert.equal(Math.abs(sample(1.5, 0).fy), 0)
})
test('key duration and rack response use the timestamped 100 Hz clock, not the number of render calls', (t) => {
  const edges = [
    { t: 5, k: 'right', down: true },
    { t: 42, k: 'right', down: false },
    { t: 211, k: 'left', down: true },
    { t: 377, k: 'left', down: false },
    { t: 431, k: 'right', down: true },
    { t: 728, k: 'right', down: false },
  ] as const
  const sample = (hz: number, timed: boolean) => {
    const c = new Controls()
    c.gamepad = () => undefined
    let i = 0,
      ticks = 0,
      dose = 0,
      s = 0,
      peak = 0,
      latency = -1
    const trace: number[] = []
    for (let f = 1; f <= hz; f++) {
      const end = (f * 1000) / hz
      while (i < edges.length && edges[i].t <= end) {
        const { t, k, down } = edges[i++]
        if (down) c.press(settings.keys[k], false, t)
        else c.release(settings.keys[k], false, t)
      }
      let raw = c.sample()
      for (; (ticks + 1) * 10 <= end + 1e-6; ticks++) {
        const u = timed ? c.steeringTick(raw, ticks * 10, (ticks + 1) * 10) : raw
        if (Math.abs(u.steer) > 0 && latency < 0) latency = end - edges[0].t
        dose += u.steer * 10
        s = advanceRack(s, u.steer, 15, 1, 0.01)
        peak = Math.max(peak, Math.abs(s))
        trace.push(s)
        if (c.consumed()) raw = c.sample()
      }
    }
    return { dose, trace, peak, latency }
  }
  const ref = sample(100, true)
  for (const hz of [20, 30, 60, 144]) {
    const a = sample(hz, false),
      b = sample(hz, true)
    assert.equal(b.trace.length, 100)
    assert.deepEqual(b.trace, ref.trace)
    assert.ok(Math.abs(b.dose - (37 - 166 + 297) * settings.sensitivity) < 1e-7)
    t.diagnostic(
      hz +
        ' Hz: summed signed input ms ' +
        a.dose.toFixed(2) +
        ' -> ' +
        b.dose.toFixed(2) +
        '; first visible frame delay ' +
        b.latency.toFixed(2) +
        ' ms (cannot remove display latency).',
    )
  }
  const c = new Controls()
  c.press(settings.keys.right, false, 2)
  c.clear()
  assert.deepEqual(c.steeringTick(idle, 0, 10), idle)
})
test('opposing keys between paint frames preserve the actual chord, alias and release; long hold does not depend on render rate', () => {
  const c = new Controls()
  c.gamepad = () => undefined
  c.press('ArrowRight', false, 4)
  c.press(settings.keys.left, false, 16)
  c.release('ArrowRight', false, 31)
  c.release(settings.keys.left, false, 44)
  const input = c.sample(),
    values = Array.from(
      { length: 5 },
      (_, i) => +(c.steeringTick(input, i * 10, i * 10 + 10).steer / settings.sensitivity).toFixed(3),
    )
  assert.deepEqual(values, [0.6, 0.6, 0, -0.9, -0.4])
  for (const hz of [20, 30, 60, 144]) {
    const pad = new Controls()
    pad.gamepad = () => undefined
    pad.press(settings.keys.right, false, 0)
    let ticks = 0,
      dose = 0
    for (let f = 1; f <= hz; f++) {
      const u = pad.sample()
      for (; (ticks + 1) * 10 <= (f * 1000) / hz + 0.00001; ticks++) {
        dose += pad.steeringTick(u, ticks * 10, (ticks + 1) * 10).steer * 10
        pad.consumed()
      }
    }
    assert.equal(ticks, 100)
    assert.ok(Math.abs(dose - 1000 * settings.sensitivity) < 1e-8)
    pad.clear()
    assert.equal(pad.steeringTick(pad.sample(), 1000, 1010).steer, 0)
  }
  c.clear()
  const now = performance.now()
  c.press(settings.keys.right, false, performance.timeOrigin + now - 5)
  c.release(settings.keys.right, false, performance.timeOrigin + now - 1)
  assert.ok(c.steeringTick(c.sample(), now - 10, now).steer > 0)
  assert.equal(c.steeringTick(idle, now + 10, now + 20).steer, 0)
})
