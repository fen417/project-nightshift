import assert from 'node:assert/strict'
import test from 'node:test'
import { stock, tune, type Upgrade } from '../shared/catalog'
import { topSpeedBench } from '../scripts/top-speed-bench'
import { measuredSpeed, speedBench } from '../src/profiles/speedBench'

test('garage shows a real dry runway measurement, not the gearing cap or a made-up custom time', async () => {
  const b = stock(5)
  assert.equal(measuredSpeed(b), speedBench[5][0])
  for (const k of Object.keys(b.mods) as Upgrade[]) b.mods[k] = 3
  const [{ kph }] = await topSpeedBench([[5, true]])
  assert.equal(measuredSpeed(b), kph)
  assert.ok(tune(b).max > kph + 35)
  b.gearing[0] = 1.04
  assert.equal(measuredSpeed(b), undefined)
  b.gearing[0] = 1
  b.height = 1
  assert.equal(measuredSpeed(b), undefined)
})
