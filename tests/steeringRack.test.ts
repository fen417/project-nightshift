import test from 'node:test'
import assert from 'node:assert/strict'
import { rackLimit, advanceRack, rackYawDamping } from '../shared/vehicle/steeringRack'
import { axisValue } from '../src/input'

test('parking lock is higher; motorway lock and equipment geometry remain bounded', () => {
  const legacy = (v: number) => 0.56 / (1 + 0.0029 * v * v) + 0.025
  for (let v = 0; v < 100; v += 0.25) {
    assert.ok(rackLimit(v, 1) >= legacy(v) - 1e-10)
    assert.ok(rackLimit(v + 0.1, 1) < rackLimit(v, 1))
    assert.equal(rackLimit(-v, 0.95), rackLimit(v, 0.95))
  }
  assert.ok(rackLimit(0, 1) > 1.15 * legacy(0))
  assert.equal(rackLimit(40, 1), legacy(40))
  assert.ok(Math.abs(rackLimit(30, 1.1) - 1.1 * rackLimit(30, 1)) < 1e-12)
})
test('reversal spends time coming through centre, release settles exactly and no axis overshoots', () => {
  for (const v of [0, 15, 45]) {
    let s = 0
    for (let i = 0; i < 100; i++) s = advanceRack(s, 1, v, 1, 0.01)
    assert.equal(s, rackLimit(v, 1))
    const ret = advanceRack(s, -1, v, 1, 0.01)
    assert.ok(ret >= 0 && ret < s)
    assert.ok(s - ret > advanceRack(0, 1, v, 1, 0.01))
    for (let i = 0; i < 100; i++) {
      s = advanceRack(s, -1, v, 1, 0.01)
      assert.ok(s >= -rackLimit(v, 1))
    }
    for (let i = 0; i < 100; i++) s = advanceRack(s, 0, v, 1, 0.01)
    assert.equal(s, 0)
  }
})
test('yaw release/highway/sliding stay independently stable and stick has an exact dead zone', () => {
  for (const a of [0, 0.55, 1]) {
    const before = 1.35 + 2 * a
    assert.equal(rackYawDamping(15, 0, 0, a, false), before)
    assert.equal(rackYawDamping(40, 1, 0, a, false), before)
    assert.equal(rackYawDamping(15, 1, 4, a, false), before)
    assert.equal(rackYawDamping(15, 0.9, 1, a, true), 0.7)
    assert.ok(rackYawDamping(15, 1, 0, a, false) < before)
  }
  assert.equal(axisValue(0.1, 0.13), 0)
  assert.equal(axisValue(1, 0.13), 1)
  assert.equal(axisValue(-0.5, 0.13), -axisValue(0.5, 0.13))
})
