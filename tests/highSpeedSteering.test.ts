import test from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { Car, idle, step } from '../shared/physics'
import { stock } from '../shared/catalog'
import { advanceRack, rackLimit, sweepingCorner } from '../shared/vehicle/steeringRack'
import { Controls } from '../src/input'
import { settings } from '../src/settings'
await R.init()

test('sweeper authority is requested by real rack travel, and falls away during drift, handbrake, reverse and Simulation', () => {
  const c = (v: number, f: number, lat = 0, assist = 0.55, hand = false) =>
    sweepingCorner(v, 0.1 * f, 0.1, lat, assist, hand)
  for (const v of [10, 18, 22, -52]) assert.equal(c(v, 1), 0)
  assert.equal(c(52, 0), 0)
  assert.equal(c(50, 0.1), 0)
  assert.equal(c(50, 1, 0, 0), 0)
  assert.equal(c(50, 1, 0, 1, true), 0)
  assert.equal(c(50, 1, 12, 1), 0)
  assert.equal(c(50, 0.5), c(50, -0.5))
  assert.ok(c(45, 0.35) > 0 && c(45, 0.35) < c(45, 0.9))
  assert.ok(c(50, 1, 8) < c(50, 1))
  assert.ok(c(45, 1, 0, 0.55) < c(45, 1, 0, 1))
  const target = rackLimit(54, 1),
    key = (t: number, s: number) => {
      let x = 0
      for (let i = 0; i < t; i++) x = advanceRack(x, 1, 54, 1, step, s)
      return x / target
    }
  assert.ok(key(5, 0.55) > 0.1 && key(5, 0.55) < 0.32)
  assert.ok(key(30, 0.55) > 0.99)
  assert.equal(key(10, 0), 1)
})
function pulse(hz: number) {
  const w = new R.World({ x: 0, y: -9.81, z: 0 })
  w.timestep = step
  const c = new Car(w, stock(0), { x: 0, z: 0, yaw: 0 }, 'Balanced')
  const ctl = new Controls()
  ctl.gamepad = () => undefined
  try {
    for (let t = 0; t < 110; t++) {
      c.before(idle, 0)
      w.step()
      c.after()
    }
    const v = 165 / 3.6
    c.body.setLinvel({ x: 0, y: 0, z: v }, true)
    c.tires.forEach((t) => (t.speed = v))
    c.after()
    const edges = [
        [123, 1, 1],
        [283, 1, 0],
        [505, 0, 1],
        [729, 0, 0],
        [1002, 1, 1],
        [1137, 1, 0],
      ],
      trace: number[][] = []
    let j = 0,
      ticks = 0
    for (let frame = 1; frame <= hz * 2; frame++) {
      const time = (frame * 1000) / hz
      while (j < edges.length && edges[j][0] <= time) {
        const [at, r, down] = edges[j++],
          code = settings.keys[r ? 'right' : 'left']
        if (down) ctl.press(code, false, at)
        else ctl.release(code, false, at)
      }
      let state = ctl.sample()
      while ((ticks + 1) * 10 <= time + 1e-7) {
        const u = ctl.steeringTick(state, ticks * 10, (ticks + 1) * 10)
        c.before({ ...u, gas: 0.27 }, 0)
        w.step()
        c.after()
        trace.push([u.steer, c.yaw, c.x, c.z, c.body.angvel().y])
        ticks++
        if (ctl.consumed()) state = ctl.sample()
      }
    }
    return trace
  } finally {
    w.free()
  }
}
test('full high-speed vehicle trajectory for asymmetric keyboard corrections is identical at render cadences 20 / 30 / 60 / 144', () => {
  const baseline = pulse(100)
  for (const hz of [20, 30, 60, 144]) assert.deepEqual(pulse(hz), baseline)
  assert.ok(Math.abs(baseline[28][1]) > 0.004)
})
