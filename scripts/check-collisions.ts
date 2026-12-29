// Exercise the shipping Rapier mesh as well as the independent horizontal sweep.
import assert from 'node:assert/strict'
import { checkRims, checkRoadside, checkRaceFurniture } from './check-roadside'
import R from '#rapier'
import { stock, models } from '../shared/catalog'
import { cityBoundary, crossedWall } from '../shared/cityBoundary'
import { edge, facilities, hideouts } from '../shared/curbs'
import { Car, idle, worldForCity } from '../shared/physics'
import { StreetPropIndex } from '../shared/police/contact'
import { streetItems } from '../shared/police/sites'
import { events } from '../shared/race'
import { onlineEvent } from '../shared/onlineCourses'
import { closureDepth, closureVertex, raceClosures } from '../shared/routeClosures'
import { attachRouteClosures } from '../shared/routeClosurePhysics'
import { angle, distance, ground, junctions, ring, roads, type Pose } from '../shared/roads'
import { alleyAt, serviceAlleys } from '../shared/serviceAlleys'
import { sidewalkOffset, sidewalkLift } from '../shared/sidewalks'
import { sidewalkPosts } from '../shared/sidewalkPosts'
import { railSpans, type Rail } from '../src/rendering/scenery/railPlan'
import { hullSize } from '../shared/vehicle/hull'

await R.init()
const world = worldForCity()
world.step()
type Point = Pick<Pose, 'x' | 'z'>
function ray(a: Point, b: Point, envelopeOnly = false) {
  return world.castRay(
    new R.Ray({ x: a.x, y: ground(a.x, a.z) + 0.6, z: a.z }, { x: b.x - a.x, y: 0, z: b.z - a.z }),
    1,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    envelopeOnly ? (q) => !world.sidewalkFixtures.has(q.handle) : undefined,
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
  assert.ok(ray(at(0.1), at(-0.1), true), 'Missing mesh face at ' + JSON.stringify(a))
}
for (const [key, n] of ends) assert.equal(n, 2, 'Open or branching seam at ' + key)
console.log(walls.length, 'wall segments, closed at float32 precision')
checkRims(ray)
const starts = new Map<string, Rail>(),
  finishes = new Map<string, Rail>()
const key = (p: Point) => p.x + ',' + p.z
for (const [ri, road] of roads.entries()) {
  for (let s = 0; s < road.length; s += 128) {
    for (const rail of railSpans(ri, s)) {
      const { a, b, length, concrete } = rail
      assert.ok(!starts.has(key(a)) && !finishes.has(key(b)), 'Duplicate rail')
      starts.set(key(a), rail)
      finishes.set(key(b), rail)
      // The front and rear folds must both run forwards through a miter.
      for (const offset of concrete ? [0, 1.08] : ri === 14 ? [0, 0.148] : [-0.101, 0.056]) {
        const x = b.x - a.x + offset * (b.scale * Math.cos(b.yaw) - a.scale * Math.cos(a.yaw))
        const z = b.z - a.z - offset * (b.scale * Math.sin(b.yaw) - a.scale * Math.sin(a.yaw))
        assert.ok(x * (b.x - a.x) + z * (b.z - a.z) > 0 && length > 0, 'Folded rail ' + [ri, s])
      }
    }
  }
}
let joins = 0
for (const [id, r] of starts) {
  const prev = finishes.get(id)
  assert.equal(!prev, r.start, 'Unwelded corner ' + id)
  if (!prev) continue
  assert.ok(!prev.end && prev.b === r.a, 'Split rail profile ' + id)
  joins++
}
// A pair of distinct end caps can still intersect if a tiny wall was
// skipped at a corner. Check the full plan outline, including the back.
const cells = new Map<number, Rail[]>()
const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)
function outline(r: Rail) {
  const at = (j: Rail['a'], d: number) => ({
    x: j.x + Math.cos(j.yaw) * j.scale * d,
    z: j.z - Math.sin(j.yaw) * j.scale * d,
  })
  const [l, h] = r.concrete ? [0, 1.08] : r.ri === 14 ? [0, 0.148] : [-0.101, 0.056]
  const p = [at(r.a, l), at(r.b, l), at(r.b, h), at(r.a, h)]
  return p.map((a, i) => [a, p[(i + 1) % 4]])
}
for (const r of starts.values()) {
  const p = outline(r)
  const home = Math.floor(r.a.x / 12) * 65536 + Math.floor(r.a.z / 12)
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      for (const s of cells.get(home + i * 65536 + j) ?? []) {
        if (r.b === s.a || s.b === r.a) continue
        const q = outline(s)
        const intersects = p.some(([a, b]) =>
          q.some(
            ([c, d]) => turn(a, b, c) * turn(a, b, d) < -1e-10 && turn(c, d, a) * turn(c, d, b) < -1e-10,
          ),
        )
        assert.ok(!intersects, 'Crossed profiles ' + [r.ri, r.station, s.ri, s.station])
      }
    }
  const list = cells.get(home) ?? []
  list.push(r)
  cells.set(home, list)
}
assert.ok(joins > 9000)
console.log(starts.size, 'rail sections,', joins, 'welded profiles')
const fixtures = [...world.sidewalkFixtures]
assert.equal(fixtures.length, sidewalkPosts.length)
for (const [i, [x, y, z, w, h, d, angle]] of sidewalkPosts.entries()) {
  const p = { x: x / 1000, z: z / 1000, yaw: angle / 100000 }
  for (const road of roads) {
    assert.ok(road.nearest(p).d - road.halfWidth > Math.hypot(w, d) / 2000, 'Post on asphalt ' + [x, z])
  }
  for (const [yaw, size] of [
    [p.yaw, d],
    [p.yaw + Math.PI / 2, w],
  ]) {
    const dir = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) }
    for (const height of [-0.4, 0.4]) {
      const reach = 1 + size / 2000
      const from = { x: p.x - reach * dir.x, y: (y + height * h) / 1000, z: p.z - reach * dir.z }
      const hit = world.castRay(
        new R.Ray(from, dir),
        2,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        (q) => q.handle === fixtures[i],
      )
      assert.ok(hit && Math.abs(hit.timeOfImpact - 1) < 0.001, 'Wrong post shape ' + [x, z])
    }
  }
}
console.log(4 * fixtures.length, 'support rays,', roads.length, 'roads')
let probes = 0,
  walk = 0
for (const [ri, r] of roads.entries()) {
  for (let s = 0; s < r.length; s += 2)
    for (const side of [-1, 1]) {
      const w = sidewalkOffset(ri, s, side)
      const e = edge(ri, s, side)
      const a = r.at(s),
        b = r.at(s, e + side * (w - 0.55))
      assert.ok(!ray(a, b, true) && !crossedWall(a, b), 'Blocked road ' + [ri, s, side])
      assert.ok(!ray(a, r.at(s, side * (r.halfWidth - 0.55))), 'Blocked lane ' + [ri, s, side])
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
  bends = 0,
  closures = 0
for (const [id, career] of events.entries())
  for (const event of [career, onlineEvent(id)]) {
    const local = !event.networkEdition
    const plan = raceClosures(event, local)
    const barrier = attachRouteClosures(world, plan)
    world.step()
    closures += plan.length
    for (const [index, gate] of plan.entries()) {
      // These arms used to leave 30–36 m dead ends on the northern
      // checkpoint route even with the earlier corner treatment.
      if (career.north && career.kind === 'checkpoint' && [126, 129].includes(gate.node)) {
        assert(gate.arc && distance(junctions[gate.node], gate) < 13, 'Deep pocket at junction ' + gate.node)
      }
      if (!gate.arc) continue
      const { points, joinLeft } = gate.arc
      if (joinLeft) {
        const prev = plan[index - 1]
        for (const depth of [-closureDepth / 2, closureDepth / 2]) {
          const a = closureVertex(prev, prev.right, 0, depth)
          const b = closureVertex(gate, gate.left, 0, depth)
          assert.deepEqual(a.map(Math.fround), b.map(Math.fround), 'Gap between adjoining barriers')
        }
      } else bends++
      let last: number | undefined
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i]
        const yaw = Math.atan2(b.x - a.x, b.z - a.z)
        if (last !== undefined) assert(Math.abs(angle(yaw - last)) < Math.PI / 9, 'Sharp barrier corner')
        last = yaw
        const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2
        const dx = Math.cos(yaw) * 0.55, dz = -Math.sin(yaw) * 0.55
        const probe = new R.Ray({ x: x - dx, y: ground(x, z) + 0.6, z: z - dz }, { x: dx, y: 0, z: dz })
        assert(barrier && barrier.castRay(probe, 2, true) >= 0, 'Missing curved barrier face')
      }
    }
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
assert(bends > 0)
console.log(routes, 'career, alternate and online paths,', closures, 'temporary closures,', bends, 'rounded turns')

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
// Strike a breakaway signal and a fixed hotel column from the road.
// A duplicate baked post would stop the car even after the light fell.
const signal = streetItems().find(({ point: p, site }) =>
  site?.signal && Math.hypot(p.x - 13.683, p.z - 145.43) < 0.01,
)!
const lights = new StreetPropIndex([signal])
for (const [x, z, breakaway] of [
  [13.683, 145.43, true],
  [12.767, 29.507, false],
] as const) {
  const r = roads[0],
    lane = r.at(r.nearest({ x, z, yaw: 0 }).s)
  const yaw = Math.atan2(x - lane.x, z - lane.z),
    dx = Math.sin(yaw),
    dz = Math.cos(yaw)
  for (const speed of [10, 60, 95, 120]) {
    const p = { x: x - 7 * dx, z: z - 7 * dz, yaw }
    signal.broken = -1
    launch(p, speed)
    let peak = 0,
      hit = false
    for (let i = 0; i < Math.ceil(1200 / speed); i++) {
      tick()
      if (breakaway) lights.hit(car, 1)
      hit ||= !!car.lastHit
      peak = Math.max(peak, (car.x - p.x) * dx + (car.z - p.z) * dz)
    }
    if (breakaway) assert.ok(signal.broken === 1 && peak > 7, 'Signal did not give way ' + [speed, peak])
    else assert.ok(hit && peak > 3 && peak < 6.2, 'Missed sidewalk impact ' + [x, z, speed, peak, hit])
  }
}
// Both of these T joints in Lumen used to have a 2 m opening.
for (const speed of [10, 60, 95, 120])
  for (const [x, z, yaw, limit] of [
    [-1436, -1460, -Math.PI / 2, 7.5 + 6],
    [-540, -1372, 0, 8 + 6],
  ]) {
    launch({ x, z, yaw }, speed)
    let peak = 0
    for (let i = 0; i < Math.ceil(2400 / speed); i++) {
      tick()
      peak = Math.max(peak, (car.x - x) * Math.sin(yaw) + (car.z - z) * Math.cos(yaw))
    }
    assert.ok(Math.abs(peak + hullSize(car.spec.shape).front - limit) < 0.16 && car.lastHit, 'Bad junction contact ' + [x, speed, peak])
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
// Centre cannot cross the north edge (10.4 m asphalt plus 6 m pavement).
assert.ok(car.z < -1261.6 && car.z > -1262.6)
checkRoadside(car)
checkRaceFurniture()
world.free()
console.log('Sidewalk, high-speed seam and airborne escape regression checks passed')
