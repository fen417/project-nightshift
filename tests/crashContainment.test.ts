import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { edge } from '../shared/curbs'
import { Car, idle, step, worldForCity } from '../shared/physics'
import { ground, offset, roads, type Pose } from '../shared/roads'
import { Session } from '../shared/session'

before(async () => {
  await R.init()
})

function incoming(c: Car, p: Pose, pace: number, airborne = 0) {
  c.reset(p)
  c.speed = pace
  if (airborne) c.body.setTranslation({ x: p.x, y: ground(p.x, p.z) + 0.59 + airborne, z: p.z }, true)
  c.body.setLinvel({ x: Math.sin(p.yaw) * pace, y: 0, z: Math.cos(p.yaw) * pace }, true)
}
function approach(road: number, station: number, side: number, degrees: number) {
  const p = roads[road].at(station, edge(road, station, side) - side * 3.7)
  p.yaw += (side * degrees * Math.PI) / 180
  return p
}

test('a fast downhill scrape in the actual drive loop never turns a vertical wall into a jump', () => {
  // On 0.22.2 this exact downhill panel changed -1.35 m/s into +44.55 m/s
  // vertically in one Rapier step. The driver was 97 m above the map 3.25 s later.
  const p = approach(3, 1122, 1, 15)
  const session = new Session(stock(5), 'Balanced', 0, undefined, false, p)
  try {
    const c = session.player
    incoming(c, p, 92)
    const initialReset = c.resetSerial
    let peakHeight = 0,
      peakCollision = 0,
      earlyVerticalKick = 0,
      earlyTangent = 0
    for (let i = 0; i < 350; ++i) {
      const prev = { x: c.x, y: c.y, z: c.z, vy: c.body.linvel().y }
      session.tick(idle)
      if (i < 48) earlyVerticalKick = Math.max(earlyVerticalKick, c.body.linvel().y - prev.vy)
      if (i === 40) earlyTangent = c.groundSpeed
      peakHeight = Math.max(peakHeight, c.y - ground(c.x, c.z))
      peakCollision = Math.max(peakCollision, c.collision)
      assert.ok(Math.hypot(c.x - prev.x, c.y - prev.y, c.z - prev.z) < 1.25, 'discontinuous recovery')
    }
    assert.ok(peakCollision > 3, 'must actually hit the panel')
    assert.ok(
      earlyVerticalKick < 3 && peakHeight < 6,
      'spurious upward launch: ' + [earlyVerticalKick, peakHeight],
    )
    assert.ok(earlyTangent > 65, 'scraping the wall must keep sliding, not stop the car')
    assert.equal(c.resetSerial, initialReset)
  } finally {
    session.world.free()
  }
})

test('angled city, service-yard and hill boundaries keep ground and crest impacts on the street', () => {
  const world = worldForCity()
  try {
    const c = new Car(world, stock(5), roads[0].at(0))
    for (const [road, station, side, degrees, pace, lift] of [
      [0, 62, -1, 15, 33, 0], // curved entrance to a recessed service yard
      [0, 72, -1, 90, 35, 0], // yard's outer frontage
      [16, 282, 1, 45, 63, 0], // oblique opposite-winding face
      [15, 998, 1, 15, 92, 0.8], // scrape just after a crest
      [1, 466, 1, 90, 92, 2.15], // used to sail over the top without touching it
      [15, 242, -1, 90, 92, 2.15], // opposing side
    ]) {
      incoming(c, approach(road, station, side, degrees), pace, lift)
      let hit = 0,
        outside = -Infinity,
        upwardImpulse = 0
      for (let i = 0; i < 55; ++i) {
        c.before(idle, 0)
        const vy = c.body.linvel().y // isolate the solver from suspension/aero/landing forces
        world.step()
        const dv = c.body.linvel().y - vy
        c.after()
        const q = roads[road].nearest(c)
        upwardImpulse = Math.max(upwardImpulse, dv)
        outside = Math.max(outside, side * (q.lane - edge(road, q.s, side)))
        hit = Math.max(hit, c.collision)
      }
      assert.ok(
        hit > 2 && outside < 0.15 && upwardImpulse < 2.0,
        [road, station, hit, outside, upwardImpulse].join(', '),
      )
      if (degrees === 15) assert.ok(c.groundSpeed > pace * 0.76, 'lost the tangential slide')
    }
  } finally {
    world.free()
  }
})

test('a roadblock or moving civilian still takes a real hit, without launching grounded cars', () => {
  const world = worldForCity(),
    p = roads[16].at(2500)
  try {
    const c = new Car(world, stock(5), p),
      npc = new Car(world, stock(9), p)
    for (const moving of [false, true]) {
      const obstacle = { ...p, yaw: p.yaw + (moving ? Math.PI : Math.PI / 2) }
      npc.body.setBodyType(moving ? R.RigidBodyType.KinematicPositionBased : R.RigidBodyType.Fixed, true)
      npc.reset(obstacle)
      incoming(c, offset(p, 0.7, -8), moving ? 55 : 36)
      let hit = 0,
        maxHeight = 0
      for (let i = 0; i < 65; i++) {
        if (moving) {
          const q = offset(p, 0, -14 * step * i)
          npc.body.setNextKinematicTranslation({ x: q.x, y: ground(q.x, q.z) + 0.59, z: q.z })
        }
        c.before(idle, 0)
        world.step()
        c.after()
        hit = Math.max(hit, c.collision)
        maxHeight = Math.max(maxHeight, c.y - ground(c.x, c.z))
      }
      assert.ok(hit > 8 && maxHeight < 1, 'ordinary vehicle contact: ' + [hit, maxHeight])
    }
  } finally {
    world.free()
  }
})
