// Exercise each authored livery on every body shape and round-trip a full online garage.
import assert from 'node:assert/strict'
import { stock, models, parts } from '../shared/catalog'
import { validRaceBuild, raceGarage } from '../shared/buildCodec'
import { random } from '../shared/random'
import { FreeGarage } from '../src/profiles/freeGarage'
import { liveries, maxed, maxFreeParts, rollFreeBuild } from '../src/profiles/workshopRoll'

const records = new Map<string, string>()
const store = { getItem: (k: string) => records.get(k) ?? null, setItem: (k: string, v: string) => records.set(k, v) }
const free = new FreeGarage(1, store)
assert.ok(liveries.length >= 8 && liveries.length <= 15)
assert.equal(new Set(liveries.map(recipe => recipe.name)).size, liveries.length)
for (const id of models.keys()) {
  const styles = new Set<string>()
  for (let i = 0; i < liveries.length; i++) {
    const car = stock(id)
    car.plate = 'TEST123'
    car.graphics = [['roof', 'v0', 0, 0, 80, 20, 0, '#ffffff', '#aaaaaa', 100, 0]]
    const rng = random(1103 * id + i)
    let first = true
    const index = rollFreeBuild(car, -1, () => first ? (first = false, (i + 0.5) / liveries.length) : rng())
    assert.equal(index, i)
    assert.equal(car.id, id)
    assert.equal(car.plate, 'TEST123')
    assert.ok(car.graphics!.some(g => g[1][0] === 's') && car.graphics!.some(g => g[1][0] === 't'))
    assert.ok(car.graphics!.every(g => g[1] !== 'v0'))
    styles.add(JSON.stringify(car.graphics))
    assert.ok(validRaceBuild(car, id), 'Random build refused by authority: ' + id + '/' + i)
    assert.equal(free.save(car), true)
    assert.deepEqual(free.build(id), car)
    const before = structuredClone(car)
    maxFreeParts(car)
    assert.ok(maxed(car) && Object.keys(parts).every(k => car.mods[k as keyof typeof parts] === 3))
    assert.deepEqual({ ...car, mods: before.mods }, before, 'Max must not touch gearing, graphics or plate')
    assert.notEqual(rollFreeBuild(car, i, rng), i)
  }
  assert.equal(styles.size, liveries.length)
}
assert.equal(raceGarage(free.savedBuilds())?.size, models.length)
assert.deepEqual([...records.keys()], ['nightshift.free-garage-v1.2'])
console.log(models.length * liveries.length + ' model/livery combinations passed, all max parts retained, complete online garage accepted')
