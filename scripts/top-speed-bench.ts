// Closed-course rolling-road measurement. The repeated straight is a real
// dry, level strip of runway. Reposition only the runway station at the end:
// preserve the complete drivetrain, wheel state and body velocity.
import R from '#rapier'
import { models, stock, type Build, type Upgrade } from '../shared/catalog'
import { Car, idle, step } from '../shared/physics'
import { angle, clamp } from '../shared/roads'

export async function topSpeedBench(cases: readonly [number, boolean][]) {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  const rows: { id: number; full: boolean; kph: number; min: number; max: number }[] = []
  try {
    for (const [id, full] of cases) {
      const b: Build = stock(id)
      if (full) for (const part of Object.keys(b.mods) as Upgrade[]) b.mods[part] = 3
      const car = new Car(world, b, { x: 1550, z: -300, yaw: 0 }, 'Balanced')
      let sum = 0,
        min = Infinity,
        max = 0
      // Fixed, stated measurement window rather than an extrapolated or
      // redline-derived speed. No impulses, nitro or gearing adjustments.
      for (let i = 0; i < 12_100; i++) {
        const steer = clamp(-angle(car.yaw) * 1.3 + (1550 - car.x) * 0.035, -0.12, 0.12)
        car.before({ ...idle, gas: i >= 100 ? 1 : 0, steer }, 0)
        world.step()
        car.after()
        if (car.z > 320) {
          const p = car.body.translation()
          car.body.setTranslation({ x: p.x, y: p.y, z: p.z - 640 }, true)
          car.acceptSupport()
        }
        if (i >= 11_100) {
          const v = car.groundSpeed * 3.6
          sum += v
          min = Math.min(min, v)
          max = Math.max(max, v)
        }
      }
      rows.push({ id, full, kph: Math.round(sum / 1000), min: +min.toFixed(2), max: +max.toFixed(2) })
      world.removeRigidBody(car.body)
    }
  } finally {
    world.free()
  }
  return rows
}
if (process.argv[1]?.endsWith('top-speed-bench.ts')) {
  console.log(
    JSON.stringify(
      await topSpeedBench(
        Array.from(models.keys()).flatMap(
          (id) =>
            [
              [id, false],
              [id, true],
            ] as [number, boolean][],
        ),
      ),
      null,
      2,
    ),
  )
}
