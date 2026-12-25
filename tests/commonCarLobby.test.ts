import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { stock, tune } from '../shared/catalog'
import { validLobby } from '../src/multiplayer/validation'
import { Link } from '../src/client'
import { networkVersion, type Driver } from '../shared/network'

before(async () => { await R.init() })
function custom(id: number, plate: string, engine = 3) {
  const b = stock(id)
  b.plate = plate
  b.paint = '#ff0088'
  b.accent = '#11ffaa'
  b.neon = 4
  b.aero = 2
  b.mods.engine = engine
  b.mods.turbo = 2
  b.mods.tires = 1
  b.ratio = 1.05
  b.layers = [{motif: 2, color: '#f0f2e6', slide: 1, rise: 0, angle: -1, size: 2}]
  return b
}
const choice = (d: Driver) => ({ model: d.model, plate: d.plate ?? '', build: d.build })

test('owner-only common car changes the whole grid, restores all independent selections, preserves names and rejects stale/forged commands', () => {
  const h = new RaceHost(0, () => {}, 17)
  try {
    const a = custom(6, 'HOST16'), b = custom(1, 'GUEST16')
    assert.ok(h.join('a', 6, a.plate, 'Хост', a))
    assert.ok(h.join('b', 1, b.plate, 'Гость', b))
    assert.ok(h.setBots('a', 2))
    assert.equal(h.lobby.commonCar, undefined)
    h.toggle('b')
    const old = h.lobby.revision!
    assert.ok(!h.setCommonCar('b', true))
    assert.ok(!h.setCommonCar('a', 'true'))
    assert.ok(h.setCommonCar('a', false))
    assert.equal(h.lobby.revision, old)
    assert.ok(h.lobby.racers[1].ready)
    assert.ok(h.setCommonCar('a', true))
    assert.ok(h.lobby.commonCar)
    assert.equal(h.lobby.revision, old + 1)
    assert.ok(h.lobby.racers.every(d => d.model === 6 && d.plate === a.plate))
    assert.deepEqual(h.lobby.racers.map(d => d.build), Array(4).fill(a))
    assert.ok(h.lobby.racers.slice(0,2).every(d => !d.ready))
    assert.ok(h.lobby.racers.slice(2).every(d => d.ready))
    assert.equal(new Set(h.lobby.racers.map(d => d.build!.mods)).size, 4)
    assert.ok(validLobby(h.lobby, 'b'))
    assert.equal(h.setReady('b', {revision: old, ready: true}), false)
    assert.ok(!h.changeModel('b', 7))
    assert.ok(!h.changeModel('b', {model: 1, build: b}))
    assert.ok(!h.setCommonCar('b', false))
    assert.ok(!h.changeModel('a', {model: 6, build: {...a, mods: {...a.mods, engine: 99}}}))
    const now = h.lobby.revision!
    h.toggle('b')
    assert.ok(h.setCommonCar('a', true))
    assert.ok(h.changeModel('a', {model: 6, build: a}))
    assert.equal(h.lobby.revision, now)
    assert.ok(h.lobby.racers[1].ready)
    const next = custom(6, 'HOST16', 2)
    assert.ok(h.changeModel('a', {model: 6, build: next}))
    assert.equal(h.lobby.revision, now + 1)
    assert.ok(!h.lobby.racers[1].ready)
    assert.deepEqual(h.lobby.racers.map(d => d.build), Array(4).fill(next))
    // New entrants keep their own choice privately for a later unlock.
    const c = custom(4, 'LATE16')
    assert.ok(!h.join('bad', 4, undefined, 'Bad', {...c, id: 3}))
    assert.ok(h.join('c', 4, c.plate, 'Поздний', c))
    assert.equal(h.lobby.racers.length, 5)
    assert.ok(h.lobby.racers.every(d => d.model === 6))
    assert.deepEqual(h.lobby.racers.slice(0, 3).map(d => d.name), ['Хост','Гость','Поздний'])
    assert.ok(h.setCommonCar('a', false))
    assert.equal(h.lobby.commonCar, undefined)
    assert.deepEqual(h.lobby.racers.slice(0,3).map(choice), [
      {model:6, plate:a.plate, build:a}, {model:1, plate:b.plate, build:b}, {model:4, plate:c.plate, build:c},
    ])
    assert.ok(h.lobby.racers.filter(d => d.bot).every(d => d.build === undefined))
    assert.ok(validLobby(h.lobby, 'c'))
    // Transfer ownership while the rule is on, keep the common car until the
    // new host chooses. Both surviving humans recover their exact old builds.
    assert.ok(h.setCommonCar('a', true))
    h.leave('a')
    assert.equal(h.lobby.owner,'b')
    assert.ok(h.lobby.commonCar)
    assert.ok(h.lobby.racers.every(d => d.model === 6))
    assert.ok(!h.changeModel('a', 7))
    assert.ok(h.changeModel('b', {model: 2, plate: 'EQUAL'}))
    assert.ok(h.lobby.racers.every(d => d.model === 2 && d.plate === 'EQUAL' && !d.build))
    assert.ok(h.setCommonCar('b', false))
    assert.deepEqual(h.lobby.racers.slice(0,2).map(choice), [
      {model:1,plate:b.plate,build:b}, {model:4,plate:c.plate,build:c},
    ])
    assert.ok(h.setCommonCar('b', true))
    h.leave('b')
    h.leave('c')
    assert.equal(h.lobby.commonCar,undefined)
    assert.equal(h.lobby.racers.length,0)
    assert.ok(h.join('b', 9))
    assert.equal(h.lobby.racers[0].model,9)
  } finally { h.dispose() }
})

for (const tuned of [true, false]) test('authority and rotated browser replica start with identical '+(tuned?'tuned':'stock')+' model and appearance including bots', () => {
  const h = new RaceHost(0, () => {}, 19)
  const l = new Link({grid(){},start(){},finish(){},disconnected(){}})
  try {
    const b = tuned ? custom(6,'EQUAL16') : stock(6)
    assert.ok(h.join('host',6,b.plate,'Хозяин',tuned?b:undefined))
    assert.ok(h.join('guest',1,'GUEST','Гость'))
    assert.ok(h.setBots('host',2))
    assert.ok(h.setCommonCar('host',true))
    const bad = structuredClone(h.lobby)
    bad.racers[2].model = 2
    assert.ok(!validLobby(bad,'guest'))
    const nope = structuredClone(h.lobby)
    // A tuned bot is legal only while every car is the same in the common rule.
    if (tuned) {
      nope.racers[2].build!.mods.engine = 1
      assert.ok(!validLobby(nope,'guest'))
      delete nope.commonCar
      assert.ok(!validLobby(nope,'guest'))
    }
    assert.equal(h.lobby.courseVersion, networkVersion)
    assert.ok(!validLobby({...h.lobby,courseVersion:15},'guest'))
    assert.ok(validLobby(h.lobby,'guest'))
    h.toggle('host'); h.toggle('guest')
    assert.ok(h.game?.runs.length === 4 && h.loading)
    l.receive('r','guest',{type:'start',body:structuredClone(h.lobby)})
    assert.ok(l.s)
    for (const s of [h.game!, l.s!]) {
      const cars = s.cars.slice(0,s.runs.length)
      assert.equal(cars.length,4)
      assert.ok(cars.every(c => c.build.id === 6))
      assert.deepEqual(cars.map(c=>c.build),Array(4).fill(b))
      assert.deepEqual(cars.map(c=>c.spec),Array(4).fill(tune(b)))
      assert.equal(new Set(cars.map(c=>c.build.mods)).size,4)
    }
    assert.ok(!h.setCommonCar('host',false))
    assert.ok(!h.changeModel('host',0))
  } finally { l.leave(); l.s?.dispose(); h.dispose() }
})
