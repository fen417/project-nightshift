import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { ground, surface, roadLayer, roads, angle, clamp, offset } from '../shared/roads'
import { edge } from '../shared/curbs'
import { dimensions, stock, tune, wheelSites } from '../shared/catalog'
import profiles from '../shared/bodyProfiles.json'
import { Car, idle, worldForCity } from '../shared/physics'
import { LandingContacts } from '../shared/vehicle/landing'
import { pavementLift } from '../shared/vehicle/roadSkin'
import { VehicleMotion, type VehiclePose } from '../src/rendering/vehiclePose'
before(() => R.init())

// Independent sampler of city.ts's drawn ribbon: same 2 m stations, six cross-road
// strips and triangle diagonal; do not test the contact solver against itself.
function tarmac(ri: number, x: number, z: number) {
  const road = roads[ri],
    n = Math.ceil(road.length / 2),
    ds = road.length / n
  const at = road.nearest({ x, z, yaw: 0 }).s,
    start = Math.floor(at / ds)
  function vertex(s: number, k: number) {
    const q = road.at(s, Math.abs(k) === 3 ? edge(ri, s, Math.sign(k)) : (road.halfWidth * k) / 3)
    return [q.x, ground(q.x, q.z) + roadLayer(ri), q.z]
  }
  for (let j = Math.max(0, start - 2); j < Math.min(n, start + 3); j++)
    for (let k = -3; k < 3; k++) {
      const s = j * ds,
        t = (j + 1) * ds
      const a = vertex(s, k),
        b = vertex(s, k + 1),
        c = vertex(t, k + 1),
        d = vertex(t, k)
      for (const [u, v] of [
        [b, c],
        [c, d],
      ]) {
        const dx = u[0] - a[0],
          dz = u[2] - a[2],
          ex = v[0] - a[0],
          ez = v[2] - a[2],
          det = dx * ez - dz * ex
        const f = ((x - a[0]) * ez - (z - a[2]) * ex) / det,
          g = (dx * (z - a[2]) - dz * (x - a[0])) / det
        if (f >= -0.00001 && g >= -0.00001 && f + g <= 1.00001)
          return a[1] + f * (u[1] - a[1]) + g * (v[1] - a[1])
      }
    }
  return -Infinity
}
const shapes = [
  [0, 16, 52, 50],
  [6, 3, 371, 50],
  [9, 17, 109, 44],
] as const
for (const [id, ri, crest, speed] of shapes)
  test('stock ' + id + ' takes and lands a real crest on road ' + ri, (t) => {
    const world = worldForCity()
    try {
      const road = roads[ri],
        s = crest - 18,
        p = road.at(s),
        c = new Car(world, stock(id), p)
      const [sx, sz] = dimensions[c.spec.shape],
        spec = profiles[c.spec.shape],
        interp = new VehicleMotion()
      for (let i = 0; i < 160; i++) {
        c.before(idle, 0)
        world.step()
        c.after()
      }
      // Start at road velocity, including its gradient. No jump impulse or scripted Y.
      const a = road.at(s - 0.1),
        b = road.at(s + 0.1),
        grade = (ground(b.x, b.z) - ground(a.x, a.z)) / 0.2
      c.body.setLinvel({ x: speed * Math.sin(p.yaw), z: speed * Math.cos(p.yaw), y: speed * grade }, true)
      c.after()
      let longest = 0,
        free = 0,
        apex = 0,
        landed = false,
        worstSkin = 1,
        worstTyre = 1,
        observations = 0
      const sample = (pose: VehiclePose) => {
        for (let i = 0; i < 4; i++) {
          const [wx, wz] = wheelSites[i],
            w = offset(pose, wx * sx, wz * sz)
          const visual = tarmac(ri, w.x, w.z)
          if (!Number.isFinite(visual)) continue
          observations++
          worstTyre = Math.min(worstTyre, pose.y + pose.wheels[i] - visual)
          const localY = spec.clearance - c.build.height * 0.027
          // The visible body rotates in its own frame *before* chassis X/Z scale.
          const u = wx * Math.cos(pose.roll) - localY * Math.sin(pose.roll),
            v = wx * Math.sin(pose.roll) + localY * Math.cos(pose.roll)
          const corner = offset(pose, sx * u, sz * (v * Math.sin(pose.pitch) + wz * Math.cos(pose.pitch)))
          worstSkin = Math.min(
            worstSkin,
            pose.y + v * Math.cos(pose.pitch) - wz * Math.sin(pose.pitch) - tarmac(ri, corner.x, corner.z),
          )
        }
      }
      for (let k = 0; k < 190; k++) {
        interp.capture(c)
        const n = road.nearest(c),
          aim = road.at(n.s + Math.max(6, c.speed * 0.48))
        c.before(
          {
            ...idle,
            gas: 0.7,
            steer: clamp(2.4 * angle(Math.atan2(aim.x - c.x, aim.z - c.z) - c.yaw), -1, 1),
          },
          0,
        )
        world.step()
        c.after()
        if (c.loads.every((l) => l < 1)) {
          free++
          longest = Math.max(longest, free)
        } else {
          landed ||= free > 15
          free = 0
        }
        apex = Math.max(apex, c.y - ground(c.x, c.z) - roadLayer(ri))
        sample(c)
        sample(interp.sample(c, 0.5))
      }
      assert.ok(
        longest >= 35 && landed && apex > 0.36,
        'preserve the real ballistic arc and reacquisition: ' + [longest, landed, apex],
      )
      t.diagnostic(
        `Air ${(longest / 100).toFixed(2)} s, apex ${apex.toFixed(3)} m, min underside ${worstSkin.toFixed(3)} m, min tyre ${worstTyre.toFixed(3)} m vs asphalt; ${observations} observations incl. interpolation.`,
      )
      assert.ok(observations > 1000)
      assert.ok(worstSkin > -0.018, 'body crosses drawn road by ' + -worstSkin)
      // Roughness of the spring reference itself reaches 15 mm below smooth asphalt.
      assert.ok(worstTyre > -0.024, 'tyre tunnels into drawn road: ' + worstTyre)
    } finally {
      world.free()
    }
  })
test('lowered flat-tyre chassis absorbs a hard off-axis touchdown at a road overlap, not a second launch', (t) => {
  const world = worldForCity()
  try {
    const p = roads[21].at(1),
      b = stock(5)
    b.height = 2
    const c = new Car(world, b, p)
    c.flats = 1
    c.pitch = 0.12
    c.roll = -0.08
    const q = c.body.translation()
    c.body.setTranslation({ ...q, y: q.y + 5 }, true)
    c.body.setLinvel({ x: 0.2, y: -2, z: 0 }, true)
    c.after()
    const sx = dimensions[c.spec.shape][0],
      sz = dimensions[c.spec.shape][1],
      clearance = profiles[c.spec.shape].clearance - 0.054
    let contact = false,
      stable = 0,
      highestAfter = 0,
      lowest = 99
    for (let k = 0; k < 400; k++) {
      c.before({ ...idle, brake: 1 }, 0)
      world.step()
      c.after()
      for (const [wx, wz] of wheelSites) {
        const h = offset(c, wx * sx, wz * sz)
        lowest = Math.min(
          lowest,
          c.y +
            c.roll * wx * sx -
            c.pitch * wz * sz +
            clearance -
            (surface(h.x, h.z) + pavementLift(h.x, h.z)),
        )
      }
      if (c.loads.some((l) => l > 1)) contact = true
      if (contact) highestAfter = Math.max(highestAfter, c.y - ground(c.x, c.z) - roadLayer(21))
      if (k > 300 && c.loads.every((l) => l > 1)) stable++
    }
    t.diagnostic(
      `Minimum underside ${lowest.toFixed(3)} m, height after contact at most ${highestAfter.toFixed(3)} m, ${stable} settled ticks.`,
    )
    assert.ok(contact && stable > 60)
    assert.ok(lowest >= 0, 'mechanical jounce exceeded: ' + lowest)
    assert.ok(highestAfter < 0.65, 'landing must dissipate energy, not create another ramp: ' + highestAfter)
    assert.equal(pavementLift(p.x, p.z), roadLayer(21))
  } finally {
    world.free()
  }
})
test('a rotating wheel contact changes angular velocity, while a free-flight step never hits the stop', () => {
  const p = roads[16].at(52),
    c = stock(9),
    landing = new LandingContacts(),
    vy = -3.2,
    pv = 0.7,
    rv = -0.3
  const v = { x: 12, y: vy, z: 3 },
    h = ground(p.x, p.z),
    w = [0, 0, 0, 0]
  const body = { x: p.x, y: h + 4 + 0.59, z: p.z }
  const model = tune(c)
  landing.solve(body, p.yaw, v, 1.1, 0.15, -0.1, pv, rv, model, 2, 0, w)
  assert.ok(
    Math.abs(landing.y - (body.y - 0.59)) < 0.000001 &&
      landing.vy === vy &&
      landing.pv === pv &&
      landing.rv === rv,
  )
  landing.solve({ ...body, y: h + 0.59 }, p.yaw, v, 1.1, 0.15, -0.1, pv, rv, model, 2, 0, w)
  assert.ok(landing.y > h && landing.vy > vy && landing.vy < 4)
  assert.ok(Math.abs(landing.pv - pv) + Math.abs(landing.rv - rv) > 0.2)
  assert.deepEqual(v, { x: 12, y: vy, z: 3 })
})
