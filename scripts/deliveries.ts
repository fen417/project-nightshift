import R from '#rapier'
import { stock } from '../shared/catalog'
import { angle, clamp, distance, roads } from '../shared/roads'
import { Session } from '../shared/session'
import { Run, autopilot } from '../shared/race'
import { directions } from '../shared/roadGraph'
import { Roam } from '../src/world/roam'
import { Career } from '../src/career'
import { jobs, contracts, depots } from '../src/world/venues'
import assert from 'node:assert/strict'
await R.init()
const career = new Career()
for (const [id, job] of jobs.entries()) {
  if (process.env.ORDER && +process.env.ORDER !== id) continue
  const contract = contracts[id]
  const spawn = roads[job.ri].at(job.s)
  spawn.yaw = directions(job, depots[contract.route[1]]).path.at(0).yaw
  const traffic = process.argv.includes('--traffic')
  const s = new Session(stock(), 'Balanced', 5, undefined, traffic, spawn)
  const c = s.player
  const roam = new Roam(
    career,
    (msg) => console.log(msg),
    () => {},
  )
  roam.set(job)
  roam.update(c, 0)
  assert.ok(roam.start(job))
  let route,
    run: Run | undefined,
    collisions = 0,
    impact = 0
  for (let i = 0; i < contract.time * 100 + 100 && roam.delivery; i++) {
    roam.update(c, s.time)
    if (!roam.delivery) break
    if (roam.pending && roam.stopped) {
      roam.arrive()
      continue
    }
    const plan = roam.gps.guide!
    if (route !== plan.path) {
      route = plan.path
      run = new Run({
        title: 'GPS',
        kind: 'time',
        start: 0,
        length: route.length,
        target: 400,
        reward: 0,
        area: 0,
        route,
      })
    }
    const input = autopilot(c, run!, id === 5 ? 1 : 3, id === 5 ? 0.65 : id === 3 ? 0.62 : 0.7)
    // Deliver in the right-hand lane. The racing line can lead straight
    // into the queue of oncoming cars at the far end of a tight turn.
    const v = Math.abs(c.speed)
    const lane = 3.36 * clamp((plan.remaining - 8) / 18)
    const q = route.at(plan.progress + clamp(4.25 + v * 0.47, 6, 19), lane)
    const delta = angle(Math.atan2(q.x - c.x, q.z - c.z) - c.yaw)
    input.steer = clamp((delta - (c.lateral / Math.max(v, 8)) * 0.25) * (1.47 + v * v * 0.00105), -1, 1)
    if (Math.abs(delta) > 1.32) {
      input.gas = c.speed > 4 ? 0 : 0.58
      input.brake = c.speed > 5 ? 1 : 0
      input.steer = Math.sign(delta)
    }
    if (plan.remaining < 7 + (c.speed * c.speed) / 11) {
      input.gas = 0
      input.brake = 1
    }
    // Watch moving traffic in front instead of trying to drive through it.
    if (traffic) {
      const pos = c.body.linvel()
      for (const other of s.cars.slice(1)) {
        const x = other.x - c.x,
          z = other.z - c.z
        const ahead = x * Math.sin(c.yaw) + z * Math.cos(c.yaw)
        if (ahead < 0.6 || ahead > 52) continue
        const side = Math.abs(x * Math.cos(c.yaw) - z * Math.sin(c.yaw))
        const lead = other.speed * Math.cos(other.yaw - c.yaw)
        if (side < 2.2 && lead > 0.1 && ahead < 7 + c.speed * 0.8) {
          input.gas = 0
          input.brake = Math.max(input.brake, clamp((c.speed - lead) * 0.45 + (8 - ahead) * 0.2))
          if (c.speed < 0.4) input.brake = 0
          continue
        }
        const dx = Math.sin(other.yaw) * other.speed - pos.x,
          dz = Math.cos(other.yaw) * other.speed - pos.z
        const when = clamp(-(x * dx + z * dz) / Math.max(0.001, dx * dx + dz * dz), 0, 1.65)
        if (Math.hypot(x + dx * when, z + dz * when) > 3.85) continue
        if (
          Math.abs(angle(c.yaw - other.yaw)) > 2.5 &&
          Math.abs(x * Math.cos(c.yaw) - z * Math.sin(c.yaw)) > 2.8
        )
          continue
        input.gas = 0
        input.brake = c.speed > 1 ? 1 : 0
      }
    }
    if (process.argv.includes('--debug') && i > 1300 && i % 30 === 0) {
      const near = s.cars.slice(1).filter((q) => distance(c, q) < 20)
      if (near.length)
        console.log(
          i,
          ...[c, ...near].map(
            (q) => '(' + [q.x, q.z, q.speed, q.yaw].map((v) => v.toFixed(1)).join(' ') + ')',
          ),
          input.gas.toFixed(1),
          input.steer.toFixed(1),
          input.brake.toFixed(1),
        )
    }
    s.tick(input)
    if (c.impact > impact + 0.12) collisions++
    impact = c.impact
  }
  const ok = career.p.jobs.includes('delivery-' + id)
  console.log(
    id,
    ok,
    s.time.toFixed(1),
    Math.floor(s.distance),
    collisions,
    Math.floor(c.x),
    Math.floor(c.z),
    Math.round(distance(c, roam.destination?.point ?? depots[contract.route.at(-1)!].point)),
    roam.gps.guide?.remaining,
  )
  s.dispose()
  assert.ok(ok, 'Delivery did not finish ' + contract.name)
}
if (!process.env.ORDER) assert.ok(career.p.badges.includes('Ночной курьер'))
console.log(career.p.jobs)
