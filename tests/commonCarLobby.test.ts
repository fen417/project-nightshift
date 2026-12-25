import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { models, stock, tune } from '../shared/catalog'
import { newLayer, readLayers, MAX_VINYL_LAYERS, vinylSurfaces } from '../shared/garageStudio'
import { raceGarage } from '../shared/buildCodec'
import { validLobby } from '../src/multiplayer/validation'
import { Link } from '../src/client'
import { networkVersion, type Driver } from '../shared/network'

before(async () => { await R.init() })
function custom(id: number, plate: string, engine = 3) {
  const b = stock(id)
  b.plate = plate
  b.paint = engine === 3 ? '#ff0088' : '#55bb22'
  b.accent = '#11ffaa'
  b.neon = 42
  b.hood = 7; b.wing = 8; b.front = 8; b.rear = 8; b.skirts = 8; b.body = 6; b.rims = 12; b.sticker = 35
  b.aero = 2
  b.mods.engine = engine
  b.mods.turbo = 2
  b.mods.tires = 1
  b.ratio = 1.05
  b.layers = readLayers(Array.from({length: MAX_VINYL_LAYERS},(_,i)=>({ ...newLayer(i), surface: vinylSurfaces[i % vinylSurfaces.length], decal: 24+i, placement:{u:(i-6)*.12,v:.15,scale:1.2,angle:i*15}, ...(i%2 ? {mirror:true}: {}) })))
  return b
}
const choice = (d: Driver) => ({ model: d.model, plate: d.plate ?? '', build: d.build })

test('validated directory has one pristine canonical row per model, supports maximum-layer builds, and rejects malformed or unrelated data', () => {
  // Canonicalize per model-specific appearance limits before testing a full book.
  const full = models.map((_,id)=> {
    const b=stock(id)
    b.layers=custom(6,'MAX').layers
    return b
  })
  const garage = raceGarage(full)
  assert.equal(garage?.size, models.length)
  assert.ok(JSON.stringify(full).length < 48000)
  assert.ok(!raceGarage([...full, full[0]]))
  assert.ok(!raceGarage([full[0], full[0]]))
  assert.ok(!raceGarage({ builds: full, name:'private profile' }))
  assert.ok(!raceGarage([{...full[0], service:'taxi'}]))
  assert.ok(!raceGarage([{...full[0], mods:{...full[0].mods,engine:99}}]))
  assert.ok(!raceGarage([{...full[0], wear:[0,0,0,1]}]))
  assert.notEqual(garage!.get(0), full[0])
  assert.deepEqual(raceGarage(undefined),new Map())
})

test('common rule shares model only, resolves per-seat tuning immediately, preserves readiness, restores individual choices and survives host transfer', () => {
  const h = new RaceHost(0, () => {}, 17)
  try {
    const a = custom(6, 'HOST',3), b = custom(1, 'GUEST',2), b6 = custom(6,'GUEST6',1), a1=custom(1,'HOST1',1)
    assert.ok(h.join('a', 6, a.plate, 'Хост', a, [a,a1]))
    assert.ok(h.join('b', 1, b.plate, 'Гость', b, [b,b6]))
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
    assert.ok(h.lobby.racers.every(d => d.model === 6))
    assert.deepEqual(h.lobby.racers.map(d => d.build), [a,b6,undefined,undefined])
    assert.deepEqual(h.lobby.racers.map(d => d.plate), ['HOST','GUEST6',undefined,undefined])
    assert.ok(h.lobby.racers.slice(0,2).every(d => !d.ready))
    assert.ok(h.lobby.racers.slice(2).every(d => d.ready))
    assert.ok(validLobby(h.lobby, 'b'))
    assert.ok(!JSON.stringify(h.lobby).includes('HOST1'))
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
    assert.ok(h.changeModel('a', {model: 1, build: a1}))
    assert.equal(h.lobby.revision, now + 1)
    assert.ok(h.lobby.racers[1].ready)
    assert.deepEqual(h.lobby.racers.map(d => d.build), [a1,b,undefined,undefined])
    assert.ok(h.changeModel('a', 6))
    assert.ok(h.lobby.racers[1].ready)
    // A late entrant is resolved without waiting for a second message.
    const c = custom(4, 'LATE')
    assert.ok(!h.join('bad', 4, undefined, 'Bad', {...c, id: 3}))
    assert.ok(!h.join('bad', 4, undefined, 'Bad', c, [c,c]))
    assert.ok(!h.join('bad', 4, undefined, 'Bad', c, [{...c,plate:'DIFFER'}]))
    assert.ok(h.join('c', 4, c.plate, 'Поздний', c))
    assert.equal(h.lobby.racers.length, 5)
    assert.ok(h.lobby.racers.every(d => d.model === 6))
    assert.equal(h.lobby.racers[2].build,undefined)
    assert.equal(h.lobby.racers[2].plate,undefined)
    assert.deepEqual(h.lobby.racers.slice(0, 3).map(d => d.name), ['Хост','Гость','Поздний'])
    assert.ok(h.setCommonCar('a', false))
    assert.equal(h.lobby.commonCar, undefined)
    assert.deepEqual(h.lobby.racers.slice(0,3).map(choice), [
      {model:6, plate:a.plate, build:a}, {model:1, plate:b.plate, build:b}, {model:4, plate:c.plate, build:c},
    ])
    assert.ok(h.lobby.racers.filter(d => d.bot).every(d => d.build === undefined))
    assert.ok(validLobby(h.lobby, 'c'))
    assert.ok(h.setCommonCar('a', true))
    h.leave('a')
    assert.equal(h.lobby.owner,'b')
    assert.ok(h.lobby.commonCar)
    assert.ok(h.lobby.racers.every(d => d.model === 6))
    assert.deepEqual(h.lobby.racers[0].build,b6)
    assert.ok(!h.changeModel('a', 7))
    assert.ok(h.changeModel('b', {model: 2, plate: 'DISCARD'}))
    assert.ok(h.lobby.racers.every(d => d.model === 2 && !d.plate && !d.build))
    assert.ok(h.setCommonCar('b', false))
    assert.deepEqual(h.lobby.racers.slice(0,2).map(choice), [
      {model:1,plate:b.plate,build:b}, {model:4,plate:c.plate,build:c},
    ])
    assert.ok(h.setCommonCar('b', true))
    h.leave('b')
    h.leave('c')
    assert.equal(h.lobby.commonCar,undefined)
    assert.equal(h.lobby.racers.length,0)
    assert.ok(h.join('b', 6))
    assert.equal(h.lobby.racers[0].build,undefined)
  } finally { h.dispose() }
})

for (const tuned of [true, false]) test('authority and rotated browser replica share model but not tune; stock bots and ready guests are resolved before start ('+(tuned?'tuned':'stock')+')', () => {
  const h = new RaceHost(0, () => {}, 19)
  const l = new Link({grid(){},start(){},finish(){},disconnected(){}})
  try {
    const a=tuned?custom(6,'HOST6'):stock(6), b=tuned?custom(6,'GUEST6',2):stock(6)
    assert.ok(h.join('host',1,undefined,'Хозяин',undefined,tuned?[a]:undefined))
    assert.ok(h.join('guest',1,'GUEST','Гость',undefined,tuned?[b]:undefined))
    assert.ok(h.setBots('host',2))
    assert.ok(h.setCommonCar('host',true))
    h.toggle('guest')
    assert.ok(h.changeModel('host',6))
    assert.ok(h.lobby.racers[1].ready)
    const bad = structuredClone(h.lobby)
    bad.racers[2].model = 2
    assert.ok(!validLobby(bad,'guest'))
    const nope = structuredClone(h.lobby)
    nope.racers[2].build = stock(6)
    assert.ok(!validLobby(nope,'guest'))
    assert.equal(h.lobby.courseVersion, networkVersion)
    assert.ok(!validLobby({...h.lobby,courseVersion:16},'guest'))
    assert.ok(validLobby(h.lobby,'guest'))
    h.toggle('host')
    assert.ok(h.game?.runs.length === 4 && h.loading)
    l.receive('r','guest',{type:'start',body:structuredClone(h.lobby)})
    assert.ok(l.s)
    for (const [s,first,second] of [[h.game!,a,b],[l.s!,b,a]] as const) {
      const cars = s.cars.slice(0,s.runs.length)
      assert.equal(cars.length,4)
      assert.ok(cars.every(c => c.build.id === 6))
      assert.deepEqual(cars.map(c=>c.build),[first,second,stock(6),stock(6)])
      assert.deepEqual(cars.map(c=>c.spec),[first,second,stock(6),stock(6)].map(tune))
      assert.equal(new Set(cars.map(c=>c.build.mods)).size,4)
    }
    assert.ok(!h.setCommonCar('host',false))
    assert.ok(!h.changeModel('host',0))
  } finally { l.leave(); l.s?.dispose(); h.dispose() }
})
