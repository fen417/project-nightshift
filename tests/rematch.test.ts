import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { RaceHost, type Notice } from '../shared/host'
import { stock } from '../shared/catalog'
import { idle } from '../shared/physics'
import { packFrame, unpackFrame } from '../shared/raceWire'
import { Link } from '../src/client'
before(async()=>{await R.init()})

test('completed race retains connected DNF seats and transfers host; retired generation cannot load, drive, shift, finish or rewind the next',()=>{
  const notices:Notice[]=[]
  const h=new RaceHost(0,n=>notices.push(structuredClone(n)),42)
  let finished=0,grids=0
  const l=new Link({grid(){grids++},start(){},finish(){finished++},disconnected(){}})
  const tune=stock(6);tune.paint='#fa8800';tune.mods.engine=3
  const tuneB=stock(6);tuneB.paint='#22ff55'
  const firstB=stock(1);firstB.plate='FIRSTB'
  const c=stock(2);c.plate='FIRSTC'
  try{
    assert.ok(h.join('host',6,undefined,'Host',tune,[tune]))
    assert.ok(h.join('guest',1,undefined,'Guest',firstB,[firstB,tuneB]))
    assert.ok(h.join('other',2,undefined,'Other',c,[c]))
    h.setCommonCar('host',true);h.setBots('host',1);h.setPolice('host',true)
    for(const d of ['host','guest','other']) h.toggle(d)
    assert.equal(h.race,1)
    const firstStart=notices.find(n=>n.type==='start')!
    l.receive('room','guest',firstStart)
    const revision=h.lobby.revision
    for(const d of ['host','guest','other'])assert.ok(h.loaded(d,1))
    h.advance(.04)
    const firstFrame=notices.filter(n=>n.type==='frame').at(-1)!
    l.receive('room','guest',firstFrame)
    assert.ok(l.latest)
    // Deterministic completed fixture isolates podium/state transitions.
    h.game!.runs.forEach((r,i)=>{r.done=true;r.position=i+1;r.time=3+i;r.failed=i===1})
    h.advance(.01)
    const end=notices.filter(n=>n.type==='end').at(-1)!
    l.receive('room','guest',end);l.receive('room','guest',end)
    assert.equal(finished,1)
    assert.ok(!l.closed&&h.podiumOpen)
    h.advance(.2)
    assert.equal(notices.filter(n=>n.type==='end').length,1)
    h.leave('host')
    assert.equal(h.lobby.owner,'guest')
    assert.ok(!h.nextRace('host',1))
    assert.ok(!h.nextRace('other',1))
    assert.ok(h.nextRace('guest',1))
    assert.ok(!h.nextRace('guest',1))
    l.receive('room','guest',notices.at(-1)!)
    assert.equal(grids,1)
    assert.equal(l.s,undefined)
    assert.ok(h.lobby.police && h.lobby.commonCar)
    assert.deepEqual(h.lobby.racers.map(d=>d.id),['guest','other','ai-seat-1'])
    assert.deepEqual(h.lobby.racers[0].build,tuneB)
    assert.ok(!h.lobby.racers[0].ready&&!h.lobby.racers[1].ready)
    assert.ok(!h.setReady('guest',{revision,ready:true}))
    h.setCommonCar('guest',false)
    assert.deepEqual(h.lobby.racers[0].build,firstB)
    assert.deepEqual(h.lobby.racers[1].build,c)
    h.setCommonCar('guest',true)
    assert.ok(h.changeModel('guest',6))
    h.toggle('guest');h.toggle('other')
    const next=notices.at(-1)!
    assert.equal(next.type,'start')
    l.receive('room','guest',next)
    assert.equal(h.race,2)
    assert.ok(!h.loaded('guest',1))
    assert.ok(h.loaded('guest',2))
    assert.ok(h.loaded('other',2))
    assert.ok(!h.drive('guest',{...idle,gas:1,seq:99999,sent:1,race:1}))
    assert.ok(!h.pulse('guest',{reset:true,seq:99999,sent:1,race:1}))
    assert.ok(h.drive('guest',{...idle,seq:1,sent:1,race:2}))
    h.advance(.04)
    const frame=notices.filter(n=>n.type==='frame').at(-1)!
    assert.equal(frame.type,'frame')
    if(frame.type==='frame'){
      assert.equal(frame.body.race,2)
      const packed=packFrame(frame.body,h.lobby.racers.map(d=>d.id))!
      assert.equal(unpackFrame(packed,h.lobby.racers.map(d=>d.id))?.race,2)
    }
    l.receive('room','guest',frame)
    const current=l.latest
    l.receive('room','guest',firstFrame)
    l.receive('room','guest',end)
    assert.equal(l.latest,current)
    assert.equal(finished,1)
    assert.ok(!l.closed)
  }finally{l.leave();l.s?.dispose();h.dispose()}
})
