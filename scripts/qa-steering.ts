import assert from 'node:assert/strict'
import R from '#rapier'
import { Car, idle, step, type Assist } from '../shared/physics'
import { models, stock } from '../shared/catalog'
import { angle, clamp } from '../shared/roads'
import { Controls, axisValue } from '../src/input'
import { settings } from '../src/settings'

await R.init()
const deg = 180 / Math.PI,
  r = (n: number) => Number(n.toFixed(3))
type Pattern = 'circle' | 'turn' | 'slalom' | 'highway' | 'drift'
function measure(id: number, mode: Assist, kph: number, pattern: Pattern) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  const car = new Car(world, stock(id), { x: 0, z: 0, yaw: 0 }, mode),
    inputs = new Controls()
  inputs.gamepad = () => undefined
  const tick = (steer: number, gas: number, hand = false) => {
    car.before({ ...idle, steer, gas, hand }, 0)
    world.step()
    car.after()
  }
  for (let i = 0; i < 75; i++) tick(0, 0)
  const v = kph / 3.6
  car.body.setLinvel({ x: 0, y: 0, z: v }, true)
  car.tires.forEach((t) => (t.speed = v))
  car.after()
  const dist = (a: number, b: number) => Math.hypot(a, b)
  let sumDist = 0,
    arc = 0,
    prev = car.yaw,
    x = car.x,
    z = car.z,
    peakYaw = 0,
    steerAt100 = 0,
    yawAt400 = 0,
    sweep = 0,
    initial = car.yaw,
    lastSide = 1,
    reversals = 0,
    crossMs = 0,
    reverseStart = -1,
    maxDrift = 0
  const n = pattern === 'circle' ? 500 : pattern === 'slalom' ? 320 : 200
  for (let i = 0; i < n; i++) {
    let aim = 0
    if (pattern === 'circle') aim = 1
    else if (pattern === 'turn') aim = i < 70 ? 1 : 0
    else if (pattern === 'slalom') aim = (Math.floor(i / 65) % 2 ? -1 : 1) * 0.6
    else if (pattern === 'highway') aim = i < 30 ? 0.23 : 0
    else aim = i < 70 ? 0.65 : i < 115 ? -0.35 : 0
    // Keys and stick go through the game's actual mapping before the fixed-step physics.
    let steer = 0
    if (pattern === 'circle' || pattern === 'turn') {
      if (aim) inputs.press(settings.keys.right)
      else inputs.keys.delete(settings.keys.right)
      steer = inputs.sample().steer
      inputs.consumed()
    } else steer = axisValue(aim, settings.dead) * settings.sensitivity
    const gas =
      pattern === 'circle' ? clamp((v - car.speed) * 0.55 + 0.04) : pattern === 'drift' ? 0.27 : 0.075
    tick(steer, gas, pattern === 'drift' && i >= 32 && i < 72)
    const dy = angle(car.yaw - prev),
      rate = dy / step
    if (i >= 65) {
      sumDist += dist(car.x - x, car.z - z)
      arc += dy
    }
    if (i === 9) steerAt100 = car.steering * deg
    if (i === 39) yawAt400 = angle(car.yaw - initial) * deg
    sweep += Math.abs(dy)
    peakYaw = Math.max(peakYaw, Math.abs(rate) * deg)
    maxDrift = Math.max(maxDrift, Math.abs(car.lateral))
    const s = Math.sign(aim)
    if (pattern === 'slalom' && s && s !== lastSide) {
      lastSide = s
      reverseStart = i
    }
    if (reverseStart >= 0 && Math.sign(rate) === s) {
      crossMs += (i - reverseStart) * 10
      reversals++
      reverseStart = -1
    }
    prev = car.yaw
    x = car.x
    z = car.z
  }
  const out = {
    model: models[id].name,
    mode,
    kph,
    pattern,
    steer100deg: r(steerAt100),
    yaw400deg: r(yawAt400),
    radius: pattern === 'circle' ? r(sumDist / Math.max(0.001, Math.abs(arc))) : null,
    sweep: r(deg * sweep),
    reverseMs: reversals ? r(crossMs / reversals) : null,
    peakYawRate: r(peakYaw),
    endYawRate: r(Math.abs(car.body.angvel().y) * deg),
    endSpeed: r(car.speed * 3.6),
    peakSlipSpeed: r(maxDrift),
  }
  assert.ok(Number.isFinite(out.sweep + out.peakSlipSpeed + car.speed))
  world.free()
  return out
}
const rows = []
for (const a of ['Arcade', 'Balanced', 'Simulation'] as Assist[])
  for (const id of [0, 1, 3, 9]) {
    for (const [k, type] of [
      [12, 'circle'],
      [55, 'turn'],
      [55, 'slalom'],
      [130, 'highway'],
      [60, 'drift'],
    ] as const)
      rows.push(measure(id, a, k, type))
  }
console.log(JSON.stringify(rows))
// Approval gate uses the whole model/mode matrix, not only a screenshot or visual animation.
if (process.argv.includes('--verify')) {
  for (const row of rows) {
    if (row.pattern === 'circle') assert.ok(row.radius! > 3 && row.radius! < 4.9, JSON.stringify(row))
    if (row.pattern === 'slalom')
      assert.ok(row.reverseMs !== null && row.reverseMs >= 80 && row.reverseMs <= 145, JSON.stringify(row))
    if (row.pattern === 'highway')
      assert.ok(row.endYawRate < 0.2 && row.peakYawRate < 7.5, JSON.stringify(row))
    if (row.pattern === 'drift')
      assert.ok(row.peakSlipSpeed > 1.8 && row.endYawRate < 2.5, JSON.stringify(row))
  }
}
