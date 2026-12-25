// Real localhost dedicated server and two SDK/Link clients; two full races
// through ordinary inputs, no room replacement, forced position or manual podium.
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { Link } from '../src/client.ts'
import { stock } from '../shared/catalog.ts'
import { autopilot } from '../shared/race.ts'
const probe=createServer()
await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve))
const port=probe.address().port
await new Promise(resolve=>probe.close(resolve))
process.env.HOST='127.0.0.1';process.env.PORT=String(port);delete process.env.DATABASE_URL
const {server}=await import('../server/index.ts')
const address='ws://127.0.0.1:'+port, seats=[], errors=[]
const until=async(f,ms=8000)=>{
  const deadline=Date.now()+ms
  while(!f()){
    assert.deepEqual(errors,[])
    assert.ok(Date.now()<deadline,'timeout '+f)
    await sleep(20)
  }
}
const make=i=>{
  const seat={i,starts:[],ends:[],grid:null,room:'',timer:undefined,link:null}
  seat.link=new Link({
    grid(code,g){seat.room=code;seat.grid=g},
    start(s){seat.starts.push(s)},
    finish(rows){seat.ends.push(rows);clearInterval(seat.timer)},
    disconnected(why){errors.push(why||'disconnected')},
  })
  seats.push(seat)
  return seat
}
const tunes=[stock(6),stock(6)]
tunes[0].paint='#ff0088';tunes[0].mods.engine=3;tunes[0].plate='HOST6'
tunes[1].paint='#11cc55';tunes[1].mods.engine=2;tunes[1].plate='GUEST6'
const drive=seat=>{
  let previous=performance.now(),acc=0
  seat.timer=setInterval(()=>{
    const now=performance.now(),s=seat.link.s
    acc+=Math.min(.12,(now-previous)*.001);previous=now
    while(acc>=.01){
      if(s&&!seat.link.loading&&!s.run.done)seat.link.predict(autopilot(s.player,s.run,seat.i,1.04))
      acc-=.01
    }
  },9)
}
try{
  const host=make(0),guest=make(1)
  await host.link.connect({server:address,code:'',event:0,model:1,garage:[tunes[0]],name:'Хост'})
  await until(()=>host.room)
  const code=host.room
  await guest.link.connect({server:address,code,event:0,model:7,garage:[tunes[1]],name:'Гость'})
  await until(()=>guest.grid?.racers.length===2&&host.grid?.racers.length===2)
  const ids=seats.map(s=>s.link.self)
  host.link.setBots(1);host.link.setCommonCar(true);host.link.setPolice(true);host.link.changeModel(6)
  await until(()=>seats.every(s=>s.grid.commonCar&&s.grid.police&&s.grid.racers.length===3&&s.grid.racers.every(d=>d.model===6)))
  const assertLobby=()=>{
    for(const s of seats){
      assert.equal(s.room,code)
      assert.deepEqual(s.grid.racers.slice(0,2).map(d=>d.id),ids)
      assert.ok(s.grid.commonCar&&s.grid.police&&s.grid.event===0)
      assert.deepEqual(s.grid.racers.map(d=>d.build),[...tunes,undefined])
      assert.ok(s.grid.racers.slice(0,2).every(d=>!d.ready))
      assert.ok(!s.link.closed)
    }
  }
  assertLobby()
  let oldFrame
  const autoOnly=process.env.NS_REMATCH_AUTO_ONLY==='1'
  for(let race=1;race<=(autoOnly?1:2);race++){
    for(const s of seats)s.link.ready()
    await until(()=>seats.every(s=>s.starts.length===race&&s.link.loading))
    await until(()=>seats.every(s=>s.link.latest?.race===race&&s.link.latest.loading&&s.link.latest.loaded===0))
    if(oldFrame){
      const current=guest.link.latest
      guest.link.receive(code,ids[1],{type:'frame',body:oldFrame})
      assert.equal(guest.link.latest,current)
    }
    assert.deepEqual(seats.map(s=>s.link.s.player.build),tunes)
    for(const s of seats){s.link.loaded();drive(s)}
    await until(()=>seats.every(s=>!s.link.loading))
    await until(()=>seats.every(s=>s.ends.length===race),210000)
    assert.deepEqual(host.ends[race-1],guest.ends[race-1])
    assert.ok(host.ends[race-1].some(r=>!r.failed))
    oldFrame=structuredClone(guest.link.latest)
    assert.equal(oldFrame.race,race)
    console.log('Finished round',race,'room',code,JSON.stringify(host.ends[race-1]))
    assert.ok(seats.every(s=>!s.link.closed))
    if(autoOnly){
      // No client requests the next race: the room clock itself must reopen it.
      await until(()=>seats.every(s=>!s.link.s),27000)
      assertLobby()
      console.log('Automatic return in the same room after the result timer verified.')
    } else if(race===1){
      guest.link.nextRace()
      await sleep(100)
      assert.ok(guest.link.s,'guest cannot move room')
      host.link.nextRace()
      await until(()=>seats.every(s=>!s.link.s))
      assertLobby()
      assert.equal(host.grid.race,1)
      assert.equal(guest.grid.race,1)
      console.log('Same room, ready reset, current tunes and settings preserved.')
    }
  }
  assert.deepEqual(errors,[])
  console.log(autoOnly?'Real Colyseus automatic rematch verified.':'Two full real Colyseus races in the same persistent room, exact single result per attempt.')
}finally{
  for(const s of seats){clearInterval(s.timer);s.link.leave();s.link.s?.dispose()}
  await server.gracefullyShutdown(false)
}
