import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { readFile } from 'node:fs/promises'
import R from '#rapier'
import { Car, idle, rotation, type Input, worldForCity } from '../shared/physics'
import { dimensions, models, stock } from '../shared/catalog'
import { angle, ground, offset, roads } from '../shared/roads'
import { bumperRadius, hullSize } from '../shared/vehicle/coachworkEnvelope'
import { bodyTuningParts } from '../src/rendering/bodyTuning'
import { fitBumperTips } from '../src/rendering/bumperFit'
import { decodeShell } from '../src/rendering/glb'

before(async () => {
  await R.init()
})
function tick(cars: Car[], input: Input = idle) {
  for (const c of cars) c.before(input, 0)
  cars[0].world.step()
  for (const c of cars) c.after()
}
function launch(c: Car, kmh: number) {
  const forward = offset(c, 0, 0.5),
    rear = offset(c, 0, -0.5),
    v = kmh / 3.6
  c.body.setLinvel(
    {
      x: Math.sin(c.yaw) * v,
      y: v * (ground(forward.x, forward.z) - ground(rear.x, rear.z)),
      z: Math.cos(c.yaw) * v,
    },
    true,
  )
  c.speed = v
  c.freeRoll(0)
}
test('C01: aligned steep bumpers remain supported in both directions, against a matched solo control', () => {
  const w = worldForCity()
  try {
    for (const [road, s] of [
      [18, 610],
      [16, 43],
    ])
      for (const kmh of [100, 300])
        for (const direction of [1, -1]) {
          const p = roads[road].at(s, -3.2)
          if (direction < 0) p.yaw += Math.PI
          let soloLift = 0
          for (const pair of [false, true]) {
            const a = new Car(w, stock(6), offset(p, 0, -7)),
              cars = [a]
            if (pair) cars.push(new Car(w, stock(6), { ...offset(p, 0, 7), yaw: p.yaw + Math.PI }))
            for (let i = 0; i < 70; i++) tick(cars)
            cars.forEach((c) => launch(c, kmh))
            let lift = 0
            for (let i = 0; i < 65; i++) {
              tick(cars)
              lift = Math.max(lift, a.y - ground(a.x, a.z))
              if (pair)
                assert.ok(
                  (cars[1].x - a.x) * Math.sin(p.yaw) + (cars[1].z - a.z) * Math.cos(p.yaw) > 0,
                  'crossed longitudinal centres',
                )
            }
            if (pair) {
              assert.ok(
                lift < soloLift + (kmh === 100 ? 0.15 : 0.3),
                'launched beyond matched road-only control',
              )
              assert.ok(a.hitSerial >= 1 && a.build.wear[0] > 0, 'impact must reach the front bumper')
            } else soloLift = lift
            cars.forEach((c) => w.removeRigidBody(c.body))
          }
        }
  } finally {
    w.free()
  }
})
test('C03/C04: centred phase sweep stays below penetration budget and records one frontal impulse', () => {
  const w = worldForCity(),
    p = roads[16].at(2500)
  try {
    for (const kmh of [100, 200, 300])
      for (const phase of [0, 0.2, 0.5, 0.8]) {
        const a = new Car(w, stock(), offset(p, 0, -10 - phase)),
          b = new Car(w, stock(), { ...p, yaw: p.yaw + Math.PI }),
          cars = [a, b]
        for (let i = 0; i < 5; i++) tick(cars)
        cars.forEach((c) => launch(c, kmh))
        let depth = 0,
          spin = 0
        for (let i = 0; i < 45; i++) {
          tick(cars)
          const hit = a.body.collider(0).contactCollider(b.body.collider(0), 0)
          depth = Math.max(depth, -(hit?.distance ?? 0))
          spin = Math.max(spin, ...cars.map((c) => Math.abs(c.body.angvel().y)))
        }
        assert.ok(depth < (kmh === 300 ? 0.2 : 0.1), `penetration ${depth}m`)
        assert.ok(spin < 1.4, `centred solver yaw ${spin}`)
        for (const c of cars) {
          assert.equal(c.hitSerial, 1)
          assert.equal(c.lastHit?.zone, 0)
          assert.ok(c.lastHit!.impulse > 1000)
          assert.equal(
            c.build.wear.slice(1).reduce((a, b) => a + b, 0),
            0,
          )
          w.removeRigidBody(c.body)
        }
      }
  } finally {
    w.free()
  }
})
test('W03: gas plus deliberate steering can pivot a pinned driver clear, without moving an uncommanded car', () => {
  const w = worldForCity(),
    r = roads[16],
    g = r.at(2500, 12.6),
    normal = { x: Math.cos(g.yaw), z: -Math.sin(g.yaw) }
  try {
    for (const mode of ['Arcade', 'Balanced'] as const) {
      const c = new Car(
        w,
        stock(),
        { x: g.x - 6 * normal.x, z: g.z - 6 * normal.z, yaw: g.yaw + Math.PI / 2 },
        mode,
      )
      for (let i = 0; i < 60; i++) tick([c])
      launch(c, 90)
      for (let i = 0; i < 180; i++) tick([c], { ...idle, gas: 1 })
      const at = { x: c.x, z: c.z, yaw: c.yaw },
        serial = c.hitSerial
      for (let i = 0; i < 30; i++) tick([c], { ...idle, gas: 1 })
      assert.ok(Math.hypot(c.x - at.x, c.z - at.z) < 0.5)
      assert.equal(c.hitSerial, serial, 'charged again while pinned')
      for (let i = 0; i < 300; i++) tick([c], { ...idle, gas: 1, steer: 1 })
      assert.ok(Math.abs((c.x - at.x) * Math.sin(g.yaw) + (c.z - at.z) * Math.cos(g.yaw)) > 3)
      assert.ok(Math.abs(angle(c.yaw - at.yaw)) > 0.7)
      w.removeRigidBody(c.body)
    }
  } finally {
    w.free()
  }
})
test('W02: GLB and procedural trim fit common stock footprint; no racing bonus from bumper choices', async (t) => {
  let maxTrim = 0,
    maxStock = 0
  for (const [id, { shape }] of models.entries()) {
    const b = stock(id),
      { front, rear, width } = hullSize(shape),
      [sx, sz] = dimensions[shape]
    const bytes = await readFile(new URL('../assets/models/' + shape + '.glb', import.meta.url))
    const asset = await decodeShell(Uint8Array.from(bytes).buffer, shape)
    const check = (xyz: Float32Array) => {
      for (let i = 0; i < xyz.length; i += 3) {
        const x = Math.abs(xyz[i]) * sx,
          z = xyz[i + 2] * sz
        maxTrim = Math.max(
          maxTrim,
          z - front - bumperRadius,
          -z - rear - bumperRadius,
          xyz[i + 1] < 0.56 ? x - width - bumperRadius : 0,
        )
        assert.ok(
          z <= front + bumperRadius + 0.0801 && -z <= rear + bumperRadius + 0.0801,
          shape + ' longitudinal trim',
        )
        if (xyz[i + 1] < 0.56) assert.ok(x <= width + bumperRadius + 0.1001, shape + ' side trim')
      }
    }
    let maxX = 0,
      maxFront = 0,
      maxRear = 0
    for (const part of asset.filter((p) => p.name === 'paint' || p.name === 'hood'))
      for (let i = 0; i < part.positions.length; i += 3) {
        const a = part.positions
        if (a[i + 1] < 0.56) maxX = Math.max(maxX, Math.abs(a[i]) * sx)
        maxFront = Math.max(maxFront, a[i + 2] * sz)
        maxRear = Math.max(maxRear, -a[i + 2] * sz)
      }
    const stockMismatch = Math.max(
      Math.abs(maxX - width - bumperRadius),
      Math.abs(maxFront - front - bumperRadius),
      Math.abs(maxRear - rear - bumperRadius),
    )
    assert.ok(stockMismatch < 0.1, `${shape} stock plan extent discrepancy ${stockMismatch}`)
    maxStock = Math.max(maxStock, stockMismatch)
    for (const part of asset.filter((p) => /^(front|rear)\d+__/.test(p.name))) {
      const xyz = part.positions.slice(),
        normals = part.normals.slice()
      fitBumperTips(shape, xyz, normals)
      check(xyz)
    }
    for (const id of [3, 4, 5, 6, 7, 8])
      for (const part of bodyTuningParts({ ...b, body: 6, skirts: 8, rear: id, front: id }, asset))
        check(part.positions)
  }
  t.diagnostic(
    `Ten shells: stock cardinal body footprint mismatch ≤ ${maxStock.toFixed(3)} m; maximum add-on outside hard envelope ${maxTrim.toFixed(3)} m.`,
  )
})

test('C01: moving approach to a 28% incline cannot inject heave into a 300 km/h collision', () => {
  const r = roads[18],
    lane = -3.2,
    speed = 300 / 3.6
  const attempt = (pair: boolean) => {
    const w = worldForCity(),
      cars: Car[] = [],
      dirs = pair ? [-1, 1] : [-1]
    try {
      for (const dir of dirs) {
        const station = 610 - dir * 7
        const spawn = r.at(station, lane)
        const c = new Car(w, stock(6), { ...spawn, yaw: spawn.yaw + (dir < 0 ? Math.PI : 0) })
        const seed = (s: number, ride = 0) => {
          const p = r.at(s, lane)
          c.x = p.x
          c.z = p.z
          c.yaw = angle(p.yaw + (dir < 0 ? Math.PI : 0))
          c.y = ground(c.x, c.z) + ride
          c.body.setTranslation({ x: c.x, y: c.y + 0.59, z: c.z }, true)
          c.body.setRotation(rotation(c.yaw), true)
          c.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
          const vx = Math.sin(c.yaw) * speed,
            vz = Math.cos(c.yaw) * speed
          const dx = ground(c.x + 0.5, c.z) - ground(c.x - 0.5, c.z),
            dz = ground(c.x, c.z + 0.5) - ground(c.x, c.z - 0.5)
          c.speed = speed
          c.lateral = 0
          c.tires.forEach((t) => (t.speed = speed))
          c.body.setLinvel({ x: vx, y: vx * dx + vz * dz, z: vz }, true)
          c.acceptSupport()
        }
        seed(station - dir * speed * 0.7)
        for (let i = 0; i < 70; i++) {
          const look = r.at(r.nearest(c).s + dir * 12, lane)
          const steer = Math.max(
            -0.5,
            Math.min(0.5, angle(Math.atan2(look.x - c.x, look.z - c.z) - c.yaw) * 1.8),
          )
          tick([c], { ...idle, steer })
        }
        seed(station, Math.max(-0.08, Math.min(0.15, c.y - ground(c.x, c.z))))
        c.body.setEnabled(false)
        cars.push(c)
      }
      cars.forEach((c) => c.body.setEnabled(true))
      let lift = 0
      for (let i = 0; i < 95; i++) {
        cars.forEach((c, j) => {
          const look = r.at(r.nearest(c).s + dirs[j] * 12, lane)
          c.before(
            {
              ...idle,
              steer: Math.max(
                -0.5,
                Math.min(0.5, angle(Math.atan2(look.x - c.x, look.z - c.z) - c.yaw) * 1.8),
              ),
            },
            0,
          )
        })
        w.step()
        cars.forEach((c) => c.after())
        lift = Math.max(lift, cars[0].y - ground(cars[0].x, cars[0].z))
      }
      if (pair)
        assert.ok(
          cars[0].lastHit?.impulse && cars[0].build.wear[0] > 0,
          JSON.stringify({ wear: cars[0].build.wear, hit: cars[0].lastHit, lift }),
        )
      return lift
    } finally {
      w.free()
    }
  }
  const solo = attempt(false),
    collision = attempt(true)
  assert.ok(collision - solo < 0.3, `slope launched car ${(collision - solo).toFixed(3)}m above free run`)
})

test('C04: landing on another car is a single vertical hit; landing on the road is not bumper damage', () => {
  for (const paired of [false, true]) {
    const w = worldForCity(),
      r = roads[16].at(2300, -3),
      lower = new Car(w, stock(4), r)
    try {
      const top = new Car(w, stock(), offset(r, 0, 0.2)),
        cars = paired ? [lower, top] : [top]
      if (!paired) w.removeRigidBody(lower.body)
      const pos = top.body.translation()
      top.body.setTranslation({ ...pos, y: pos.y + 2.8 }, true)
      top.y += 2.8
      top.body.setLinvel({ x: 0, y: -8, z: 0 }, true)
      const observed = new Set<number>()
      for (let i = 0; i < 85; i++) {
        tick(cars)
        if (top.lastHit?.kind === 'vertical') observed.add(top.hitSerial)
      }
      assert.equal(observed.size, paired ? 1 : 0, JSON.stringify(top.lastHit))
      assert.equal(
        top.build.wear.some((n) => n > 0),
        paired,
      )
      if (paired)
        assert.ok(
          lower.build.wear.some((n) => n > 0),
          'lower car also receives the actual contact',
        )
    } finally {
      w.free()
    }
  }
})
