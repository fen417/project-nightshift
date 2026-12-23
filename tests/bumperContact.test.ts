import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { Car, idle, rotation, worldForCity, step } from '../shared/physics'
import { stock } from '../shared/catalog'
import { ground, offset, roads } from '../shared/roads'
import { Session } from '../shared/session'

before(async () => {
  await R.init()
})
test('authoritative grid resolves a fast light/heavy nose-to-nose instead of passing through or spinning', () => {
  const s = Session.grid(
    0,
    [
      { id: 'a', ready: true, model: 7 },
      { id: 'b', ready: true, model: 4 },
    ],
    true,
  )
  try {
    s.countdown = 0
    const p = roads[16].at(2500),
      v = 220 / 3.6,
      sa = Math.sin(p.yaw),
      ca = Math.cos(p.yaw)
    s.cars[0].reset(offset(p, 0, -(5.4 + 2 * v * 0.08)))
    s.cars[1].reset({ ...p, yaw: p.yaw + Math.PI })
    for (let f = 0; f < 110; f++) s.tick(idle, [idle, idle])
    const vn = (c: Car) => c.body.linvel().x * sa + c.body.linvel().z * ca
    s.cars.forEach((c) => {
      c.body.setLinvel({ x: Math.sin(c.yaw) * v, y: 0, z: Math.cos(c.yaw) * v }, true)
      c.after()
      c.tires.forEach((t) => (t.speed = v))
    })
    const [a, b] = s.cars
    const mom = a.spec.kg * vn(a) + b.spec.kg * vn(b)
    let maxHit = 0,
      spin = 0
    for (let f = 0; f < 45; f++) {
      s.tick(idle, [idle, idle])
      assert.ok((b.x - a.x) * sa + (b.z - a.z) * ca > 2.9, 'front bumpers passed through one another')
      maxHit = Math.max(maxHit, a.collision, b.collision)
      spin = Math.max(spin, Math.abs(a.body.angvel().y), Math.abs(b.body.angvel().y))
    }
    assert.ok(
      maxHit > 40 && a.build.wear[0] > 0 && b.build.wear[0] > 0,
      'authoritative impact must still reach damage',
    )
    assert.ok(Math.abs(vn(b) - vn(a)) < 10, 'rubber-ball rebound')
    assert.ok(spin < 3, 'central impact spun one of the cars')
    assert.ok(
      Math.abs(a.spec.kg * vn(a) + b.spec.kg * vn(b) - mom) < 0.04 * (a.spec.kg + b.spec.kg) * v,
      'lost unequal-mass momentum',
    )
  } finally {
    s.dispose()
  }
})
test('central bumpers shed closing speed rather than bouncing; a shallow side hit still slides', () => {
  const city = worldForCity()
  try {
    let cityWall!: R.Collider
    city.forEachCollider((q) => {
      if (!q.parent()) cityWall = q
    })
    for (const angle of [15, 90])
      for (const v of [110 / 3.6, 330 / 3.6]) {
        const w = new R.World({ x: 0, y: 0, z: 0 })
        try {
          w.timestep = step
          w.createCollider(
            R.ColliderDesc.cuboid(0.02, 20, 200)
              .setFriction(cityWall.friction())
              .setRestitution(cityWall.restitution()),
          )
          const a = (angle * Math.PI) / 180,
            c = new Car(w, stock(0), { x: -3.2 - v * Math.sin(a) * 0.12, z: 0, yaw: a })
          c.body.setTranslation({ x: c.x, y: 0.59, z: 0 }, true)
          c.body.setLinvel({ x: v * Math.sin(a), y: 0, z: v * Math.cos(a) }, true)
          for (let k = 0; k < 130; k++) w.step()
          const out = c.body.linvel()
          if (angle === 90)
            assert.ok(Math.abs(out.x) / v < 0.085, 'too much normal rebound off the flat wall')
          else
            assert.ok(
              out.z / (v * Math.cos(a)) > 0.9 && Math.abs(out.x) / v < 0.13,
              'wall glued to the rocker or threw it across the lane',
            )
        } finally {
          w.free()
        }
      }
  } finally {
    city.free()
  }
})
test('fast parallel near-miss gives no impulse; a nearby kinematic target covers exactly one tick', () => {
  const w = worldForCity()
  try {
    const p = roads[16].at(2500),
      cs = [
        new Car(w, stock(0), offset(p, -1.3, -9)),
        new Car(w, stock(0), { ...offset(p, 1.3, 0), yaw: p.yaw + Math.PI }),
      ]
    for (let i = 0; i < 75; i++) {
      cs.forEach((c) => c.before(idle, 0))
      w.step()
      cs.forEach((c) => c.after())
    }
    const target = w.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x + 20, 3, p.z),
    )
    const v = 85
    cs.forEach((c) => {
      c.body.setLinvel({ x: Math.sin(c.yaw) * v, y: 0, z: Math.cos(c.yaw) * v }, true)
      c.after()
      c.tires.forEach((t) => (t.speed = v))
    })
    for (let i = 0; i < 26; i++) {
      const then = target.translation(),
        next = { ...then, z: then.z + 0.16 },
        q = rotation(0.04 * (i + 1))
      target.setNextKinematicTranslation(next)
      target.setNextKinematicRotation(q)
      cs.forEach((c) => c.before(idle, 0))
      w.step()
      cs.forEach((c) => c.after())
      assert.equal(w.timestep, Math.fround(step))
      assert.ok(Math.abs(target.translation().z - next.z) < 0.0001 && Math.abs(target.linvel().z - 16) < 0.02)
      assert.ok(Math.abs(target.rotation().y - q.y) < 0.0001 && Math.abs(target.angvel().y - 4) < 0.01)
      assert.ok(
        cs.every((c) => c.collision === 0),
        'phantom contact across a visible side gap',
      )
    }
    assert.ok(cs[0].groundSpeed > v * 0.96 && cs[1].groundSpeed > v * 0.96)
  } finally {
    w.free()
  }
})

test('finite-mass players exchange momentum, including a six-car queue, without an elastic chain', () => {
  for (const ids of [
    [0, 0],
    [7, 4],
    [4, 7],
    [5, 9, 0, 3, 5, 9],
  ]) {
    const w = new R.World({ x: 0, y: 0, z: 0 })
    try {
      w.timestep = step
      const speed = 110 / 3.6,
        b = ids.map((id, i) => new Car(w, stock(id), { x: 0, z: i * 4.7, yaw: 0 }))
      for (const c of b) c.body.setTranslation({ x: 0, y: 0.59, z: c.z }, true)
      b[0].body.setLinvel({ x: 0, y: 0, z: speed }, true)
      const inbound = b[0].body.mass() * speed
      for (let i = 0; i < 115; i++) w.step()
      const out = b.map((c) => c.body.linvel()),
        momentum = b.reduce((s, c, i) => s + c.body.mass() * out[i].z, 0)
      assert.ok(Math.abs(momentum / inbound - 1) < 0.002)
      if (ids.length === 2) {
        const expected = inbound / (b[0].body.mass() + b[1].body.mass())
        assert.ok(
          Math.abs(out[0].z - expected) < 0.07 * speed && Math.abs(out[1].z - expected) < 0.07 * speed,
        )
        assert.ok(out[1].z >= out[0].z && (out[1].z - out[0].z) / speed < 0.08)
      } else {
        assert.ok(out.at(-1)!.z > 1, 'front driver must feel a real collision')
        assert.ok(
          Math.max(...out.map((v) => Math.abs(v.z))) < 0.32 * speed,
          'queue fired its lead car like a cue ball',
        )
      }
    } finally {
      w.free()
    }
  }
})

test('a 330 km/h car hits an oncoming civilian, but not a passing lane or network ghost', () => {
  const r = roads[16],
    p = r.at(2500),
    v = 330 / 3.6,
    oncoming = 14
  for (const mode of ['bumper', 'other lane', 'replica']) {
    const w = worldForCity()
    try {
      const a = new Car(
        w,
        stock(7),
        offset(p, mode === 'other lane' ? 2.6 : 0, -(5.4 + (v + oncoming) * 0.0585)),
      )
      const b = new Car(w, stock(4), { ...p, yaw: p.yaw + Math.PI })
      b.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
      if (mode === 'replica') b.body.collider(0).setCollisionGroups(0)
      for (let i = 0; i < 55; i++) {
        a.before(idle, 0)
        w.step()
        a.after()
      }
      a.body.setLinvel({ x: Math.sin(a.yaw) * v, y: 0, z: Math.cos(a.yaw) * v }, true)
      a.after()
      a.tires.forEach((t) => (t.speed = v))
      let hit = 0,
        passes = false
      for (let i = 0; i < 32; i++) {
        const pt = offset(p, 0, -oncoming * step * (i + 1))
        b.body.setNextKinematicTranslation({ x: pt.x, y: ground(pt.x, pt.z) + 0.59, z: pt.z })
        a.before(idle, 0)
        w.step()
        a.after()
        hit = Math.max(hit, a.collision)
        if ((pt.x - a.x) * Math.sin(p.yaw) + (pt.z - a.z) * Math.cos(p.yaw) < 0) passes = true
      }
      if (mode === 'bumper') assert.ok(hit > 50 && !passes, 'missed real oncoming car')
      else assert.ok(hit === 0 && passes, 'phantom slam into a replica or clear lane')
    } finally {
      w.free()
    }
  }
})
