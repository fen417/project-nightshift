import test from 'node:test'
import assert from 'node:assert/strict'
import { models } from '../shared/catalog'
import { probe } from '../scripts/qa-highway-handling'

test('committed assisted highway cornering moves the actual car, without excessive sideways slide, across the fleet', () => {
  for (const mode of ['Balanced', 'Arcade'] as const)
    for (const [id, model] of models.entries())
      for (const kph of [120, 180, 220])
        for (const wet of [0, 1]) {
          const r = probe(id, kph, 'held', mode, wet)
          const label = model.name + ' ' + mode + ' ' + kph + ' km/h wet=' + wet
          // Former default Pico at 220 slid over 17 m/s sideways, while only
          // translating ~30 metres laterally in this 2.2-second sweeper.
          // Demand usable path movement, not merely nose yaw.
          assert.ok(r.peakSlip < 6, label + ': lateral slide ' + r.peakSlip)
          assert.ok(r.endX > 26, label + ': actual path movement ' + r.endX)
          assert.ok(r.endSpeed > kph * 0.68, label + ': excessive deceleration ' + r.endSpeed)
        }
})

test('brief corrections on the highway remain proportionate; opposing analog inputs settle without a swing', () => {
  for (const mode of ['Balanced', 'Arcade'] as const)
    for (const id of [0, 1, 3, 7])
      for (const kph of [120, 180, 220]) {
        const correction = probe(id, kph, 'tap', mode)
        const lane = probe(id, kph, 'lane', mode)
        const label = models[id].name + ' ' + mode + ' ' + kph
        // 150ms of full steering used to snap the nose 13–20° at 120km/h.
        assert.ok(Math.abs(correction.yawHalf) > 1 && Math.abs(correction.yawHalf) < 11, label)
        assert.ok(correction.endYawRate < 0.5 && correction.peakSlip < 3.1, label)
        assert.ok(Math.abs(lane.yaw1) < 4 && lane.endYawRate < 0.6, label)
      }
})
