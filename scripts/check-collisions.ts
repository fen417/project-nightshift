// Exercise the shipping Rapier mesh as well as the independent horizontal sweep.
import assert from 'node:assert/strict'
import R from '#rapier'
import { stock, models } from '../shared/catalog'
import { cityBoundary, crossedWall } from '../shared/cityBoundary'
import { edge, facilities, hideouts } from '../shared/curbs'
import { Car, idle, worldForCity } from '../shared/physics'
import { events } from '../shared/race'
import { onlineEvent } from '../shared/onlineCourses'
import { raceClosures } from '../shared/routeClosures'
import { attachRouteClosures } from '../shared/routeClosurePhysics'
import { ground, ring, roads, type Pose } from '../shared/roads'
import { alleyAt, serviceAlleys } from '../shared/serviceAlleys'
import { sidewalkOffset, sidewalkLift } from '../shared/sidewalks'
import { hullSize } from '../shared/vehicle/hull'

await R.init()
const world = worldForCity()
world.step()
type Point = Pick<Pose, 'x' | 'z'>
function ray(a: Point, b: Point) {
  return world.castRay(
    new R.Ray({ x: a.x, y: ground(a.x, a.z) + 0.6, z: a.z }, { x: b.x - a.x, y: 0, z: b.z - a.z }),
    1,
    true,
  )
}

const ends = new Map<string, number>()
const walls = cityBoundary()
for (const { a, b } of walls) {
  for (const p of [a, b]) {
    const key = Math.fround(p.x) + ',' + Math.fround(p.z)
    ends.set(key, (ends.get(key) ?? 0) + 1)
  }
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  assert.ok(len > 0 && len < 4.501)
  const at = (d: number) => ({
    x: (a.x + b.x) / 2 - (d * (b.z - a.z)) / len,
    z: (a.z + b.z) / 2 + (d * (b.x - a.x)) / len,
  })
  assert.ok(crossedWall(at(0.1), at(-0.1)))
  assert.ok(ray(at(0.1), at(-0.1)), 'Missing mesh face at ' + JSON.stringify(a))
}
for (const [key, n] of ends) assert.equal(n, 2, 'Open or branching seam at ' + key)
console.log(walls.length, 'wall segments, closed at float32 precision')
let probes = 0,
  walk = 0
for (const [ri, r] of roads.entries()) {
  for (let s = 0; s < r.length; s += 2)
    for (const side of [-1, 1]) {
      const w = sidewalkOffset(ri, s, side)
      const e = edge(ri, s, side)
      const a = r.at(s),
        b = r.at(s, e + side * (w - 0.55))
      assert.ok(!ray(a, b) && !crossedWall(a, b), 'Blocked road ' + [ri, s, side])
      probes++
      if (w >= 2.25) walk++
    }
}
for (const a of serviceAlleys)
  for (const side of [-1, 0, 1]) {
    const left = side * (a.width - 0.5)
    assert.ok(!ray(alleyAt(a, 0, left), alleyAt(a, a.length, left)), a.id)
  }
for (const { ri, s, side } of [...facilities, ...hideouts]) {
  const r = roads[ri]
  assert.ok(!ray(r.at(s), r.at(s, edge(ri, s, side) - side * 0.25)))
}
console.log(
  probes,
  'road probes including',
  walk,
  'sidewalks,',
  serviceAlleys.length,
  'alleys,',
  facilities.length + hideouts.length,
  'driveways',
)

let routes = 0,
  closures = 0
for (const [id, career] of events.entries())
  for (const event of [career, onlineEvent(id)]) {
    const local = !event.networkEdition
    const plan = raceClosures(event, local)
    const barrier = attachRouteClosures(world, plan)
    world.step()
    closures += plan.length
    const paths = [event.route ?? ring]
    if (local && event.fork) paths.push(event.fork.bypass)
    for (const path of paths) {
      routes++
      const length = Math.min(event.length, path.length)
      for (let d = 0; d < length; d += 2) {
        const s = event.start + d
        assert.ok(!ray(path.at(s, -1.4), path.at(s, 1.4)), 'Blocked route ' + [id, local, s])
      }
    }
    if (barrier) world.removeCollider(barrier, false)
  }
console.log(routes, 'career, alternate and online paths,', closures, 'temporary closures')

const narrow = models.map((m, i) => ({ i, w: hullSize(m.shape).width })).sort((a, b) => a.w - b.w)[0]
const car = new Car(world, stock(narrow.i), roads[0].at(0))
function launch(p: Pose, speed: number, height = 0) {
  car.reset(p)
  if (height)
    car.body.setTranslation({ ...car.body.translation(), y: car.body.translation().y + height }, true)
  car.body.setLinvel({ x: speed * Math.sin(p.yaw), y: 0, z: speed * Math.cos(p.yaw) }, true)
}
function tick() {
  car.before(idle, 0)
  world.step()
  car.after()
}
// Both of these T joints in Lumen used to have a 2 m opening.
for (const speed of [10, 60, 95, 120])
  for (const [x, z, yaw, limit] of [
    [-1436, -1460, -Math.PI / 2, 11.1],
    [-540, -1372, 0, 11.7],
  ]) {
    launch({ x, z, yaw }, speed)
    let peak = 0
    for (let i = 0; i < Math.ceil(2400 / speed); i++) {
      tick()
      peak = Math.max(peak, (car.x - x) * Math.sin(yaw) + (car.z - z) * Math.cos(yaw))
    }
    assert.ok(peak > 8.5 && peak < limit, 'Bad junction contact ' + [x, speed, peak])
  }
// Approach diagonally, first from the road, then from the sidewalk.
for (const dir of [1, -1]) {
  launch({ x: -1250, z: -1267.6 - dir * 1.5, yaw: Math.PI / 2 - dir * 0.16 }, 18)
  for (let i = 0; i < 105; i++) tick()
  assert.ok((car.z + 1267.6) * dir > 0.6 && !car.lastHit)
}
// Travel along the sidewalk with both axles on the raised deck.
const r = roads[24]
const start = r.at(160, -r.halfWidth - 1.75)
assert.ok(Math.abs(sidewalkLift(start.x, start.z)! - 0.2) < 0.001)
launch(start, 20)
for (let i = 0; i < 160; i++) tick()
assert.ok(car.x > start.x + 28 && !car.lastHit)
// An artificially high jump bypasses the vertical trimesh entirely.
launch({ x: -1240, z: -1278, yaw: 0 }, 95, 18)
for (let i = 0; i < 35; i++) tick()
assert.ok(car.z < -1264 && car.z > -1266)
world.free()
console.log('Sidewalk, high-speed seam and airborne escape regression checks passed')
