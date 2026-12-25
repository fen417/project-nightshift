import test from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { warmAuthorityPhysics } from '../shared/authorityWarmup'
import { idle } from '../shared/physics'
import { autopilot } from '../shared/race'
await R.init()

function room() {
  const h = new RaceHost(0, () => {}, 192)
  h.join('a', 7)
  h.join('b', 8)
  h.setBots('a', 2)
  h.toggle('a')
  h.toggle('b')
  return h
}
const sample = (h: RaceHost) => {
  const s = h.game!
  return [
    s.time,
    s.countdown,
    s.world.bodies.len(),
    s.world.colliders.len(),
    ...s.cars.map((c) => [
      c.x,
      c.y,
      c.z,
      c.yaw,
      c.pitch,
      c.roll,
      c.speed,
      c.rpm,
      c.gear,
      c.nitroCharge,
      c.resetSerial,
    ]),
    ...s.runs.map((r) => [r.position, r.time, r.progress, r.gate, r.score, r.done, r.failed]),
  ]
}
test('sacrificial prewarm runs before release, once only, never touches actual grid or race trajectories', () => {
  const a = room(),
    b = room()
  try {
    const prior = sample(a)
    assert.deepEqual(sample(b), prior)
    assert.ok(a.loaded('a'))
    assert.ok(a.loading)
    assert.deepEqual(sample(a), prior)
    assert.equal(warmAuthorityPhysics(), false)
    assert.ok(a.loaded('b'))
    assert.equal(a.loading, false)
    assert.ok(b.loaded('a') && b.loaded('b'))
    assert.deepEqual(sample(a), sample(b))
    for (let frame = 0; frame < 475; frame++) {
      for (const h of [a, b]) {
        const s = h.game!
        for (const [i, id] of ['a', 'b'].entries())
          h.drive(id, {
            ...(s.countdown ? idle : autopilot(s.cars[i], s.runs[i], i, 1)),
            seq: frame,
            sent: frame,
          })
        h.advance(0.04)
      }
      assert.deepEqual(sample(a), sample(b))
    }
  } finally {
    a.dispose()
    b.dispose()
  }
})
