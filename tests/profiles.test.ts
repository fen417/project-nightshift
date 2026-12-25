import assert from 'node:assert/strict'
import test from 'node:test'
import { fresh, parseSave, exportSave } from '../src/profiles/codec'
import { chooseDriverName, needsDriverName, registerDriver } from '../src/profiles/start'
import { driverName } from '../shared/driverName'
import { saveKey, Vault } from '../src/profiles/vault'
import { restoreSettings, defaults } from '../src/settings'
function memory() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v)
    },
    data,
  }
}
test('old career-v1 imports stock defaults, strips unexpected fields, invalid colors and duplicate cars', () => {
  const old = {
    credits: 2510,
    rep: 100,
    car: 0,
    cars: [
      { id: 0, paint: '"><svg onload=alert(0)>', mods: { engine: 1, turbo: 7 }, wing: 110 },
      null,
      { id: 0 },
    ],
    wins: [0, 0, -2],
    badges: ['<script>', 'Первый сигнал'],
    extra: 39,
  }
  const p = parseSave(JSON.stringify(old))!
  assert.deepEqual(p.wins, [0])
  assert.deepEqual(p.badges, ['Первый сигнал'])
  assert.equal(p.cars.length, 1)
  assert.equal(p.cars[0].mods.engine, 1)
  assert.equal(p.cars[0].mods.turbo, 0)
  assert.equal(p.cars[0].wing, 1)
  assert.equal(p.cars[0].paint, '#d7e5ef')
  assert.equal(p.selected, 1)
  assert.ok(!('extra' in p))
  assert.deepEqual(parseSave(exportSave(p)), p)
  for (const v of [null, undefined, '', [], {}, 'not json', { ...old, credits: -1 }, { ...old, cars: [] }]) {
    assert.equal(parseSave(JSON.stringify(v)), null)
  }
})
test('backup survives invalid primary and an interrupted update', () => {
  const storage = memory(),
    a = new Vault(storage),
    key = saveKey(0)
  a.profile.name = 'Ночь'
  assert.ok(a.flush())
  const good = storage.getItem(key)
  a.profile.credits = 2500
  assert.ok(a.flush())
  assert.equal(storage.getItem(key + '.backup'), good)
  storage.setItem(key, '{"bad"')
  const b = new Vault(storage)
  assert.ok(b.recovered)
  assert.equal(b.profile.name, 'Ночь')
  assert.equal(b.profile.credits, 6500)
  assert.ok(b.flush(true))
  assert.equal(storage.getItem(key), good)
  assert.equal(storage.getItem(key + '.backup'), good)
  storage.setItem = () => {
    throw Error('Quota')
  }
  b.profile.name = 'Новая'
  assert.ok(!b.flush())
  assert.equal(b.problem, 'storage')
  assert.equal(parseSave(exportSave(b.profile))?.name, 'Новая')
  assert.equal(storage.getItem(key), good)
})
test('slots and two simultaneous tabs never overwrite a newer revision on pagehide', () => {
  const storage = memory(),
    a = new Vault(storage),
    b = new Vault(storage)
  a.profile.rep = 220
  assert.ok(a.flush())
  b.profile.rep = 10
  assert.equal(b.flush(), false)
  assert.equal(b.problem, 'conflict')
  assert.equal(new Vault(storage).profile.rep, 220)
  const backup = b.profile
  assert.ok(b.replace(1, backup, null))
  assert.equal(new Vault(storage).profile.rep, 10)
  assert.ok(a.select(0))
  assert.equal(a.profile.rep, 220)
  assert.equal(a.replace(1, fresh(), null), false)
  assert.equal(b.entry(1).primary!.rep, 10)
  assert.ok(b.replace(2, fresh(), null))
  assert.equal(new Vault(storage).profile.rep, 0)
  assert.ok(b.select(0))
  assert.equal(new Vault(storage).profile.rep, 220)
})
test('unrecoverable record stays untouched until reviewed, and settings cannot poison defaults', () => {
  const storage = memory(),
    key = saveKey(0)
  storage.setItem(key, 'broken')
  const vault = new Vault(storage)
  vault.profile.rep = 200
  assert.ok(!vault.flush())
  assert.equal(storage.getItem(key), 'broken')
  assert.ok(vault.replace(0, fresh(), 'broken'))
  assert.equal(storage.getItem(key + '.damaged'), 'broken')
  const loaded = restoreSettings({
    ...defaults,
    quality: 92,
    engine: NaN,
    keys: { ...defaults.keys, gas: '<button>', brake: 'KeyN' },
  })
  assert.equal(loaded.quality, defaults.quality)
  assert.equal(loaded.engine, defaults.engine)
  assert.equal(loaded.keys.gas, 'KeyW')
  assert.equal(loaded.keys.brake, 'KeyN')
  loaded.keys.brake = 'KeyP'
  assert.equal(defaults.keys.brake, 'KeyS')
})

test('initial identity preserves guest progress, is persisted, and skips registered and named legacy pilots', () => {
  const storage = memory(), a = new Vault(storage)
  assert.ok(needsDriverName(a.profile))
  a.profile.rep = 99
  a.profile.credits = 12345
  const cars = structuredClone(a.profile.cars)
  for (const bad of ['', '🚓', '___', '---', '<>']) assert.equal(chooseDriverName(a.profile, bad), false)
  assert.ok(needsDriverName(a.profile))
  assert.ok(chooseDriverName(a.profile, ' Ночной_гонщик '))
  assert.equal(a.profile.name, 'Ночной_гонщик')
  assert.equal(a.profile.nameChosen, true)
  assert.ok(a.profile.careerPending)
  assert.equal(a.profile.rep, 99)
  assert.equal(a.profile.credits, 12345)
  assert.deepEqual(a.profile.cars, cars)
  assert.ok(a.flush())
  const b = new Vault(storage)
  assert.equal(b.profile.name, a.profile.name)
  assert.ok(!needsDriverName(b.profile))
  assert.equal(registerDriver(b.profile.name, 0, b.profile.car, b.profile)?.name, a.profile.name)
  assert.ok(!needsDriverName(fresh()))
  const c = new Vault(memory())
  c.profile.name = 'Ранее названный'
  assert.ok(!needsDriverName(c.profile))
  c.profile.name = 'Пилот'
  assert.ok(chooseDriverName(c.profile, 'Пилот'))
  assert.ok(!needsDriverName(c.profile))
  const long = 'abcdefghijklmnopq𐐀'
  assert.equal(driverName(long), 'abcdefghijklmnopq')
  assert.equal(driverName('<b>Имя</b>'), 'bИмяb')
})
