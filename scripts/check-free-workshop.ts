// Exercise every authored livery on every body shape and round-trip a full online garage.
import assert from 'node:assert/strict'
import { stock, models, parts, tune, type Build, type Upgrade } from '../shared/catalog'
import { validRaceBuild, raceGarage } from '../shared/buildCodec'
import { fitGear, variants } from '../shared/customization'
import { random } from '../shared/random'
import { FreeGarage } from '../src/profiles/freeGarage'
import { liveries, maxed, maxFreeParts, rollFreeBuild } from '../src/profiles/workshopRoll'

const records = new Map<string, string>()
const store = { getItem: (k: string) => records.get(k) ?? null, setItem: (k: string, v: string) => records.set(k, v) }
const free = new FreeGarage(1, store)
const technical = (b: Build) => structuredClone({
  id: b.id, plate: b.plate, mods: b.mods, ratio: b.ratio, gearing: b.gearing,
  height: b.height, compound: b.compound, wear: b.wear, service: b.service, calculated: tune(b),
})
assert.equal(liveries.length, 42)
assert.equal(new Set(liveries.map(recipe => recipe.name)).size, liveries.length)
assert.equal(new Set(liveries.map(({ name: _name, ...recipe }) => JSON.stringify(recipe))).size, liveries.length)
for (const id of models.keys()) {
  const styles = new Set<string>()
  for (let i = 0; i < liveries.length; i++) {
    const car = stock(id)
    car.plate = 'TEST123'
    car.graphics = [['roof', 'v0', 0, 0, 80, 20, 0, '#ffffff', '#aaaaaa', 100, 0]]
    // Mix stock and non-stock levels; exercise all compounds, permitted heights
    // and several non-factory transmission setups, including with a damaged car.
    for (const [j, k] of (Object.keys(parts) as Upgrade[]).entries()) car.mods[k] = (i + j + id) % 4
    car.ratio = [0.9, 0.95, 1.05, 1.1][i % 4]
    car.gearing.forEach((_, j) => fitGear(car, j, i % 2 ? 1 : -1))
    assert.notDeepEqual(car.gearing, stock(id).gearing)
    car.compound = i % variants(id, 'compound')
    car.height = i % variants(id, 'height')
    car.wear = [0.05, 0.7, 0, 0.35]
    const beforeRoll = technical(car)
    const rng = random(1103 * id + i)
    let first = true
    const index = rollFreeBuild(car, -1, () => first ? (first = false, (i + 0.5) / liveries.length) : rng())
    assert.equal(index, i)
    assert.deepEqual(technical(car), beforeRoll, 'Randomization must never touch technical settings')
    if (liveries[i].layout === 'wordmark') {
      for (const panel of ['left', 'right', 'hood']) {
        const labels = car.graphics!.filter(g => g[0] === panel).sort((a, b) => a[2] - b[2])
        assert.equal(labels.map(g => g[11]).join(''), 'BRAKERZZ')
        assert.deepEqual(labels.map(g => g[7]), ['#f7f7f7', '#ffcf28'])
        assert.ok(labels.every(g => g[1] === 'w0' && g[10] === 0))
      }
    } else if (liveries[i].layout === 'fitness') {
      assert.equal(car.paint, '#f3f5f9')
      assert.equal(car.accent, '#3caae1')
      for (const panel of ['left', 'right', 'hood']) {
        assert.ok(car.graphics!.some(g => g[0] === panel && g[1] === 'w1' && g[11] === '1С:Фитнес клуб'))
      }
      assert.ok(car.graphics!.some(g => g[0] === 'roof' && g[11] === '42'))
      assert.ok(car.graphics!.some(g => g[0] === 'rear' && g[11] === 'CRM · УЧЁТ'))
      assert.ok(car.graphics!.some(g => g[7] === '#f17e00'))
      assert.ok(car.graphics!.every(g => g[1] !== 'img'))
    } else assert.ok(car.graphics!.some(g => g[1][0] === 's') && car.graphics!.some(g => g[1][0] === 't'))
    assert.ok(car.graphics!.every(g => g[1] !== 'v0'))
    styles.add(JSON.stringify(car.graphics))
    // Free workshop builds enter the network in pristine condition as before.
    car.wear = [0, 0, 0, 0]
    assert.ok(validRaceBuild(car, id), 'Random build refused by authority: ' + id + '/' + i)
    assert.equal(free.save(car), true)
    assert.deepEqual(free.build(id), car)
    const before = structuredClone(car)
    maxFreeParts(car)
    assert.ok(maxed(car) && Object.keys(parts).every(k => car.mods[k as Upgrade] === 3))
    assert.deepEqual({ ...car, mods: before.mods }, before, 'Max must not touch gearing, graphics or plate')
    const maxedTechnical = technical(car)
    assert.notEqual(rollFreeBuild(car, i, rng), i)
    assert.deepEqual(technical(car), maxedTechnical, 'Randomization must preserve max parts too')
  }
  assert.equal(styles.size, liveries.length)
}
assert.equal(raceGarage(free.savedBuilds())?.size, models.length)
assert.deepEqual([...records.keys()], ['nightshift.free-garage-v1.2'])
console.log(models.length * liveries.length + ' model/livery combinations passed, all technical fields preserved, complete online garage accepted')
