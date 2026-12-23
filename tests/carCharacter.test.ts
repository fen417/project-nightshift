import { test } from 'node:test'
import assert from 'node:assert/strict'
import { models, stock, tune } from '../shared/catalog'
import { character } from '../shared/vehicle/character'
import { suspensionLoad } from '../shared/vehicle/chassis'
import { automaticShiftSeconds, Transmission } from '../shared/vehicle/transmission'
import { Tire } from '../shared/vehicle/tire'
import { idle, step } from '../shared/physics'

test('every real stock transmission shifts earlier at part throttle and all three gearbox upgrades shorten its cut', () => {
  const times = []
  for (let id = 0; id < models.length; id++) {
    const car = tune(stock(id)),
      setup = character[car.shape].motor
    const shifted = (gas: number) => {
      const box = new Transmission()
      const speed = (setup.cruiseRpm * 0.45 + setup.shiftRpm * 0.55) / (112 * car.gears[0])
      box.torque(step, car, 0, speed, speed, { ...idle, gas })
      return box.gear
    }
    assert.equal(shifted(0.28), 2)
    assert.equal(shifted(1), 1)
    const ticks = [0, 1, 2, 3].map((level) => Math.ceil(automaticShiftSeconds(1, 2, level, car.shape) / step))
    assert.ok(
      ticks.slice(1).every((t, i) => t < ticks[i]),
      car.name + ' ' + ticks,
    )
    times.push(automaticShiftSeconds(1, 2, 0, car.shape))
  }
  assert.equal(new Set(times).size, models.length)
})
test('axle bars redistribute same-axle load; symmetric landing remains a damper response, not free grip', () => {
  for (const { ride } of Object.values(character)) {
    const load = (left: number, right: number, rate = 0) =>
      suspensionLoad(1200, 30000, 0.25, left, rate, ride, right)
    assert.ok(Math.abs(load(0.02, -0.02) + load(-0.02, 0.02) - 2 * load(0, 0)) < 1e-7)
    assert.ok(load(0.02, -0.02) > load(0.02, 0.02))
    assert.equal(load(-1, 0), 0)
  }
  const comp = (shape: keyof typeof character) =>
    suspensionLoad(1200, 30000, 0.25, 0.02, 0.4, character[shape].ride, 0.02)
  assert.ok(comp('sport') > comp('suv') + 400)
})
test('tire profiles change actual forces: compliant rear breakaway versus muscle and track rubber', () => {
  const f = (shape: keyof typeof character, wet: number, side: number) => {
    const tune = character[shape].tires,
      t = new Tire()
    t.speed = 14
    t.solve(
      step,
      3400,
      1.2 * (1 - 0.245 * wet * tune.wetSensitivity),
      14,
      side,
      0,
      0,
      false,
      12.8 * tune.rear,
      0.55,
      1.5,
      tune.slideLoss,
    )
    return Math.abs(t.fy)
  }
  assert.ok(f('sport', 0, 0.6) > f('fastback', 0, 0.6))
  assert.ok(f('suv', 0, 18) > f('fastback', 0, 18))
  const wet = (s: keyof typeof character) => f(s, 1, 6) / f(s, 0, 6)
  assert.ok(wet('suv') > wet('sport') + 0.045)
})
