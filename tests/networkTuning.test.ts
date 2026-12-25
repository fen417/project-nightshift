import assert from 'node:assert/strict'
import test, {before} from 'node:test'
import R from '#rapier'
import { models, stock, tune } from '../shared/catalog'
import { raceBuild, validRaceBuild } from '../shared/buildCodec'
import { RaceHost } from '../shared/host'
import { Session } from '../shared/session'
import { validLobby } from '../src/multiplayer/validation'
before(async()=>{await R.init()})
const custom = () => {
  const b=stock(6)
  b.paint='#ff0088'; b.accent='#00bbaa'; b.plate='NEON32'; b.neon=4; b.aero=2
  b.mods.engine=3; b.mods.turbo=2; b.mods.tires=3; b.ratio=1.04
  b.layers=[{motif:2,color:'#f0f2e6',slide:1,rise:0,size:2,angle:-1}]
  return b
}
test('free workshop payload is bounded to real model settings and pristine wear',()=>{
  const b=custom()
  assert.ok(validRaceBuild(b,6))
  for(const invalid of [
    {...b,id:0}, {...b,mods:{...b.mods,engine:99}}, {...b,service:'taxi'},
    {...b,wear:[1,0,0,0]}, {...b,gearing:b.gearing.map(()=>9)}, {...b,paint:'<script>'},
    {...b,layers:Array(13).fill(b.layers![0])}, {...b,hp:9999}
  ]) assert.ok(!validRaceBuild(invalid,6))
  const copy=raceBuild(b,6)!
  assert.deepEqual(copy,b)
  copy.mods.engine=0
  assert.equal(b.mods.engine,3)
})
test('authority and all rotated replicas construct the exact selected tuned model; changes preserve readiness',()=>{
  const h=new RaceHost(0,()=>{},1)
  let replica:Session|undefined
  try{
    const b=custom()
    assert.ok(h.join('a',6,undefined,'Ночной',b))
    assert.ok(h.join('b',1,undefined,'Друг'))
    assert.ok(validLobby(h.lobby,'a'))
    assert.deepEqual(h.lobby.racers[0].build,b)
    const revision=h.lobby.revision
    h.toggle('b')
    assert.ok(h.changeModel('a',{model:6,build:b,plate:b.plate}))
    assert.equal(h.lobby.revision,revision)
    const changed=custom(); changed.mods.engine=2
    assert.ok(h.changeModel('a',{model:6,build:changed}))
    assert.deepEqual(h.lobby.racers.map(d=>d.ready),[false,true])
    assert.ok(!h.changeModel('b',{model:6,build:{...b,mods:{...b.mods,weight:99}}}))
    assert.ok(!h.changeModel('b',{id:'a',model:6,build:b}))
    assert.ok(h.changeModel('a',{model:1}))
    assert.equal(h.lobby.racers[0].build,undefined)
    assert.ok(h.changeModel('a',{model:6,build:b}))
    h.toggle('a')
    assert.ok(h.game)
    replica=Session.grid(0,structuredClone(h.lobby.racers))
    assert.deepEqual(h.game!.player.build,b)
    assert.deepEqual(replica.player.build,b)
    assert.deepEqual(h.game!.player.spec,tune(b))
    assert.deepEqual(replica.player.spec,tune(b))
    assert.deepEqual(h.game!.cars[1].spec,tune(stock(1)))
    assert.ok(h.game!.player.spec.hp > models[6].hp)
  }finally{replica?.dispose();h.dispose()}
})
