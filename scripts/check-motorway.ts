import assert from 'node:assert/strict'
import R from '#rapier'
import { models, stock, type Upgrade } from '../shared/catalog'
import { Car, idle, step, worldForCity, type Assist } from '../shared/physics'
import { angle, clamp, offset, roads, type Pose } from '../shared/roads'
import { crossedWall } from '../shared/cityBoundary'
import { Link } from '../src/client'
import type { State } from '../shared/network'

await R.init()
const world = worldForCity()
function launch(car: Car, p: Pose, kmh: number) {
  car.reset(p)
  car.speed = kmh / 3.6
  car.gear = kmh > 140 ? 4 : 3
  car.freeRoll(0)
  for (const tire of car.tires) tire.speed = car.speed
  car.body.setLinvel({ x: car.speed * Math.sin(p.yaw), y: 0, z: car.speed * Math.cos(p.yaw) }, true)
}
function build(id: number, upgraded: boolean) {
  const b = stock(id)
  if (upgraded) {
    for (const key of Object.keys(b.mods) as Upgrade[]) b.mods[key] = 3
    b.compound = 2
    b.height = 2
  }
  return b
}

// Actual authored sweeping roads with their real city colliders. A calibrated
// analogue aim and short full-lock keyboard corrections follow the same
// centreline. No pose resets, hidden path assistance or slowing for a wall.
let trials = 0, sumRms = 0, worst = 0
function arc(id: number, wet: number, kmh: number, mode: Assist, upgraded: boolean, ri: number, from: number, digital: boolean) {
  const r = roads[ri]
  const c = new Car(world, build(id, upgraded), r.at(from), mode)
  launch(c, r.at(from), kmh)
  let n = 0, squared = 0, peak = 0, hits = 0, sumSpeed = 0
  for (let i = 0; i < 250; i++) {
    const p = r.nearest(c)
    const aim = r.at(p.s + 22 + c.groundSpeed * 0.3)
    const cmd = angle(Math.atan2(aim.x - c.x, aim.z - c.z) - c.yaw) - Math.atan2(c.lateral, c.speed) * 0.4
    let steer = clamp(cmd * 3.6, -1, 1)
    if (digital) steer = Math.abs(steer) > 0.10 ? Math.sign(steer) : 0
    c.before({ ...idle, gas: clamp(0.38 + (kmh / 3.6 - c.groundSpeed) * 0.14), steer }, wet)
    world.step()
    c.after()
    hits += Number(c.wallRubbing || c.collision > 0)
    const lane = r.nearest(c).lane
    const slip = Math.abs(Math.atan2(c.lateral, c.speed))
    assert(slip < 0.22, 'Uncontrolled car on a fast sweeper')
    if (i > 40) {
      n++
      squared += lane * lane
      peak = Math.max(peak, Math.abs(lane))
      sumSpeed += c.groundSpeed * 3.6
    }
  }
  const rms = Math.sqrt(squared / n)
  assert(hits === 0 && peak < r.halfWidth - 1 && sumSpeed / n > kmh * 0.87,
    JSON.stringify({ id, wet, kmh, mode, upgraded, ri, digital, hits, peak, rms }))
  sumRms += rms
  worst = Math.max(worst, peak)
  trials++
  world.removeRigidBody(c.body)
}
for (const id of models.keys()) for (const wet of [0, 1]) for (const kmh of [160, 190])
  for (const digital of [false, true]) for (const upgraded of [false, true])
    for (const [ri, s] of [[0, 230], [14, 650]]) arc(id, wet, kmh, 'Balanced', upgraded, ri, s, digital)
for (const id of [0, 3, 6, 7, 10]) for (const wet of [0, 1])
  for (const digital of [false, true]) arc(id, wet, 190, 'Arcade', false, 16, 810, digital)
console.log('Motorway', trials, 'real-road passes; 0 wall contacts; mean RMS', (sumRms / trials).toFixed(2), 'm, worst deviation', worst.toFixed(2), 'm')

// Both actual airport boundaries run parallel to a long road segment.
// Measure their position from the authored geometry, not a test-only box.
const runway = roads[16]
function wallSite(s: number, side: number) {
  const p = runway.at(s)
  const wall = crossedWall(p, offset(p, side * 50, 0))!
  assert(wall)
  const dx = wall.b.x - wall.a.x, dz = wall.b.z - wall.a.z, length = Math.hypot(dx, dz)
  let tx = dx / length, tz = dz / length
  if (tx * Math.sin(p.yaw) + tz * Math.cos(p.yaw) < 0) { tx = -tx; tz = -tz }
  const ox = side * tz, oz = -side * tx, distance = (wall.a.x - p.x) * ox + (wall.a.z - p.z) * oz
  return { p: { x: p.x + ox * distance, z: p.z + oz * distance }, ox, oz, yaw: Math.atan2(tx, tz), side }
}
type Site = ReturnType<typeof wallSite>
function onWall(site: Site, gap: number, bearing: number): Pose {
  return { x: site.p.x - site.ox * gap, z: site.p.z - site.oz * gap, yaw: site.yaw + site.side * bearing }
}
let wallTicks = 0, head = 0, scrapes = 0
function staleSnapshot(car: Car, mode: 'server' | 'direct') {
  const link = new Link({ grid() {}, start() {}, finish() {}, disconnected() {} }, () => 1000)
  Object.assign(link, { s: { player: car, cars: [car] }, received: 980, mode })
  const correct = (link as unknown as { correct(d: Partial<State>, age: number, now: number, x: number, z: number): void }).correct.bind(link)
  const v = car.body.linvel(), speed = car.groundSpeed
  const data = { x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: v.x * 1.5, vz: v.z * 1.5 }
  assert(car.wallRubbing)
  correct(data, 0.02, 1000, car.x, car.z)
  assert(car.groundSpeed <= speed + 1e-4, 'Stale host velocity restored speed against a wall')
  correct({ ...data, vx: v.x * 0.8, vz: v.z * 0.8 }, 0.02, 1000, car.x, car.z)
  assert(car.groundSpeed < speed - 0.001, 'Slower authoritative velocity was ignored')
  // Tow/reset clears the flag. Off the wall a normal host correction can speed up again.
  launch(car, runway.at(2110), 100)
  assert(!car.wallRubbing)
  const clear = car.body.linvel(), clearSpeed = car.groundSpeed
  correct({ x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: clear.x * 1.2, vz: clear.z * 1.2 }, 0.02, 1000, car.x, car.z)
  assert(car.groundSpeed > clearSpeed + 0.01)
  link.leave()
}
for (const id of [0, 6, 7, 10]) for (const side of [-1, 1]) for (const wet of [0, 1]) {
  const site = wallSite(2110 + (side < 0 ? 50 : 0), side)
  for (const style of ['head', 'oblique', 'scrape'] as const) {
    const c = new Car(world, build(id, id === 6), runway.at(2110))
    launch(c, onWall(site, style === 'head' ? 7 : 2.1, style === 'head' ? Math.PI / 2 : style === 'oblique' ? 0.34 : 0.07), 160)
    let contact = 0, entry = 0
    for (let i = 0; i < 220; i++) {
      const prior = c.groundSpeed
      c.before({ ...idle, gas: 1, steer: style === 'head' ? 0 : side * 0.42 }, wet)
      const pre = c.body.linvel()
      world.step()
      c.after()
      if (c.wallRubbing) {
        contact++
        if (!entry) entry = prior
        assert(c.groundSpeed <= prior + 1e-4)
        assert(c.groundSpeed <= Math.hypot(pre.x, pre.z) + 1e-4)
      }
    }
    assert(contact > 0 && c.lastHit, 'Missed real wall')
    if (style === 'head') {
      head++
      assert(c.groundSpeed < 1 && c.hitSerial <= 3)
    } else {
      scrapes++
      assert(contact > 100 && c.groundSpeed < entry - 8, 'Held throttle did not lose speed on the wall')
      if (id === 0 && side === 1 && style === 'scrape' && !wet) {
        // Force a fresh moving contact if the final tick just left the face.
        for (let i = 0; !c.wallRubbing && i < 35; i++) {
          c.before({ ...idle, gas: 1, steer: 0.42 }, wet); world.step(); c.after()
        }
        staleSnapshot(c, 'server')
        launch(c, onWall(site, 2.1, 0.07), 160)
        for (let i = 0; !c.wallRubbing && i < 80; i++) {
          c.before({ ...idle, gas: 1, steer: 0.42 }, wet); world.step(); c.after()
        }
        staleSnapshot(c, 'direct')
      }
    }
    wallTicks += contact
    world.removeRigidBody(c.body)
  }
}
console.log('Wall', head, 'head-on impacts,', scrapes, 'oblique/scrape trials,', wallTicks, 'confirmed non-accelerating contact ticks; stale WebRTC/WSS correction guarded')

// Run just clear of the same real wall. No proximity penalty. A fixed
// column remains a normal collision, not continuous wall drag.
const probe = new Car(world, stock(0), runway.at(2110))
const site = wallSite(2110, 1)
launch(probe, onWall(site, 3.2, 0), 160)
for (let i = 0; i < 100; i++) {
  probe.before({ ...idle, gas: 1 }, 0)
  world.step()
  const raw = probe.body.linvel()
  probe.after()
  assert(!probe.wallRubbing)
  assert(Math.abs(probe.groundSpeed - Math.hypot(raw.x, raw.z)) < 1e-5)
}
const column = { x: 12.767, z: 29.507, yaw: 0 }
const lane = roads[0].at(roads[0].nearest(column).s)
const yaw = Math.atan2(column.x - lane.x, column.z - lane.z)
launch(probe, { x: column.x - 7 * Math.sin(yaw), z: column.z - 7 * Math.cos(yaw), yaw }, 65)
let fixtureHit = false
for (let i = 0; i < 90; i++) {
  probe.before(idle, 0)
  world.step()
  const raw = probe.body.linvel()
  world.contactPairsWith(probe.body.collider(0), (other) => {
    if (world.sidewalkFixtures.has(other.handle)) fixtureHit = true
  })
  probe.after()
  assert(!probe.wallRubbing)
  assert(Math.abs(probe.groundSpeed - Math.hypot(raw.x, raw.z)) < 1e-5)
}
assert(fixtureHit && probe.lastHit)
world.removeRigidBody(probe.body)
world.free()
