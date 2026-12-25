import R from '#rapier'
import { Car, idle, step, worldForCity, type Assist, type Input } from '../shared/physics'
import { models, stock, tune, type Upgrade } from '../shared/catalog'
import { roads, angle, clamp, ground, type Pose } from '../shared/roads'
import { Tire } from '../shared/vehicle/tire'

const round = (n: number) => +n.toFixed(4)
const runway = { x: 1550, z: 0, yaw: 0 }
type Setup = 'stock' | 'max' | 'low'
function build(id: number, setup: Setup) {
  const spec = stock(id)
  if (setup === 'max') for (const key of Object.keys(spec.mods)) spec.mods[key as Upgrade] = 3
  if (setup === 'low') spec.height = 2
  return spec
}
function rig(
  world: R.World,
  id: number,
  setup: Setup,
  mode: Assist,
  wet: number,
  p: Pose,
  kph: number,
  settle = 70,
) {
  const car = new Car(world, build(id, setup), p, mode)
  const tick = (u: Partial<Input> = {}) => {
    car.before({ ...idle, ...u }, wet)
    world.step()
    car.after()
  }
  for (let i = 0; i < settle; i++) tick()
  if (kph) {
    const speed = kph / 3.6
    car.body.setLinvel({ x: speed * Math.sin(p.yaw), y: 0, z: speed * Math.cos(p.yaw) }, true)
    car.tires.forEach((t) => (t.speed = speed))
    car.after()
  }
  return { car, tick, finish: () => world.removeRigidBody(car.body) }
}
export function turn(
  world: R.World,
  id: number,
  setup: Setup,
  mode: Assist,
  wet: number,
  kph: number,
  kind: 'tap' | 'hold' | 'reverse' | 'drift' | 'light',
) {
  const { car, tick, finish } = rig(world, id, setup, mode, wet, runway, kph)
  let airborne = 0,
    longest = 0,
    zero = 0,
    maxG = 0,
    peakLift = 0,
    course = 0,
    dx = 0,
    reversal = -1,
    recovered = -1,
    peakSide = 0,
    maxRoll = 0
  const history: number[] = []
  let lastAngle = 0,
    release = false
  const isDrift = kind === 'drift' || kind === 'light'
  const length = kind === 'tap' ? 100 : kind === 'hold' ? 250 : isDrift ? 322 : 130
  for (let i = 0; i < length; i++) {
    if (i >= 72 && car.lateral > -1.8) release = true
    const steer =
      kind === 'tap'
        ? i < 15
          ? 0.95
          : 0
        : kind === 'hold'
          ? 0.95
          : kind === 'reverse'
            ? i < 65
              ? 0.65
              : -0.65
            : i < 72
              ? 0.65
              : kind === 'light'
                ? i < 115
                  ? -0.35
                  : 0
                : release
                  ? 0
                  : -0.65
    tick({ steer, gas: isDrift ? 0.27 : 0.075, hand: isDrift && i >= 32 && i < 72 })
    const { x, z } = car.body.linvel()
    const bearing = Math.atan2(x, z)
    if (i === 49) course = (bearing * 180) / Math.PI
    if (i === 99) dx = car.x - runway.x
    const delta = angle(bearing - lastAngle)
    if (i >= 65 && reversal < 0 && delta < 0) reversal = (i - 64) * 10
    history.push(delta * Math.hypot(x, z))
    lastAngle = bearing
    if (i >= 9) {
      let sum = 0
      for (let j = i - 9; j <= i; j++) sum += history[j]
      maxG = Math.max(maxG, Math.abs(sum) / 0.981)
    }
    peakLift = Math.max(peakLift, car.y - ground(car.x, car.z) - 0.04)
    maxRoll = Math.max(maxRoll, Math.abs(car.roll))
    peakSide = Math.max(peakSide, Math.abs(car.lateral))
    if (i >= 72 && recovered < 0 && Math.abs(car.lateral) < 1.8 && Math.abs(car.body.angvel().y) < 0.35)
      recovered = (i - 71) * 10
    if (car.loads.reduce((a, v) => a + v, 0) < 0.05 * 9.81 * car.spec.kg) {
      airborne += 10
      zero += 10
      longest = Math.max(longest, zero)
    } else zero = 0
  }
  const result = {
    id,
    setup,
    mode,
    wet,
    kph,
    kind,
    stress: kph > car.spec.max,
    airborne,
    longest,
    maxG: round(maxG),
    lift: round(peakLift),
    maxRoll: round(maxRoll),
    course: round(course),
    dx: round(dx),
    reversal,
    recovered,
    peakSide: round(peakSide),
    exit: round(car.groundSpeed * 3.6),
  }
  finish()
  return result
}
export function start(world: R.World, id: number, setup: Setup, station: number, dir: number) {
  const road = roads[station ? 18 : 16]
  const s = station || 2400
  const p = road.at(s)
  if (dir < 0) p.yaw += Math.PI
  const { car, tick, finish } = rig(world, id, setup, 'Balanced', 0, p, 0, 450)
  const minAxle = () =>
    Math.min(car.loads[0] + car.loads[1], car.loads[2] + car.loads[3]) / (9.81 * car.spec.kg)
  const stationary = round(minAxle())
  let axleZero = 0,
    limiter = 0,
    collision = 0
  const drive = (gas: number, brake: number) => {
    const q = road.nearest(car)
    const aim = road.at(q.s + dir * Math.max(6, car.speed * 0.48))
    tick({ gas, brake, steer: clamp(2.4 * angle(Math.atan2(aim.x - car.x, aim.z - car.z) - car.yaw), -1, 1) })
    if (car.collision) collision++
  }
  for (let i = 0; i < 500; i++) {
    drive(1, 0)
    if (minAxle() < 0.001) axleZero++
    if (car.gearbox.limiter) limiter++
  }
  const kph = round(car.speed * 3.6)
  let brakeMs = 0
  while (car.speed > 0.3 && brakeMs < 7000) {
    drive(0, 1)
    brakeMs += 10
  }
  const result = { id, setup, station, dir, stationary, axleZero, limiter, kph, brakeMs, collision }
  finish()
  return result
}
export function straight(world: R.World, id: number, setup: Setup, wet: number, x: number, compound = 0) {
  const { car, tick, finish } = rig(world, id, setup, 'Balanced', wet, { ...runway, x }, 0)
  car.build.compound = compound
  car.spec = tune(car.build)
  let accel = 0
  while (car.speed < 100 / 3.6 && accel < 25) {
    tick({ gas: 1 })
    accel += step
  }
  const z = car.z
  let locked = 0,
    maxYaw = 0
  for (let i = 0; i < 1000 && car.speed > 0.3; i++) {
    tick({ brake: 1 })
    if (car.speed > 5 && car.tires.some((t) => Math.abs(t.speed) < 0.01)) locked++
    maxYaw = Math.max(maxYaw, Math.abs(car.yaw))
  }
  const result = {
    id,
    setup,
    wet,
    x,
    compound,
    accel: round(accel),
    stop: round(car.z - z),
    locked,
    maxYaw: round(maxYaw),
  }
  finish()
  return result
}
export function gripCurve() {
  return [0.1, 0.12, 0.2, 0.35, 0.6, 1, 2].map((slip) => {
    const tire = new Tire()
    tire.speed = 30 * (1 + slip)
    tire.solve(step, 3400, 1.05, 30, 0, 0, 0, false, 12, 0, 1.5)
    return { slip, ratio: round(tire.ratio), force: round(tire.fx / 3400) }
  })
}
async function main() {
  await R.init()
  const quick = process.argv.includes('--quick')
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  const city = worldForCity()
  const turns = [],
    starts = [],
    runs = []
  for (const id of models.keys()) {
    const setups: Setup[] = quick ? ['stock'] : ['stock', 'max', 'low']
    for (const setup of setups) {
      if (!quick || [0, 1, 6].includes(id))
        for (const station of quick ? [610] : [0, 490, 521, 610])
          for (const dir of [1, -1]) starts.push(start(city, id, setup, station, dir))
      for (const wet of [0, 1]) {
        if (setup !== 'low') runs.push(straight(world, id, setup, wet, 1550))
        if (setup === 'stock' && [0, 6].includes(id)) {
          for (const x of [1600, 1562.6]) runs.push(straight(world, id, setup, wet, x))
          if (wet) for (const compound of [1, 2]) runs.push(straight(world, id, setup, wet, 1550, compound))
        }
        for (const mode of ['Arcade', 'Balanced', 'Simulation'] as const) {
          if (quick && (mode === 'Simulation' || (wet && ![0, 6].includes(id)))) continue
          for (const kph of quick ? [120, 160, 200, 250] : [30, 70, 100, 120, 160, 200, 250]) {
            if (kph >= 70) turns.push(turn(world, id, setup, mode, wet, kph, 'hold'))
            if (setup !== 'stock') continue
            turns.push(turn(world, id, setup, mode, wet, kph, 'tap'))
            if (kph >= 160) turns.push(turn(world, id, setup, mode, wet, kph, 'reverse'))
            if (kph >= 70 && kph <= 200) turns.push(turn(world, id, setup, mode, wet, kph, 'drift'))
            if (!quick && (kph === 70 || kph === 120))
              turns.push(turn(world, id, setup, mode, wet, kph, 'light'))
          }
        }
      }
    }
  }
  world.free()
  city.free()
  console.log(JSON.stringify({ turns, starts, runs, grip: gripCurve() }))
}
if (process.argv[1]?.endsWith('qa-handling034.ts')) await main()
