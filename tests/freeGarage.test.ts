import test from 'node:test'
import assert from 'node:assert/strict'
import { Career } from '../src/career'
import { fresh } from '../src/profiles/codec'
import { freeBuild, freeBuilds, freeGarageKey, FreeGarage } from '../src/profiles/freeGarage'
import { Garage } from '../src/ui/garage'
import { models, stock } from '../shared/catalog'

function memory() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k,v) }
}
test('free workshop unlocks all cars, technical levels and reward appearance without touching career; save/revert across tabs', () => {
  const storage = memory(), free = new FreeGarage(0, storage)
  const actual = new Career(fresh()), before = structuredClone(actual.p)
  const garage = new Garage(new Career(free.profile(actual.p.name, actual.p.car)), free)
  assert.equal(garage.c.p.cars.length, models.length)
  assert.ok(models[6].rep > actual.p.rep)
  assert.match(garage.panel(), /СВОБОДНЫЙ ТЮНИНГ/)
  assert.ok(garage.act('model','6'))
  assert.equal(garage.c.build.id, 6)
  assert.equal(garage.preview.id, 6)
  assert.ok(garage.act('tab','parts'))
  assert.ok(garage.act('freelevel','engine:3'))
  assert.ok(garage.act('freelevel','turbo:2'))
  assert.ok(!garage.act('freelevel','engine:4'))
  assert.ok(garage.changed)
  assert.ok(garage.act('partgroup','drive'))
  assert.ok(garage.act('ratio',''))
  assert.notEqual(garage.preview.ratio, 1)
  assert.ok(garage.act('tab','style'))
  assert.ok(garage.act('aero','5'))
  assert.ok(garage.act('stylegroup','lights'))
  assert.ok(garage.act('pick','neon:4'))
  assert.ok(garage.act('stylegroup','graphics'))
  assert.ok(garage.act('stylesection','layers'))
  assert.ok(garage.act('addlayer',''))
  assert.equal(garage.preview.mods.engine, 3)
  assert.equal(garage.price, 0)
  assert.equal(freeBuild(6,storage), undefined)
  assert.ok(garage.act('compare',''))
  assert.equal(garage.preview.mods.engine, 0)
  assert.ok(garage.act('compare',''))
  assert.ok(garage.act('apply',''))
  const stored = freeBuild(6,storage)!
  assert.equal(stored.mods.engine, 3)
  assert.equal(stored.mods.turbo, 2)
  assert.equal(stored.neon, 4)
  assert.equal(stored.aero, 5)
  assert.equal(stored.layers?.length, 1)
  assert.notEqual(stored.ratio, 1)
  assert.ok(!garage.changed)
  assert.ok(garage.act('tab','parts'))
  assert.ok(garage.act('freelevel','engine:1'))
  assert.ok(garage.act('tab','shop'))
  assert.ok(!garage.act('model','2'), 'cannot lose unsaved draft on model switch')
  assert.ok(garage.act('revert',''))
  assert.equal(garage.preview.mods.engine, 3)
  assert.ok(garage.act('model','2'))
  assert.equal(garage.preview.mods.engine, 0)
  assert.ok(garage.act('tab','parts'))
  assert.ok(garage.act('freelevel','engine:2'))
  assert.ok(garage.act('apply',''))
  assert.equal(freeBuild(2,storage)?.mods.engine, 2)
  assert.equal(freeBuild(6,storage)?.mods.engine, 3)
  assert.deepEqual(actual.p,before)
  const reopened = new FreeGarage(0,storage).profile(actual.p.name, 0)
  assert.equal(reopened.car,2)
  assert.equal(reopened.cars[6].aero,5)
})
test('free tuning books are per profile slot; corrupt builds and model mismatches are rejected; returned builds are detached', () => {
  const storage = memory(), a = new FreeGarage(0,storage)
  const build = stock(5)
  build.mods.engine = 3
  build.wear = [1,1,1,1]
  assert.ok(a.save(build))
  const first = freeBuild(5,storage)!
  assert.deepEqual(first.wear,[0,0,0,0])
  first.mods.engine = 0
  assert.equal(freeBuild(5,storage)?.mods.engine,3)
  storage.setItem('nightshift.active','1')
  assert.equal(freeBuild(5,storage),undefined)
  const second = new FreeGarage(1,storage)
  const other = stock(5); other.mods.engine = 1
  assert.ok(second.save(other))
  assert.equal(freeBuild(5,storage)?.mods.engine,1)
  storage.setItem(freeGarageKey(1), JSON.stringify({ selected: 99, builds: { 5: stock(6), 2: { id: 2, paint:'<script>', mods:{engine:99}, ratio:10, aero:99 }}}))
  assert.equal(freeBuild(5,storage),undefined)
  const sanitized = freeBuild(2,storage)!
  assert.equal(sanitized.mods.engine,0)
  assert.equal(sanitized.ratio,1)
  assert.equal(sanitized.aero,undefined)
  assert.match(sanitized.paint,/^#[0-9a-f]{6}$/i)
  storage.setItem('nightshift.active','0')
  assert.equal(freeBuild(5,storage)?.mods.engine,3)
})

test('network workshop directory returns only the active slot’s saved builds, detached from storage', () => {
  const storage=memory(), garage=new FreeGarage(0,storage)
  const b=stock(6); b.mods.engine=2
  assert.ok(garage.save(b))
  assert.ok(garage.save(stock(3)))
  const other=new FreeGarage(1,storage)
  assert.ok(other.save(stock(9)))
  const directory=freeBuilds(storage)
  assert.deepEqual(directory.map(b=>b.id),[3,6])
  assert.equal(directory[1].mods.engine,2)
  directory[1].mods.engine=0
  assert.equal(freeBuild(6,storage)?.mods.engine,2)
  storage.setItem('nightshift.active','1')
  assert.deepEqual(freeBuilds(storage).map(b=>b.id),[9])
})
