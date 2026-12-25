import test from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { step, worldForCity } from '../shared/physics'
import { driftRecovery } from '../shared/vehicle/steeringRack'
import { Tire } from '../shared/vehicle/tire'
import { pavementLift } from '../shared/vehicle/roadSkin'
import { gripCurve, start, straight, turn } from '../scripts/qa-handling034'

await R.init()

function onRunway(run: (world: R.World) => void) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  try {
    run(world)
  } finally {
    world.free()
  }
}

test('H01: assisted sweepers retain vertical support and cap 100ms course acceleration on the flat apron', () => {
  onRunway((world) => {
    for (const [id, mode, kph, setup] of [
      [3, 'Arcade', 120, 'stock'],
      [1, 'Balanced', 160, 'stock'],
      [6, 'Arcade', 250, 'max'],
      [9, 'Balanced', 160, 'low'],
    ] as const) {
      const result = turn(world, id, setup, mode, 0, kph, 'hold')
      assert.ok(result.longest <= 20 && result.maxRoll < 0.16, JSON.stringify(result))
      assert.ok(result.maxG <= (mode === 'Arcade' ? 2.6 : 2.3), JSON.stringify(result))
    }
  })
})

test('H02: both axles remain loaded at rest on Cape road 18 and RWD/AWD can drive away', () => {
  const world = worldForCity()
  try {
    for (const id of [0, 6])
      for (const dir of [-1, 1]) {
        const r = start(world, id, 'stock', 610, dir)
        assert.ok(r.stationary > 0.2 && r.kph > 20 && r.limiter < 50, JSON.stringify(r))
        assert.ok(r.brakeMs > 0 && r.brakeMs < 6000, JSON.stringify(r))
      }
  } finally {
    world.free()
  }
})

test('H03: a 150ms key pulse changes the actual velocity course, and a sign reversal changes lateral acceleration', () => {
  onRunway((world) => {
    for (const mode of ['Arcade', 'Balanced'] as const) {
      const dry = turn(world, 0, 'stock', mode, 0, 200, 'tap')
      const wet = turn(world, 0, 'stock', mode, 1, 200, 'tap')
      assert.ok(dry.dx >= 1.5 && dry.dx <= 2.2 && dry.course >= 2 && dry.course <= 3, JSON.stringify(dry))
      assert.ok(wet.dx < dry.dx && wet.course < dry.course)
      const response = turn(world, 0, 'stock', mode, 0, 200, 'reverse')
      assert.ok(response.reversal > 0 && response.reversal <= (mode === 'Arcade' ? 220 : 300))
    }
  })
})

test('H05/H09: asphalt, loose ground, rain and touring tyres retain distinct straight-line braking', () => {
  onRunway((world) => {
    const dry = straight(world, 0, 'stock', 0, 1550)
    const rain = straight(world, 0, 'stock', 1, 1550)
    const touring = straight(world, 0, 'stock', 1, 1550, 2)
    const loose = straight(world, 0, 'stock', 0, 1600)
    assert.ok(Math.abs(dry.accel - 4.91) < 0.1 && Math.abs(dry.stop - 32.77) < 1)
    assert.ok(dry.locked === 0 && rain.locked === 0)
    assert.ok(rain.stop > touring.stop && touring.stop > dry.stop)
    assert.ok(loose.stop / dry.stop > 1.15 && loose.stop / dry.stop < 1.3)
    // Flush pavement has zero mesh lift, the same height as loose ground.
    const grip = new Float64Array(2)
    pavementLift(0, 0, grip, 0)
    pavementLift(1600, 0, grip, 1)
    assert.ok(grip[0] > grip[1] + 0.1)
  })
})

test('H06: force falls gradually beyond peak slip and unpowered free hubs slow down in the air', () => {
  const [, , peak, mid, slide] = gripCurve()
  assert.ok(peak.force > mid.force && mid.force > slide.force && slide.force > peak.force * 0.8)
  const t = new Tire()
  t.speed = 65
  t.solve(step, 0, 1.1, 10, 0, 0, 0, false, 11, 0.55, 1.4)
  assert.ok(t.speed < 65 && t.speed > 60 && t.fx === 0 && t.fy === 0)
})

test('H07: recovery is conditional on countersteer with handbrake released and assists enabled', () => {
  assert.equal(driftRecovery(45, -14, -0.65, 0, false), 0)
  assert.equal(driftRecovery(45, -14, -0.65, 1, true), 0)
  assert.equal(driftRecovery(45, -14, 0.65, 1, false), 0)
  assert.ok(driftRecovery(45, -14, -0.65, 0.55, false) > 0)
  onRunway((world) => {
    for (const mode of ['Arcade', 'Balanced'] as const) {
      const result = turn(world, 0, 'stock', mode, 0, 160, 'drift')
      assert.ok(
        result.peakSide > 5 && result.recovered > 0 && result.recovered <= 2500,
        JSON.stringify(result),
      )
    }
  })
})

test('deep combined slip retains one shared grip budget; a released rear tyre regains cornering force', () => {
  const normal = 3400,
    mu = 1.15,
    speed = 28
  for (const sign of [-1, 1])
    for (const slip of [0, 0.05, 0.2, 0.4, 0.7, 1]) {
      const t = new Tire()
      t.speed = speed * (1 - slip)
      t.solve(step, normal, mu, speed, 5 * sign, 0, 0, false, 12, 0, 1.5)
      assert.ok(Math.hypot(t.fx, t.fy) <= normal * mu + 0.01)
      assert.ok(t.fy * sign < 0)
      const slide = Math.abs(t.fy)
      for (let i = 0; i < 70; i++) t.solve(step, normal, mu, speed, 5 * sign, 0, 0, false, 12, 0, 1.5)
      if (slip > 0.4) assert.ok(Math.abs(t.fy) > slide * 2)
    }
})

test('asking for tyre material never changes the physical road height at a seam', async () => {
  const { roads } = await import('../shared/roads')
  const grip = new Float64Array(1)
  for (const road of roads)
    for (let s = 0; s < road.length; s += 17)
      for (const side of [-1, 1]) {
        const p = road.at(s, side * (road.halfWidth + 0.14))
        assert.equal(pavementLift(p.x, p.z, grip), pavementLift(p.x, p.z))
        assert.ok(grip[0] >= 0.78 && grip[0] <= 1)
      }
})

test('all attainable 160–250 km/h assisted stock trims stay within one useful lane correction', async () => {
  const { models } = await import('../shared/catalog')
  onRunway((world) => {
    for (const [id, m] of models.entries())
      for (const kph of [160, 200, 250])
        for (const mode of ['Balanced', 'Arcade'] as const)
          if (kph <= m.max) {
            const r = turn(world, id, 'stock', mode, 0, kph, 'tap')
            assert.ok(r.dx >= 1.5 && r.dx <= 2.2, JSON.stringify(r))
            assert.ok(r.course >= 1.75 && r.course <= 3.1, JSON.stringify(r))
          }
  })
})

test('Pico stays supported through a real 120 km/h runway corner before meeting the boundary', async () => {
  const { Car, idle } = await import('../shared/physics')
  const { stock } = await import('../shared/catalog')
  const { roads, clamp } = await import('../shared/roads')
  const world = worldForCity()
  try {
    const c = new Car(world, stock(1), roads[16].at(1690), 'Balanced')
    const tick = (steer: number, gas: number) => {
      c.before({ ...idle, steer, gas }, 0)
      world.step()
      c.after()
    }
    for (let i = 0; i < 100; i++) tick(0, 0)
    for (let i = 0; i < 3000 && c.groundSpeed < 120 / 3.6; i++) tick(0, 1)
    assert.ok(Math.abs(c.groundSpeed * 3.6 - 120) < 1)
    let samples = 0
    for (let i = 0; i < 250; i++) {
      tick(0.95, clamp((120 / 3.6 - c.groundSpeed) * 0.55 + 0.05))
      if (c.collision > 0) break
      assert.ok(c.loads.reduce((a, b) => a + b, 0) > c.spec.kg * 9.81 * 0.05)
      samples++
    }
    assert.ok(samples >= 80, 'check the corner before the wall, not a first-frame collision')
  } finally {
    world.free()
  }
})
