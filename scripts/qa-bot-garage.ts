// Verify the advertised speed leader using the actual stock drivetrain,
// Balanced, no NOS, no steering, dry level apron, same 100 Hz for all cars.
import assert from 'node:assert/strict'
import R from '#rapier'
import { Car, idle, step } from '../shared/physics'
import { models, stock } from '../shared/catalog'
import { BotGarage, botChoices } from '../shared/botGarage'

await R.init()
const rows = []
for (const [id, m] of models.entries()) {
  const w = new R.World({ x: 0, y: -9.81, z: 0 })
  try {
    w.timestep = step
    const c = new Car(w, stock(id), { x: 2000, z: 2000, yaw: 0 }, 'Balanced')
    const input = { ...idle, gas: 1 }
    let peak = 0,
      t80 = 0
    for (let i = 0; i < 12000; i++) {
      c.before(i < 150 ? idle : input, 0)
      w.step()
      c.after()
      const v = c.groundSpeed * 3.6
      if (!t80 && v >= 80) t80 = (i - 149) * step
      peak = Math.max(peak, v)
    }
    rows.push({
      id,
      name: m.name,
      hp: m.hp,
      hpPerTonne: +((1000 * m.hp) / m.kg).toFixed(1),
      kmhMeasured: +peak.toFixed(1),
      kmhRated: m.max,
      seconds80: +t80.toFixed(2),
    })
  } finally {
    w.free()
  }
}
console.table(rows)
const fastest = rows.reduce((best, r) => (r.kmhMeasured > best.kmhMeasured ? r : best))
assert.equal(fastest.name, 'Ion Z10')
assert.equal(fastest.id, rows.reduce((b, r) => (r.kmhRated > b.kmhRated ? r : b)).id)
for (const ids of [[7], [8, 9], [7, 1], [0, 3], [7, 6]]) {
  const first: Record<string, number> = {}
  for (let seed = 0; seed < 1024; seed++) {
    const model = new BotGarage(seed).picks(ids, 1)[0],
      key = models[model].name
    first[key] = (first[key] ?? 0) + 1
  }
  console.log(
    'stock-field',
    JSON.stringify({
      humans: ids.map((i) => models[i].name),
      candidates: botChoices(ids).map((i) => models[i].name),
      firstOf1024: first,
    }),
  )
}
