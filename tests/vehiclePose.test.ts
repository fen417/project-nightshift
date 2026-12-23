import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { stock } from '../shared/catalog'
import { Car, worldForCity } from '../shared/physics'
import { ring } from '../shared/roads'
import { VehicleMotion, vehicleCoverage } from '../src/rendering/vehiclePose'

test('local render samples an interpolated pose without changing the physics state or turning the long way across pi', async () => {
  await R.init()
  const world = worldForCity()
  try {
    const c = new Car(world, stock(), ring.at(0))
    const motion = new VehicleMotion()
    c.x = 0
    c.z = 0
    c.yaw = Math.PI - 0.05
    c.tires[0].rotation = 2
    motion.capture(c)
    c.x = 0.5
    c.z = 0.2
    c.yaw = -Math.PI + 0.05
    c.tires[0].rotation = 6
    const half = motion.sample(c, 0.5)
    assert.equal(half.x, 0.25)
    assert.equal(half.z, 0.1)
    assert.ok(Math.abs(Math.abs(half.yaw) - Math.PI) < 1e-9)
    assert.equal(half.tires[0].rotation, 4)
    assert.equal(c.x, 0.5)
    assert.equal(c.tires[0].rotation, 6)
    c.reset(ring.at(200))
    assert.equal(motion.sample(c, 0.5), c, 'reset is a cut, not interpolation through the city')
    assert.equal(motion.sample(c), c, 'network and replay poses are not interpolated a second time')
  } finally {
    world.free()
  }
})

test('distant race silhouettes fade monotonically with range and fog without expanding scenery-traffic distance', () => {
  for (let tier = 0; tier < 4; tier++) {
    assert.equal(vehicleCoverage(150, tier, true, 0), 1)
    assert.ok(vehicleCoverage(180, tier, true, 0) > 0)
    assert.equal(vehicleCoverage(153, tier, false, 0), 0)
    assert.equal(vehicleCoverage(400, tier, true, 0), 0)
    const end = [212, 252, 308, 365][tier]
    assert.ok(vehicleCoverage(end - 20, tier, true, 0) > 0)
    assert.ok(vehicleCoverage(end - 20, tier, true, 1) < vehicleCoverage(end - 20, tier, true, 0))
    let last = 1
    for (let d = 0; d <= 400; d += 4) {
      const next = vehicleCoverage(d, tier, true, 0)
      assert.ok(next >= 0 && next <= last)
      last = next
    }
  }
})
