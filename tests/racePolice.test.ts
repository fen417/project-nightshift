import test from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { Session } from '../shared/session'
import { stock } from '../shared/catalog'
import { events } from '../shared/race'
import { idle } from '../shared/physics'
import { distance } from '../shared/roads'
import { racePoliceEligible, racePolicePlan } from '../shared/police/racePolice'
import { RaceHost, type Notice } from '../shared/host'
import { packFrame, unpackFrame } from '../shared/raceWire'
import { Link } from '../src/client'
import { validFrame } from '../src/multiplayer/validation'
import type { Snapshot } from '../shared/network'

const seed = 26
const selected = racePolicePlan(events[0], seed)!
const stage = (s: Session) => {
  s.countdown = 0
  s.time = selected.at + 0.2
  for (let i = 0; i < s.runs.length; i++) {
    const r = s.runs[i], c = s.cars[i], progress = 260 + i * 26
    const p = r.route.at(r.event.start + progress, i % 2 ? -2.1 : 2.1)
    c.reset(p)
    c.speed = 22
    c.body.setLinvel({ x: Math.sin(p.yaw) * 22, y: 0, z: Math.cos(p.yaw) * 22 }, true)
    for (const tyre of c.tires) tyre.speed = 22
    r.progress = progress
    r.gate = r.gates.filter(g => g < progress).length
    r.last = r.gates[r.gate - 1] ?? 0
  }
}

test('one bounded seeded incident roll; police never enter drift, drag or score disciplines', () => {
  let accepted = 0
  for (let i = 0; i < 4096; i++) {
    const a = racePolicePlan(events[0], i)
    assert.deepEqual(a, racePolicePlan(events[0], i))
    if (a) {
      accepted++
      assert.ok(a.at >= 12 && a.at < 22)
    }
  }
  assert.ok(accepted > 950 && accepted < 1200, 'moderate 26% incidence: ' + accepted)
  for (const e of events) {
    if (['drag', 'drift', 'trap', 'time', 'checkpoint'].includes(e.kind) || e.crown || e.fork?.narrow) {
      assert.ok(!racePoliceEligible(e))
      assert.equal(racePolicePlan(e, seed), undefined)
    }
  }
  assert.ok(racePoliceEligible(events[7]), 'ordinary knockout')
  assert.ok(racePoliceEligible(events[11]), 'ordinary duel')
})

test('actual local car field dispatches a physical cruiser and clears incident on classification', async () => {
  await R.init()
  const local = new Session(stock(), 'Balanced', 0, events[0], false, undefined, { racePoliceSeed: seed })
  const missed = new Session(stock(), 'Balanced', 0, events[0], false, undefined, { racePoliceSeed: 0 })
  try {
    assert.ok(local.racePolice)
    assert.equal(missed.racePolice, undefined)
    assert.equal(local.racePolice!.units.length, 4)
    assert.ok(local.racePolice!.cars.every(c => !c.body.isEnabled()))
    const entrants = local.runs.length
    stage(local)
    local.tick({ ...idle, gas: 1 })
    const unit = local.racePolice!.units[0]
    assert.ok(unit.siren && unit.car.body.isEnabled(), 'authority dispatch')
    const first = {x:unit.car.x, z:unit.car.z, yaw:unit.car.yaw}
    assert.ok(local.cars.slice(0, entrants).every(c => distance(c, unit.car) > 12))
    for (let i = 0; i < 80; i++) local.tick({ ...idle, gas: 1 })
    assert.ok(distance(unit.car, first) > 8, 'actual dynamic pursuit movement')
    assert.ok(unit.siren)
    assert.equal(local.runs.length, entrants)
    local.run!.done = true
    local.tick(idle)
    assert.ok(local.racePolice!.cars.every(c => !c.body.isEnabled()))
    assert.equal(local.racePolice!.active, false)
  } finally { local.dispose(); missed.dispose() }
})

test('authority roll and fixed cruiser snapshots are shared by host/guest, binary and ordered', async () => {
  await R.init()
  let now = 0, frame: Snapshot | undefined
  const ids = ['police-host', 'police-guest']
  const links = ids.map(() => new Link({start(){},grid(){},finish(){},disconnected(){assert.fail('disconnected')}}, () => now))
  const h = new RaceHost(0, (n: Notice) => {
    if(n.type==='frame') frame=n.body
    const roster=h.lobby.racers.map(d=>d.id)
    for(const [i,link] of links.entries()) {
      const notice = n.type==='frame' && !n.body.loading && i
        ? {type:'frame' as const,body:unpackFrame(packFrame(n.body, roster)!, roster)!}
        : structuredClone(n)
      link.receive('road-race',ids[i],notice)
    }
  }, seed)
  try {
    ids.forEach((id,i)=>assert.ok(h.join(id,i)))
    assert.ok(h.setPolice(ids[0],true))
    ids.forEach(id=>h.toggle(id))
    assert.equal(h.lobby.police, true)
    assert.ok(h.game?.racePolice)
    assert.ok(links.every(l=>l.s?.racePolice?.player===l.s?.player))
    ids.forEach(id=>h.loaded(id))
    const auth=h.game!
    stage(auth)
    for(let i=0;i<24;i++){
      now += 40
      ids.forEach(id=>h.drive(id,{...idle,gas:1,seq:i,sent:now}))
      h.advance(.04)
      links.forEach(l=>l.predict({...idle,gas:1}))
    }
    assert.ok(frame?.police?.[0].enabled)
    assert.equal(frame!.states.length,ids.length)
    for(const l of links){
      assert.ok(l.s?.racePolice?.active)
      assert.equal(l.s!.racePolice!.cars[0].body.collider(0).collisionGroups(),0)
      assert.ok(distance(l.s!.racePolice!.cars[0],frame!.police![0])<4)
      assert.deepEqual(l.latest?.police,frame!.police)
    }
    const roster=h.lobby.racers.map(d=>d.id), models=auth.racePolice!.cars.map(c=>c.build.id)
    const civil=auth.street?.cars.map(c=>c.build.id)??[]
    assert.ok(validFrame(frame!,roster,auth.run!.gates.length,civil,models))
    assert.ok(!validFrame({...frame!,police:undefined},roster,auth.run!.gates.length,civil,models))
    const bad=structuredClone(frame!)
    bad.police![0].model=99
    assert.ok(!validFrame(bad,roster,auth.run!.gates.length,civil,models))
    const wire=packFrame(frame!,roster)!, smaller=packFrame({...frame!,police:undefined},roster)!
    assert.equal(wire.byteLength-smaller.byteLength,4*58)
    assert.deepEqual(unpackFrame(wire,roster)?.police,frame!.police)
    // Final frame carries disabled police, not lingering sirens after result.
    auth.runs.forEach(r=>r.done=true)
    now+=40
    h.advance(.04)
    assert.ok(frame!.police!.every(c=>!c.enabled))
    assert.ok(auth.racePolice!.cars.every(c=>!c.body.isEnabled()))
    assert.ok(links.every(l=>!l.s?.racePolice?.active))
  } finally {
    links.forEach(l=>{l.leave();l.s?.dispose()})
    h.dispose()
  }
})

test('lobby option is owner-only and opt-in, resets readiness and selects a guaranteed early incident', async () => {
  await R.init()
  const host = new RaceHost(0, () => {}, 0) // Seed 0 misses the local probability roll.
  try {
    host.join('a', 0); host.join('b', 1)
    assert.equal(host.lobby.police, undefined)
    host.toggle('b')
    assert.equal(host.setPolice('b',true),false)
    assert.equal(host.setPolice('a','true'),false)
    assert.equal(host.lobby.racers[1].ready,true)
    assert.ok(host.setPolice('a',true))
    assert.ok(host.lobby.racers.every(r=>!r.ready))
    assert.equal(host.lobby.police,true)
    host.toggle('b')
    assert.ok(host.setPolice('a',true)) // No-op must not reset readiness.
    assert.ok(host.lobby.racers[1].ready)
    assert.ok(host.setEvent('a',9)) // Narrow fork: no police setting.
    assert.equal(host.lobby.police,undefined)
    assert.equal(host.setPolice('a',true),false)
    assert.ok(host.setEvent('a',0))
    assert.ok(host.setPolice('a',true))
    host.toggle('a');host.toggle('b')
    assert.ok(host.game?.racePolice)
    assert.equal(host.setPolice('a',false),false)
    const plan=racePolicePlan(events[0],0,true)!
    assert.ok(plan.at>=3.5 && plan.at<7.5)
    assert.equal(racePolicePlan(events[0],0),undefined)
    host.loaded('a');host.loaded('b')
    const s=host.game!
    s.countdown=0;s.time=plan.at
    host.advance(.04)
    assert.ok(s.racePolice!.active,'opted-in incident spawns even while the field is slow')
  } finally { host.dispose() }
  const clean=new RaceHost(0,()=>{},seed)
  try {
    clean.join('a',0);clean.join('b',1);clean.toggle('a');clean.toggle('b')
    assert.equal(clean.game?.racePolice,undefined,'online default always clean')
  } finally { clean.dispose() }
})

test('every eligible authored route supports a guaranteed safe early dispatch at a stationary grid', async () => {
  await R.init()
  for(const [id,event] of events.entries()){
    if(!racePoliceEligible(event))continue
    const s=Session.grid(id,[{id:'a',model:0,ready:true},{id:'b',model:1,ready:true}],true,0,true)
    try {
      const p=racePolicePlan(event,0,true)!
      s.racePolice!.before(p.at+.01,0,s.runs,s.cars)
      assert.ok(s.racePolice!.active,'early dispatch on '+event.title)
      const cruiser=s.racePolice!.units[0].car
      assert.ok(s.cars.slice(0,2).every(c=>distance(c,cruiser)>=16))
    } finally { s.dispose() }
  }
})

const stageProgress=(s:Session,progress:number,clock:number)=>{
  s.countdown=0;s.time=clock
  for(let i=0;i<s.runs.length;i++){
    const r=s.runs[i],c=s.cars[i],at=progress+i*25
    const p=r.route.at(r.event.start+at,i%2?2:-2)
    c.reset(p);c.speed=27
    c.body.setLinvel({x:Math.sin(p.yaw)*27,y:0,z:Math.cos(p.yaw)*27},true)
    for(const tyre of c.tires)tyre.speed=27
    r.progress=at;r.gate=r.gates.filter(g=>g<at).length;r.last=r.gates[r.gate-1]??0
  }
}
test('race-only elite intercept, leader swaps and passable physical cordon on sprint and circuit',async()=>{
  await R.init()
  for(const [event,progress] of [[0,140],[4,460]]){
    const s=Session.grid(event,[{id:'a',model:0,ready:true},{id:'b',model:1,ready:true}],true,0,true)
    try{
      const p=s.racePolice!,clock=racePolicePlan(events[event],0,true)!.at+9
      stageProgress(s,progress,clock)
      p.before(clock,0,s.runs,s.cars)
      assert.equal(p.leader,1)
      assert.ok(p.units[0].siren)
      assert.ok(p.units[0].spec.pace>45)
      assert.ok(s.cars.slice(0,2).every(c=>distance(c,p.units[0].car)>20))
      assert.ok(p.blockActive && p.block,events[event].title+' cordon')
      const q=p.block
      assert.equal(p.units.slice(2).filter(u=>u.duty==='block').length,2)
      const lateral=(c:{x:number,z:number})=>(c.x-q.point.x)*Math.cos(q.point.yaw)-(c.z-q.point.z)*Math.sin(q.point.yaw)
      for(const u of p.units.slice(2)){
        assert.equal(u.car.body.bodyType(),R.RigidBodyType.Dynamic)
        assert.notEqual(u.car.body.collider(0).collisionGroups(),0)
        assert.ok(s.cars.slice(0,2).every(c=>distance(c,u.car)>118))
        assert.ok(Math.abs(lateral(u.car))>4.4,'unobstructed central lane')
      }
      p.before(clock+.5,0,s.runs,s.cars)
      assert.ok(p.units[1].siren)
      s.runs[0].progress=s.runs[1].progress+25
      p.before(clock+.51,0,s.runs,s.cars)
      assert.equal(p.leader,0,'leader swap does not retain stale victim')
      // The actual stationary cruiser is in the authoritative Rapier world.
      // Approach the blocked side; classification remains two entrants.
      const car=s.cars[0],wall=p.units[2].car,yaw=q.point.yaw
      car.reset({x:wall.x-Math.sin(yaw)*8,z:wall.z-Math.cos(yaw)*8,yaw})
      car.speed=24;car.body.setLinvel({x:Math.sin(yaw)*24,y:0,z:Math.cos(yaw)*24},true)
      for(const tyre of car.tires)tyre.speed=24
      let impact=0
      for(let i=0;i<70;i++){s.tick(idle,[{...idle,gas:1},idle]);impact=Math.max(impact,car.impact)}
      assert.ok(impact>.08,'physical blockade contact '+impact)
      assert.equal(s.runs.length,2)
    }finally{s.dispose()}
  }
})

test('roadblock slots travel authoritatively to host and guest with no extra race entrants',async()=>{
  await R.init()
  let wall:Snapshot|undefined,now=0
  const ids=['leader','guest']
  const links=ids.map(()=>new Link({start(){},grid(){},finish(){},disconnected(){assert.fail('disconnected')}},()=>now))
  const h=new RaceHost(0,n=>{
    if(n.type==='frame'&&n.body.police?.[2].enabled)wall=n.body
    const roster=h.lobby.racers.map(d=>d.id)
    for(const [i,link] of links.entries()){
      const n2=n.type==='frame'&&!n.body.loading&&i?{type:'frame' as const,body:unpackFrame(packFrame(n.body,roster)!,roster)!}:structuredClone(n)
      link.receive('cordon-test',ids[i],n2)
    }
  },0)
  try{
    ids.forEach((id,i)=>h.join(id,i));assert.ok(h.setPolice(ids[0],true));ids.forEach(id=>h.toggle(id));ids.forEach(id=>h.loaded(id))
    const auth=h.game!,clock=racePolicePlan(events[0],0,true)!.at+9
    stageProgress(auth,140,clock)
    for(let i=0;i<24;i++){
      now+=40;ids.forEach(id=>h.drive(id,{...idle,gas:1,seq:i,sent:now}));h.advance(.04)
      links.forEach(l=>l.predict({...idle,gas:1}))
    }
    assert.ok(wall?.police?.[2].enabled && wall.police[3].enabled)
    assert.equal(wall.states.length,2)
    for(const l of links){
      const p=l.s!.racePolice!
      assert.ok(p.blockActive && p.block)
      assert.equal(p.units[2].duty,'block')
      assert.equal(p.units[3].duty,'block')
      assert.equal(p.units[2].car.body.collider(0).collisionGroups(),0)
      assert.ok(distance(p.units[2].car,wall!.police![2])<4)
    }
  }finally{links.forEach(l=>{l.leave();l.s?.dispose()});h.dispose()}
})
