import assert from 'node:assert/strict'
import test from 'node:test'
import { Controls } from '../src/input'
import { settings } from '../src/settings'
import { idle } from '../shared/physics'

test('a released keyboard or touch tap survives render-only frames and is applied for one fixed step', () => {
  for (const touch of [false, true]) {
    const c = new Controls()
    c.gamepad = () => undefined
    const down = (action: 'hand' | 'right' | 'gas' | 'brake') => {
      const code = touch ? action : settings.keys[action]
      c.press(code, touch)
      ;(touch ? c.touch : c.keys).delete(code)
    }
    for (const action of ['hand', 'right', 'gas', 'brake'] as const) down(action)
    // No simulation tick yet, no event should be consumed by sampling.
    const expected = { gas: 1, brake: 1, turnIntent: 0, steer: Math.min(1, settings.sensitivity), hand: true }
    assert.deepEqual(c.sample(), expected)
    assert.deepEqual(c.sample(), expected)
    assert.equal(c.consumed(), true)
    assert.deepEqual(c.sample(), idle)
    assert.equal(c.consumed(), false)
  }
})

test('held keys survive multiple catch-up steps and blur discards pending taps', () => {
  const c = new Controls()
  c.gamepad = () => undefined
  c.press('ArrowUp')
  c.press(settings.keys.hand)
  c.keys.delete(settings.keys.hand)
  assert.equal(c.sample().hand, true)
  assert.equal(c.sample().gas, 1)
  c.consumed()
  assert.deepEqual(c.sample(), { ...idle, gas: 1 })
  c.press('shiftUp', true)
  c.touch.delete('shiftUp')
  assert.equal(c.sample(true).shift, 1)
  c.clear()
  assert.deepEqual(c.sample(true), { ...idle, shift: 0 })
})
