import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Career } from '../src/career'
import { models, stock } from '../shared/catalog'
import { exportSave, parseSave } from '../src/profiles/codec'
import { hasGuestGarage, registerDriver, starterCars, startChoices } from '../src/profiles/start'
import { saveKey, Vault } from '../src/profiles/vault'

function memory() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}
test('registration issues exactly one stock starter and the same 6500 CR for every skill and choice', () => {
  assert.deepEqual(
    starterCars.map((id) => models[id].name),
    ['Yarix SCP-10', 'Volf Plus', 'Koralla Verto'],
  )
  for (const id of starterCars)
    for (const level of [0, 1, 2]) {
      const p = registerDriver('Лиора 01', level, id)!
      assert.equal(p.car, id)
      assert.deepEqual(p.cars, [stock(id)])
      assert.equal(p.credits, 6500)
      assert.equal(p.difficulty, level)
      assert.equal(models[id].rep, 0)
      assert.deepEqual(parseSave(exportSave(p)), p)
      assert.equal(registerDriver('Ещё', level, 1, p), null)
      {
        const c = new Career(p)
        assert.ok(c.select(0))
        assert.equal(p.credits, 6500 - 5200)
        assert.ok(c.select(id))
        assert.equal(p.credits, 1300)
      }
    }
  for (const args of [
    ['???', 1, 7],
    ['Пилот', 3, 7],
    ['Пилот', 1, 0],
    ['Пилот', 0, 1],
    ['Пилот', 1, 6],
  ] as const)
    assert.equal(registerDriver(args[0], args[1], args[2]), null)
})
test('opening menus and registering in another slot never materializes an unused guest slot', () => {
  const s = memory(),
    v = new Vault(s)
  assert.equal(v.profile.careerPending, true)
  assert.deepEqual(
    v.profile.cars.map((c) => c.id),
    [7],
  )
  assert.ok(v.flush())
  assert.equal(s.data.size, 0)
  assert.ok(v.replace(1, registerDriver('Второй', 2, 7)!, null))
  assert.equal(s.getItem(saveKey(0)), null)
  assert.equal(v.profile.difficulty, 2)
  assert.equal(v.profile.careerPending, undefined)
  assert.ok(v.replace(2, registerDriver('Третий', 0, 9)!, null))
  assert.ok(v.select(1))
  assert.equal(v.profile.difficulty, 2)
  assert.equal(v.profile.car, 7)
})
test('free play preserves garage, purchased parts, bank and progress; registration never awards another car', () => {
  const s = memory(),
    v = new Vault(s),
    c = new Career(v.profile)
  c.p.street = { ri: 0, s: 35, dir: 1 }
  c.p.distance = 320
  c.build.wear[1] = 0.12
  assert.deepEqual(startChoices(c.p), [7, 8, 9])
  assert.equal(hasGuestGarage(c.p), false)
  const first = registerDriver('Улица', 0, 7, c.p)!
  assert.equal(first.distance, 320)
  assert.equal(first.cars[0].wear[1], 0.12)
  assert.deepEqual(first.street, c.p.street)
  assert.ok(c.select(8))
  assert.ok(c.improve('engine'))
  c.p.jobs = ['job-0']
  c.p.wins = [0]
  c.p.races = 1
  c.p.rep = 100
  assert.ok(v.flush())
  const saved = new Vault(s).profile
  assert.equal(saved.careerPending, true)
  assert.deepEqual(startChoices(saved), [7, 8])
  assert.equal(registerDriver('Улица', 1, 6, saved), null)
  const p = registerDriver('Улица', 2, 7, saved)!
  assert.deepEqual(p.cars, saved.cars)
  assert.equal(p.credits, 2050)
  assert.deepEqual(p.wins, [0])
  assert.equal(saved.careerPending, true)
  assert.equal(saved.car, 8)
})
test('genuine 0.19 + 0.20 exports open as established careers, not anonymous guests', () => {
  for (const filename of ['career-019-solo.json', 'career-020-pilot.json']) {
    const raw = readFileSync(new URL('./fixtures/' + filename, import.meta.url), 'utf8')
    const orig = JSON.parse(raw).profile,
      s = memory()
    s.setItem(saveKey(0), raw)
    const v = new Vault(s)
    assert.equal(v.profile.careerPending, undefined)
    assert.equal(v.profile.difficulty, undefined)
    for (const [field, value] of Object.entries(orig))
      assert.deepEqual(v.profile[field as keyof typeof v.profile], value, filename + ': ' + field)
    assert.ok(v.flush())
    assert.equal(s.getItem(saveKey(0)), raw)
  }
})
test('a concurrent save after opening setup is not overwritten by confirmation', () => {
  const s = memory(),
    a = new Vault(s),
    b = new Vault(s)
  const revision = a.revision(0)
  assert.ok(b.replace(0, registerDriver('Другой', 2, 7)!, null))
  assert.equal(a.replace(0, registerDriver('Мой', 0, 8)!, revision), false)
  assert.equal(new Vault(s).profile.name, 'Другой')
})

test('paid Sora and Pico remain available in a saved garage despite not being free starters', () => {
  const g = new Vault(memory()).profile
  g.cars = [stock(0), stock(1)]
  g.car = 0
  g.credits = 1750
  for (const id of [0, 1]) {
    const p = registerDriver('Улица', 1, id, g)!
    assert.deepEqual(p.cars, g.cars)
    assert.equal(p.credits, 1750)
  }
})
