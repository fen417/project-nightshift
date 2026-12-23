// Dry closed-course comparison with the actual drivetrain and brakes. The same
// city straight, stock tuning, Balanced assist, no nitro, 100 Hz for every car.
import R from '#rapier'
import { models, stock } from '../shared/catalog'
import { Car, idle, step } from '../shared/physics'
import { ring } from '../shared/roads'

export async function starterBench() {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  const rows = []
  for (const [id, m] of models.entries()) {
    const car = new Car(world, stock(id), ring.at(0))
    car.mode = 'Balanced'
    const tick = (gas: number, brake: number) => {
      car.before({ ...idle, gas, brake }, 0)
      world.step()
      car.after()
    }
    for (let i = 0; i < 150; i++) tick(0, 0)
    let steps = 0
    for (; steps < 4000 && car.groundSpeed * 3.6 < 80; steps++) tick(1, 0)
    if (steps === 4000) throw Error('80 km/h not reached: ' + m.name)
    const time80 = Number((steps * step).toFixed(1))
    const { x, z } = car
    let braking = 0
    for (; braking < 1000 && car.groundSpeed > 0.3; braking++) tick(0, 1)
    if (braking === 1000) throw Error('car did not stop: ' + m.name)
    rows.push({ id, time80, stop80: Number(Math.hypot(car.x - x, car.z - z).toFixed(1)) })
    world.removeRigidBody(car.body)
  }
  world.free()
  return rows
}
if (process.argv[1]?.endsWith('starter-bench.ts')) console.log(JSON.stringify(await starterBench(), null, 2))
