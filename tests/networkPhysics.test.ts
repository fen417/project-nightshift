import test from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { netProbe, offlineSteer, startProbe } from '../scripts/qa-network-physics'
import { RaceHost } from '../shared/host'
import { idle } from '../shared/physics'
import { packAxes } from '../shared/inputsWire'
import type { Snapshot } from '../shared/network'
import { packFrame, unpackFrame } from '../shared/raceWire'
import { validFrame } from '../src/multiplayer/validation'

await R.init()

test('N01/N04: two seats recover one authoritative impact through a 530 ms binary blackout', () => {
  const d = netProbe('rear', 230, 530)
  assert.ok(d.wear > 0.1 && d.worstWear < 0.002, JSON.stringify(d))
  assert.ok(d.clientHit > 0.4 && d.authorityHit > 0.4)
  assert.equal(d.peaks, 1)
  assert.equal(d.hostHits, 1)
  assert.equal(d.clientHits, d.hostHits)
  assert.equal(d.localSolver, 0)
  assert.equal(d.resets, 0)
  assert.ok(d.overlap < 0.45)
  assert.ok(Math.max(d.localStep, d.remoteStep) <= 1.2)
})

test('N02: 216 km/h missing eight consecutive snapshots causes no 21 m jump or phantom tow', () => {
  const d = netProbe('burst', 80, 360)
  assert.equal(d.resets, 0)
  assert.ok(d.remoteStep > 0.5 && d.remoteStep <= 1.2, JSON.stringify(d))
  assert.ok(d.frozen < 20, 'rebuffer must converge')
  const normal=netProbe('burst',80,0)
  assert.ok(Math.abs(d.remoteTail-normal.remoteTail)<.2,'within 20cm of normal playout after 700ms')
})

test('N03: 260 ms steering pulse at 126 km/h stays within 20% of offline through 140 ms RTT', () => {
  const ref = offlineSteer()
  assert.ok(ref > 0.03)
  for (const rtt of [40, 140]) {
    const d = netProbe('steer', rtt)
    assert.ok(Math.abs(d.yaw250 / ref - 1) <= 0.2, JSON.stringify({ref,...d}))
    assert.ok(Math.abs(d.yawAfter) < 0.02)
  }
})

test('N04: countdown ages commands; a stale throttle cannot launch a car', () => {
  assert.ok(startProbe(false).moved < 0.05)
  assert.ok(startProbe(true).speed > 0.5)
})

test('short steering is consumed once after packet coalescing; malformed samples, damage and prop data fail closed', () => {
  let f!: Snapshot
  const h = new RaceHost(0,n=>{if(n.type==='frame')f=n.body},0)
  const ids=['one','two']
  try {
    ids.forEach(id=>h.join(id,6))
    h.setPolice('one',true)
    ids.forEach(id=>h.toggle(id))
    ids.forEach(id=>h.loaded(id))
    const s = h.game!
    s.countdown=0
    const seen:number[] = []
    const tick=s.tick.bind(s)
    s.tick=(input,network)=>{
      seen.push(network![0].steer)
      tick(input,network)
    }
    const off=packAxes(idle), on=packAxes({...idle,steer:1})
    const packet={...idle,seq:1,sent:10,sampleTick:4,samples:[off,on,on,off]}
    assert.ok(h.drive('one',packet))
    assert.ok(!h.drive('one',{...packet,seq:2}))
    assert.ok(!h.drive('one',{...packet,seq:2,sampleTick:5,samples:[-1,off]}))
    h.advance(.04)
    assert.ok(h.drive('one',{...packet,seq:3,sampleTick:5,samples:[off,on,on,off,off]}))
    h.advance(.04)
    assert.deepEqual(seen,[0,1,1,0,0,0,0,0])
    f.debris=[{id:0,broken:1,vx:2,vz:-3}]
    assert.deepEqual(unpackFrame(packFrame(f,ids)!,ids),f)
    assert.ok(validFrame(f,ids,s.run!.gates.length,undefined,undefined,s.raceScenery!.objects.length))
    assert.ok(!validFrame(f,ids,s.run!.gates.length,undefined,undefined,0))
    f.debris[0].id=2
    assert.equal(packFrame(f,ids),undefined)
    assert.ok(!validFrame(f,ids,s.run!.gates.length))
    delete f.debris
    for (const wear of [[0,0,0,2],[0,0,0,NaN],[0,0]]) {
      f.states[0].wear=wear
      assert.equal(packFrame(f,ids),undefined)
      assert.ok(!validFrame(f,ids,s.run!.gates.length))
    }
  } finally {h.dispose()}
})

for (const shift of [false,true]) test('250ms stall sends all fresh samples, including a short tap; early reliable shift: '+shift, async () => {
  const {Link} = await import('../src/client')
  const h=new RaceHost(0,()=>{},0)
  const sent: number[] = []
  const link=new Link({start(){},finish(){},grid(){},disconnected(){}},()=>1000)
  try {
    for(const id of ['one','two']) h.join(id,0)
    for(const id of ['one','two']) h.toggle(id)
    for(const id of ['one','two']) h.loaded(id)
    const s=h.game!
    s.countdown=0
    // No snapshot is needed to send commands; only the host steps this grid.
    Object.assign(link,{s,connection:{drive:(d:Parameters<typeof h.drive>[1])=>{
      assert.ok(h.drive('one',d))
      sent.push((d as {sampleTick:number}).sampleTick)
    },close(){}}})
    const gas:number[]=[]
    const tick=s.tick.bind(s)
    s.tick=(input,network)=>{gas.push(network![0].gas);tick(input,network)}
    for(let i=0;i<25;i++) link.predict({...idle,gas:i<3?1:i===3?.5:0,shift:shift && !i ? 1 : 0},i===24)
    assert.deepEqual(sent,shift?[1,25]:[25])
    for(let i=0;i<5;i++) h.advance(.05)
    assert.ok(Math.abs(gas.reduce((n,v)=>n+v,0)*10-35)<.02)
    assert.deepEqual(gas.slice(0,3),[1,1,1])
    assert.ok(gas.slice(4).every(v=>v===0))
  } finally {link.leave();h.dispose()}
})

test('authoritative wear at the confirmed frame converges across every zone and both seats',()=>{
  for(const kind of ['rear','traffic','police','wall'] as const){
    const d=netProbe(kind,230,530)
    assert.ok(d.authorityHit>.3 && d.clientHit>.3,JSON.stringify(d))
    assert.ok(d.confirmedWearFrames>20 && d.confirmedWearError<=.5/255+1e-9,JSON.stringify(d))
    assert.equal(d.resets,0)
  }
})
