import test from 'node:test'
import assert from 'node:assert/strict'
import { roads, offset } from '../shared/roads'
import { bridges, shelter, localWet, tunnelDepth } from '../shared/shelter'
import { facilities, facilityModel } from '../shared/curbs'
import { waterDepth } from '../shared/weather'
import { WiperMotor, parked, travel } from '../src/rendering/wiperMotor'
import { hdrAvailable, renderScale, pixelBudgets, sceneSamples } from '../src/rendering/renderBudget'

test('rain cover and road moisture follow the actual roofs and open portals', () => {
  const ring = roads[0]
  for (const x of [-9, -5, 0, 5, 9])
    for (let s = 700; s <= 828; s += 0.5) {
      const p = ring.at(s, x)
      assert.ok(shelter(p.x, p.z) > 0.81, 'gap at ' + s + ' m, lane ' + x)
    }
  const sample = (s: number) => {
    const p = ring.at(s)
    return localWet(p.x, p.z, 1)
  }
  assert.equal(sample(695), 1)
  assert.equal(sample(838), 1)
  assert.ok(sample(704) < sample(695) && sample(720) < sample(704) && sample(758) < sample(720))
  const p = ring.at(762)
  assert.ok(Math.abs(tunnelDepth(p.x, p.z) - 1) < 1 / 255)
  assert.ok(sample(762) < 0.16 && sample(762) > 0.1)
  assert.equal(localWet(p.x, p.z, 0), 0)
  for (const at of bridges) {
    const q = ring.at(at)
    assert.equal(shelter(q.x, q.z), 1)
    assert.equal(tunnelDepth(q.x, q.z), 0)
    assert.ok(sample(at) > 0.6 && sample(at) < 0.8)
  }
  for (const f of facilities.filter((f) => !f.shop)) {
    const q = offset(facilityModel(f.ri, f.s, f.side), 0, -6)
    assert.equal(shelter(q.x, q.z), 1)
  }
  const a = roads[2].at(135),
    b = roads[2].at(135, 5)
  assert.equal(shelter(a.x, a.z), 1)
  assert.equal(shelter(b.x, b.z), 0)
  assert.equal(shelter(-9999, 0), 0)
  assert.equal(shelter(0, 9999), 0)
  let all = 0,
    covered = 0
  for (let s = 725; s < 795; s++)
    for (let lane = -8; lane <= 8; lane++) {
      const { x, z } = ring.at(s, lane)
      all += waterDepth(x, z, 1)
      covered += waterDepth(x, z, localWet(x, z, 1))
    }
  assert.ok(all > 40 && covered < all * 0.12)
})

test('wiper crank accelerates in a storm, returns to park under cover and never wipes in clear weather', () => {
  const simulate = (rate: number, speed = 0) => {
    const motor = new WiperMotor()
    for (let i = 0; i < 1200; i++) {
      const last = motor.angle
      motor.step(0.01, rate, speed)
      assert.ok(motor.angle >= parked && motor.angle <= parked + travel)
      assert.ok(Math.abs(motor.angle - last) < 0.075)
    }
    return motor
  }
  const dry = simulate(0),
    normal = simulate(0.52),
    fast = simulate(0.52, 55),
    storm = simulate(1)
  assert.equal(dry.strokes, 0)
  assert.ok(storm.strokes > fast.strokes && fast.strokes > normal.strokes && normal.strokes > 3)
  for (let i = 0; i < 700; i++) storm.step(0.01, 0, 30)
  assert.ok(!storm.moving && storm.film < 0.01 && storm.speed < 0.0001)
  assert.equal(storm.angle, parked)
})

test('post processing needs complete half float support and limits target size on large monitors', () => {
  const caps = { textureHalfFloat: true, textureHalfFloatRender: true, textureHalfFloatLinearFiltering: true }
  assert.ok(hdrAvailable(2, caps) && hdrAvailable(3, caps))
  assert.ok(!hdrAvailable(1, caps) && !hdrAvailable(0, caps))
  for (const key of Object.keys(caps)) assert.equal(hdrAvailable(3, { ...caps, [key]: false }), false)
  for (let q = 0; q < 4; q++)
    for (const [w, h] of [
      [1440, 810],
      [390, 844],
      [3840, 2160],
      [7680, 4320],
      [8020, 1024],
    ]) {
      const k = renderScale(q, w, h, 4096)
      assert.ok((w * h) / k ** 2 <= pixelBudgets[q] + 0.01)
      assert.ok(Math.max(w, h) / k <= 4096)
    }
})
test('geometry sampling follows exact WebGL support, preset and target size', () => {
  const common = [4, 2, 1]
  assert.deepEqual(
    [0, 1, 2, 3].map((q) => sceneSamples(q, 1920 * 1080, common)),
    [1, 1, 2, 4],
  )
  assert.equal(sceneSamples(2, 1920 * 1080, [4]), 1)
  assert.equal(sceneSamples(3, 2560 * 1440, common), 2)
  assert.equal(sceneSamples(3, 3840 * 2160, common), 1)
  assert.equal(sceneSamples(3, 640 * 480, []), 1)
})
