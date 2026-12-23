import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { Car, idle, step, type Input, type Assist } from '../shared/physics'
import { stock, tune } from '../shared/catalog'
import { Tire } from '../shared/vehicle/tire'
import { character } from '../shared/vehicle/character'
import { splitTorque, suspensionLoad } from '../shared/vehicle/chassis'
import { waterDepth } from '../shared/weather'
import { angle } from '../shared/roads'
import { Transmission } from '../shared/vehicle/transmission'
before(async () => {
  await R.init()
})
const go = { gas: 1 },
  brake = { brake: 1 }
function rig(model = 0, mode: Assist = 'Balanced', wet = 1) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  const car = new Car(world, stock(model), { x: 0, z: 0, yaw: 0 }, mode)
  const tick = (input: Partial<Input> = {}, count = 1) => {
    for (let i = 0; i < count; i++) {
      car.before({ ...idle, ...input }, wet)
      world.step()
      car.after()
      for (const tire of car.tires) {
        assert.ok(Math.hypot(tire.fx, tire.fy) <= tire.limit + 1e-4)
        assert.ok(Number.isFinite(tire.speed + tire.slip + tire.rotation))
      }
    }
  }
  return { car, tick, free: () => world.free() }
}

test('rolling, individual contacts, spring droop, weight transfer, clutch and directional shift', () => {
  const { car, tick, free } = rig()
  try {
    tick({}, 150)
    const base = car.loads[0] + car.loads[1]
    assert.ok(Math.abs(car.speed) < 0.1)
    tick(go, 112)
    assert.ok(car.loads[0] + car.loads[1] < base - 400)
    assert.ok(car.tires[2].speed > car.tires[0].speed && car.tcs)
    tick(go, 420)
    assert.ok(car.gear >= 2)
    let abs = false
    for (let i = 0; i < 42; i++) {
      tick(brake)
      abs ||= car.abs
    }
    assert.ok(abs)
    assert.ok(car.loads[0] + car.loads[1] > base + 600)
    let count = 0
    while (car.speed > 0.18 && count++ < 400) tick(brake)
    assert.ok(count < 400)
    tick(brake, 9)
    assert.ok(car.gear > 0)
    tick(brake, 120)
    assert.ok(car.gear < 0 && car.speed < -1)
    tick(go, 200)
    assert.ok(car.gear > 0 && car.speed > 0)
    assert.equal(suspensionLoad(1300, 31000, 0.25, -0.25, 2, character.coupe.ride, -0.25), 0)
    const pos = car.body.translation()
    car.body.setTranslation({ ...pos, y: pos.y + 1.5 }, true)
    tick({}, 3)
    assert.ok(car.loads.every((v) => v === 0))
    assert.ok(car.tires.every((t) => t.fx === 0 && t.fy === 0))
    tick({}, 250)
    assert.ok(car.loads.every((v) => v > 0))
  } finally {
    free()
  }
})
test('differential conserves available torque, slip is on powered axles, simulation can spin up', () => {
  for (const drive of ['AWD', 'FWD', 'RWD'] as const) {
    const values = [true, false].flatMap((front) => [-5, 5].map((d) => splitTorque(drive, front, 3, d, 6400)))
    assert.equal(
      values.reduce((sum, x) => sum + x, 0),
      6400,
    )
    assert.equal(values[0] > 0, drive !== 'RWD')
    assert.equal(values[2] > 0, drive !== 'FWD')
  }
  for (const id of [0, 1, 3]) {
    const { car, tick, free } = rig(id, 'Simulation')
    try {
      tick(go, 50)
      const spin = car.tires.map((t) => t.ratio)
      if (id === 0) assert.ok(spin[2] > spin[0] + 0.2)
      if (id === 1) assert.ok(spin[0] > spin[2] + 0.2)
      if (id === 3) assert.ok(spin.every((v) => v > 0))
      assert.ok(!car.tcs)
      tick(go, 150)
      assert.ok(Math.max(...car.tires.map((t) => t.speed)) < 40)
    } finally {
      free()
    }
  }
})
test('steering geometry, handbrake and tyre grip change independently', () => {
  const { car, tick, free } = rig(2)
  try {
    tick(go, 335)
    tick({ steer: 0.6 }, 28)
    assert.ok(car.tires[1].steer > car.tires[0].steer && car.tires[0].steer > 0)
    assert.ok(car.tires[2].steer === 0 && car.tires[3].steer === 0)
    tick({ steer: 0.6, hand: true }, 19)
    assert.ok(car.tires[0].speed > 5 && car.tires[1].speed > 5)
    assert.ok(car.tires.slice(2).every((t) => Math.abs(t.speed) < 0.1))
    const yaw = car.yaw
    tick({}, 160)
    assert.ok(Math.abs(angle(car.yaw - yaw)) < 1.9)
    assert.notEqual(waterDepth(1.8, 0, 1), waterDepth(-1.8, 0, 1))
    assert.equal(waterDepth(1.8, 0, 0), 0)
  } finally {
    free()
  }
})
test('gearbox limits overspeed and low speed input does not instantly switch direction', () => {
  const { car, free } = rig()
  const box = new Transmission()
  try {
    const inp = { ...idle, gas: 1 }
    box.gear = car.spec.gears.length
    for (let i = 0; i < 120; i++) assert.equal(box.torque(step, car.spec, 0, 92, 92, inp), 0)
    assert.ok(box.limiter && box.rpm < 7700)
    box.reset()
    for (let i = 0; i < 40; i++) box.torque(step, car.spec, 0, 0, 0, { ...inp, brake: 1 })
    assert.equal(box.gear, 1)
  } finally {
    free()
  }
})

test('combined slip shares the friction circle under power and during lockup', () => {
  const sample = (speed: number, brake = 0) => {
    const tire = new Tire()
    tire.speed = speed
    tire.solve(step, 3500, 1.2, 20, 3, 0, brake, brake > 0, 12.8, 0, 1.43)
    assert.ok(Math.hypot(tire.fx, tire.fy) <= 4200 + 1e-6)
    return tire
  }
  const roll = sample(20)
  const spin = sample(34)
  const burnout = sample(57)
  assert.ok(Math.abs(roll.fy) > Math.abs(spin.fy) && Math.abs(spin.fy) > Math.abs(burnout.fy))
  assert.ok(burnout.fx > spin.fx && spin.fx > roll.fx)
  const first = sample(20, 5400)
  const locked = sample(0, 7000)
  assert.ok(locked.fx < 0 && Math.abs(first.fy) > Math.abs(locked.fy))
  assert.ok(Math.abs(first.fy) < Math.abs(roll.fy))
})

test('ground speed and airborne lateral drift are independent of road assists', () => {
  for (const mode of ['Arcade', 'Balanced', 'Simulation'] as const) {
    const { car, tick, free } = rig(0, mode)
    try {
      car.body.setTranslation({ x: 0, y: 25, z: 0 }, true)
      car.body.setLinvel({ x: 10, y: 0, z: 0 }, true)
      car.after()
      tick({}, 100)
      assert.ok(car.loads.every((v) => v === 0))
      assert.ok(Math.abs(car.lateral - 10) < 1e-5)
      assert.ok(Math.abs(car.groundSpeed - 10) < 1e-5)
      assert.equal(car.body.angularDamping(), 0)
    } finally {
      free()
    }
  }
})

test('the differential alters powered axle torque without a coast grip bonus', () => {
  for (const id of [0, 1, 3]) {
    const build = stock(id)
    const base = tune(build)
    build.mods.diff = 3
    assert.equal(tune(build).grip, base.grip)
    for (const front of [true, false]) {
      assert.equal(splitTorque(base.drive, front, 3, 5, 0), 0)
      const factory = splitTorque(base.drive, front, 0, 5, 6000)
      const upgraded = splitTorque(base.drive, front, 3, 5, 6000)
      const powered = base.drive === 'AWD' || (base.drive === 'FWD') === front
      assert.equal(upgraded > factory, powered)
    }
  }
})

test('a changing heading alone does not brake the speedometer, camera or g-meter', () => {
  const { car, free } = rig()
  try {
    // A vehicle moving straight north at 72 km/h, now pointing 60° east.
    // Use zero horizontal delta-v to isolate yaw from real braking.
    car.body.setTranslation({ x: 0, y: 25, z: 0 }, true)
    car.body.setLinvel({ x: 0, y: 0, z: 20 }, true)
    car.after()
    car.accel = 0
    car.before(idle, 0)
    const yaw = Math.PI / 3
    car.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true)
    car.body.setLinvel({ x: 0, y: 0, z: 20 }, true)
    car.after()
    assert.ok(Math.abs(car.speed - 10) < 1e-4)
    assert.ok(Math.abs(car.lateral + Math.sqrt(300)) < 1e-4)
    assert.ok(Math.abs(car.groundSpeed * 3.6 - 72) < 1e-5)
    assert.ok(Math.abs(car.accel) < 1e-5)
  } finally {
    free()
  }
})

test('traction control retains cornering authority under power; lifting restores grip both ways', () => {
  for (const dir of [1, -1]) {
    const response = (assist: number) => {
      const tire = new Tire()
      tire.speed = 20 * dir
      const solve = (drive: number, count: number) => {
        for (let i = 0; i < count; i++) {
          tire.solve(step, 3500, 1.2, 20 * dir, 3 * dir, drive * dir, 0, false, 12.8, assist, 1.43)
          assert.ok(Math.hypot(tire.fx, tire.fy) <= tire.limit + 1e-5)
        }
      }
      solve(0, 1)
      const initial = Math.abs(tire.fy)
      solve(8000, 24)
      const onPower = Math.abs(tire.fy)
      const slip = Math.abs(tire.ratio)
      assert.equal(tire.tcs, assist > 0)
      solve(0, 65)
      assert.ok(Math.abs(Math.abs(tire.fy) - initial) < 1 && Math.abs(tire.ratio) < 0.001)
      return { onPower, slip }
    }
    const arcade = response(1),
      balanced = response(0.55),
      simulation = response(0)
    assert.ok(arcade.onPower > balanced.onPower && balanced.onPower > simulation.onPower)
    assert.ok(arcade.slip < balanced.slip && balanced.slip < simulation.slip)
  }
})
