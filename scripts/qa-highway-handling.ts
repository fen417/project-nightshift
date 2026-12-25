import R from '#rapier'
import { pathToFileURL } from 'node:url'
import { Car, idle, step, type Assist } from '../shared/physics'
import { models, stock } from '../shared/catalog'
import { angle, clamp } from '../shared/roads'
await R.init()
export type Pattern = 'held' | 'tap' | 'lane' | 'brake' | 'drift' | 'drag'
const degrees = 180 / Math.PI
export function probe(id: number, kph: number, pattern: Pattern, mode: Assist = 'Balanced', wet = 0) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  const c = new Car(world, stock(id), { x: 0, z: 0, yaw: 0 }, mode)
  const tick = (steer = 0, gas = 0, brake = 0, hand = false) => {
    c.before({ ...idle, steer, gas, brake, hand }, wet)
    world.step()
    c.after()
  }
  for (let i = 0; i < 100; i++) tick()
  const v = kph / 3.6
  c.body.setLinvel({ x: 0, y: 0, z: v }, true)
  c.tires.forEach((t) => (t.speed = v))
  c.after()
  let yawHalf = 0,
    yaw1 = 0,
    xHalf = 0,
    x1 = 0,
    peakYaw = 0,
    peakSlip = 0,
    peakSteer = 0,
    minLoads = Infinity,
    maxYaw = 0,
    yawRelease = 0,
    maxYawAfterRelease = 0
  let sumDist = 0,
    turnArc = 0,
    prev = c.yaw,
    x = c.x,
    z = c.z
  for (let i = 0; i < 220; i++) {
    const steer =
      pattern === 'held'
        ? 1
        : pattern === 'tap'
          ? i < 15
            ? 1
            : 0
          : pattern === 'lane'
            ? i < 35
              ? 0.45
              : i < 75
                ? -0.45
                : 0
            : pattern === 'brake'
              ? i < 75
                ? 0.78
                : 0
              : pattern === 'drift'
                ? i < 70
                  ? 0.65
                  : i < 115
                    ? -0.35
                    : 0
                : 0
    const gas =
      pattern === 'held'
        ? clamp((v - c.speed) * 0.55 + 0.04)
        : pattern === 'drift'
          ? 0.27
          : pattern === 'drag'
            ? 1
            : 0.12
    tick(steer, gas, pattern === 'brake' && i < 75 ? 0.6 : 0, pattern === 'drift' && i >= 32 && i < 72)
    peakYaw = Math.max(peakYaw, Math.abs(c.body.angvel().y) * degrees)
    maxYaw = Math.max(maxYaw, Math.abs(c.yaw) * degrees)
    peakSlip = Math.max(peakSlip, Math.abs(c.lateral))
    peakSteer = Math.max(peakSteer, Math.abs(c.steering) * degrees)
    minLoads = Math.min(
      minLoads,
      c.loads.reduce((a, b) => a + b, 0),
    )
    if (i === 49) {
      yawHalf = c.yaw * degrees
      xHalf = c.x
    }
    if (i === 99) {
      yaw1 = c.yaw * degrees
      x1 = c.x
    }
    if (i === 15) yawRelease = c.yaw * degrees
    if (i >= 15) maxYawAfterRelease = Math.max(maxYawAfterRelease, Math.abs(c.yaw) * degrees)
    if (i >= 100) {
      sumDist += Math.hypot(c.x - x, c.z - z)
      turnArc += angle(c.yaw - prev)
    }
    prev = c.yaw
    x = c.x
    z = c.z
  }
  const out = {
    id,
    model: models[id].name,
    mode,
    kph,
    wet,
    pattern,
    yawHalf,
    xHalf,
    yaw1,
    x1,
    peakYaw,
    peakSlip,
    peakSteer,
    minLoads,
    maxYaw,
    yawRelease,
    maxYawAfterRelease,
    endYawRate: Math.abs(c.body.angvel().y) * degrees,
    endSpeed: c.speed * 3.6,
    endX: c.x,
    endZ: c.z,
    radius: pattern === 'held' ? sumDist / Math.max(0.001, Math.abs(turnArc)) : null,
  }
  world.free()
  return out
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = []
  const ids = process.argv.includes('--fleet') ? models.map((_, i) => i) : [0, 1, 3, 7]
  for (const mode of ['Balanced', 'Arcade', 'Simulation'] as Assist[])
    for (const id of ids)
      for (const kph of [120, 180, 220])
        for (const wet of [0, 1])
          for (const pattern of ['held', 'tap', 'lane', 'brake'] as const)
            rows.push(probe(id, kph, pattern, mode, wet))
  for (const mode of ['Balanced', 'Arcade', 'Simulation'] as Assist[])
    for (const id of ids)
      for (const p of ['drift', 'drag'] as const) rows.push(probe(id, p === 'drift' ? 60 : 0, p, mode))
  console.log(JSON.stringify(rows))
}
