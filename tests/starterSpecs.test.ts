import assert from 'node:assert/strict'
import test from 'node:test'
import { starterBench } from '../scripts/starter-bench'
import { starterCars } from '../src/profiles/start'
import { starterMetrics, stockBench } from '../src/profiles/starterSpecs'
test('showroom figures match the dry stock-car run and each comparison has a real best', async () => {
  const rows = await starterBench()
  assert.deepEqual(
    rows.map((r) => [r.time80, r.stop80]),
    stockBench,
  )
  const metrics = starterCars.map((id) => starterMetrics(id, starterCars))
  for (let j = 0; j < 4; j++) assert.equal(Math.max(...metrics.map((v) => v[j].pct)), 100)
})
