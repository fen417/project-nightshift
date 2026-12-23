/** Same inputs, start, weather, tyres, settings and 100 Hz fixed step for each stock car.
 * No recorded inputs, content or physics mocks, no profile/garage writes. Does not measure GPU timing. */
import R from '#rapier'
import assert from 'node:assert/strict'
import { models, stock } from '../shared/catalog'
import { Car, idle, step, type Assist } from '../shared/physics'
import { angle } from '../shared/roads'

await R.init()
const rounded = (n: number) => +n.toFixed(3),
  deg = 180 / Math.PI
const spawn = { x: 1500, z: 0, yaw: 0 }
function measure(id: number, wet: number, mode: Assist) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  const car = new Car(world, stock(id), spawn, mode)
  const tick = (gas = 0, brake = 0, steer = 0, hand = false) => {
    car.before({ ...idle, gas, brake, steer, hand }, wet)
    world.step()
    car.after()
    assert.ok(Number.isFinite(car.speed + car.pitch + car.roll + car.yaw + car.rpm))
  }
  const start = (kph = 0) => {
    car.reset(spawn)
    for (let i = 0; i < 120; i++) tick()
    const v = kph / 3.6
    car.body.setLinvel({ x: 0, z: v, y: 0 }, true)
    car.tires.forEach((t) => (t.speed = v))
    car.after()
    // Select the stock gear used on approach; do not start a braking test in first at 100 km/h.
    car.gear = Math.max(1, car.spec.gears.findIndex((g) => 112 * g * v < 6550) + 1)
    car.rpm = Math.max(900, 112 * v * car.spec.gears[car.gear - 1])
  }
  try {
    start()
    let n = 0,
      prev = 1,
      shifts: number[] = [],
      shiftTicks: number[] = [],
      squat = 0
    for (; n < 3000 && car.speed < 100 / 3.6; n++) {
      tick(1)
      squat = Math.max(squat, -car.pitch * deg)
      if (car.gear > prev) {
        shifts.push(rounded(car.speed * 3.6))
        shiftTicks.push(rounded((car.gearbox.shifting + step) * 1000))
        prev = car.gear
      }
    }
    assert.ok(n < 3000 && shifts.length > 0)
    start(100)
    const z = car.z
    let dive = 0
    for (let i = 0; i < 750 && car.speed > 1 / 3.6; i++) {
      tick(0, 1)
      dive = Math.max(dive, car.pitch * deg)
    }
    assert.ok(car.speed < 1 / 3.6)
    const stop = car.z - z
    start(75)
    let roll = 0,
      yaw = 0
    for (let i = 0; i < 160; i++) {
      tick(0.2, 0, i < 105 ? 0.45 : 0)
      roll = Math.max(roll, Math.abs(car.roll) * deg)
      yaw = Math.max(yaw, Math.abs(angle(car.yaw)) * deg)
    }
    start(70)
    let drift = 0
    for (let i = 0; i < 180; i++) {
      tick(0.24, 0, i < 70 ? 0.58 : i < 118 ? -0.3 : 0, i >= 30 && i < 68)
      drift = Math.max(drift, Math.abs(car.lateral))
    }
    start(130)
    let peakRate = 0
    for (let i = 0; i < 220; i++) {
      tick(0.07, 0, i < 30 ? 0.15 : 0)
      peakRate = Math.max(peakRate, Math.abs(car.body.angvel().y) * deg)
    }
    const recover = Math.abs(car.body.angvel().y) * deg
    start()
    const restY = car.y,
      lift = 0.23,
      p = car.body.translation()
    car.body.setTranslation({ ...p, y: p.y + lift }, true)
    car.after()
    let compression = 0,
      lastUnsettled = 0
    const heights: number[] = []
    for (let i = 0; i < 200; i++) {
      tick()
      compression = Math.max(compression, restY - car.y)
      heights.push(car.y)
    }
    for (let i = 0; i < heights.length; i++)
      if (Math.abs(heights[i] - heights.at(-1)!) > 0.003) lastUnsettled = i + 1
    return {
      car: models[id].name,
      mode,
      wet,
      zero100: rounded(n * step),
      stopM: rounded(stop),
      shiftKph: shifts,
      shiftMs: shiftTicks,
      pitchLaunch: rounded(squat),
      pitchBrake: rounded(dive),
      roll: rounded(roll),
      turnDeg: rounded(yaw),
      slideMS: rounded(drift),
      highwayPeak: rounded(peakRate),
      highwayEnd: rounded(recover),
      landingMM: rounded(compression * 1000),
      settleS: rounded(lastUnsettled * step),
    }
  } finally {
    world.free()
  }
}
for (const mode of ['Balanced', 'Arcade', 'Simulation'] as const) {
  const dry = models.map((_, id) => measure(id, 0, mode))
  const wet = models.map((_, id) => measure(id, 1, mode))
  for (const row of [...dry, ...wet]) {
    console.log(JSON.stringify(row))
    if (process.argv.includes('--verify')) {
      assert.ok(row.zero100 > 2 && row.zero100 < 18 && row.settleS > 0 && row.settleS < 1.5, row.car)
      assert.ok(row.highwayEnd < 0.1 && row.slideMS > 1 && row.pitchBrake > 0, row.car)
    }
  }
  if (process.argv.includes('--verify')) {
    assert.equal(new Set(dry.map((r) => r.shiftMs[0])).size, models.length)
    for (const [i, r] of wet.entries()) assert.ok(r.stopM > dry[i].stopM + 1, r.car)
  }
}
