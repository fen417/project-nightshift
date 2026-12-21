import R from '#rapier'
import { stock, models } from '../shared/catalog'
import { Car, idle, step, type Assist } from '../shared/physics'
import { angle } from '../shared/roads'
import assert from 'node:assert/strict'

async function assess() {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  const data = []
  for (const [id, m] of models.entries()) {
    const car = new Car(world, stock(id), { x: 0, z: 0, yaw: 0 })
    const simulate = (wet: number, mode: Assist) => {
      const kph = () => car.speed * 3.6
      const tick = (gas = 0, brake = 0, steer = 0, hand = false) => {
        car.before({ ...idle, gas, brake, steer, hand }, wet)
        world.step()
        car.after()
        assert.ok(Number.isFinite(car.speed + car.rpm + car.yaw + car.x + car.z))
      }
      car.mode = mode
      car.reset({ x: 0, z: 0, yaw: 0 })
      for (let i = 0; i < 150; i++) tick()
      const stationary = car.speed
      let seconds = 0,
        peakSlip = 0,
        driveLoads = 0
      for (; seconds < 16 && kph() < 100; seconds += step) {
        tick(1)
        peakSlip = Math.max(peakSlip, car.slip)
        if (seconds >= 1 && seconds < 1 + step) driveLoads = car.loads[0] + car.loads[1]
      }
      const from = car.z
      let brakeLoads = 0
      for (let i = 0; i < 800 && car.speed > 0.3; i++) {
        tick(0, 1)
        if (i === 40) brakeLoads = car.loads[0] + car.loads[1]
      }
      const dist = car.z - from
      car.reset({ x: 0, z: 0, yaw: 0 })
      for (let i = 0; i < 1200 && kph() < 86; i++) tick(1)
      const yaw = car.yaw
      let slide = 0,
        steer = 0
      for (let i = 0; i < 260; i++) {
        tick(0, 0, i < 68 ? 0.57 : 0)
        slide = Math.max(slide, Math.abs(car.lateral))
        steer = Math.max(steer, Math.abs(angle(car.yaw - yaw)))
      }
      return {
        model: m.name,
        mode,
        wet,
        stationary: +stationary.toFixed(2),
        s100: +seconds.toFixed(2),
        stop: +dist.toFixed(2),
        slip: +peakSlip.toFixed(2),
        loadDelta: Math.round(brakeLoads - driveLoads),
        turn: Math.round((steer * 180) / Math.PI),
        slide: +slide.toFixed(2),
        exit: Math.round(kph()),
      }
    }
    for (const wet of [0, 1]) data.push(simulate(wet, 'Balanced'))
    if (!id) for (const a of ['Arcade', 'Simulation'] as Assist[]) data.push(simulate(1, a))
    world.removeRigidBody(car.body)
  }
  world.free()
  console.table(data)
}
assess()
