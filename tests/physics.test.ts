import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { ring } from '../shared/roads'
import { stock } from '../shared/catalog'
import { Car, idle, step, worldForCity } from '../shared/physics'
import { autopilot, Run, events } from '../shared/race'
before(async () => {
  await R.init()
})
test('independent suspension, drive, brakes, grip and wall impact', () => {
  const world = worldForCity(),
    car = new Car(world, stock(), ring.at(0))
  function stop(wet: number) {
    car.reset(ring.at(0))
    for (let i = 0; i < 1000 && car.speed < 19; i++) {
      car.before({ ...idle, gas: 1 }, wet)
      world.step()
      car.after()
    }
    assert.ok(car.speed > 18)
    assert.ok(car.loads.every((l) => l > 0) && new Set(car.loads).size === 4)
    const start = car.z
    for (let i = 0; i < 500 && car.speed > 0.3; i++) {
      car.before({ ...idle, brake: 1 }, wet)
      world.step()
      car.after()
    }
    assert.ok(car.speed < 0.4)
    return car.z - start
  }
  const dry = stop(0),
    rain = stop(1)
  console.log({ dry, rain })
  assert.ok(rain > dry + 1)
  car.reset(ring.at(0))
  for (let i = 0; i < 400; i++) {
    car.before({ ...idle, gas: 1, steer: i > 210 ? 0.8 : 0 }, 0.3)
    world.step()
    car.after()
  }
  assert.ok(car.x > 4 && car.x < 11 && car.build.wear.some((v) => v > 0))
  world.free()
})
test('driver follows the entire ring in rain', () => {
  const world = worldForCity(),
    car = new Car(world, stock(), ring.at(0))
  const run = new Run({ ...events[0], length: ring.length })
  for (let i = 0; i < 14500 && !run.done; i++) {
    car.before(autopilot(car, run, 1), 0.8)
    world.step()
    car.after()
    run.tick(car, step)
  }
  console.log({ gate: run.gate, time: run.time, wear: car.build.wear, nearest: ring.nearest(car) })
  assert.ok(run.done && !run.failed)
  world.free()
})
