// Drive each new route with the same fixed-step car physics and controls as the game.
// This is a local simulation acceptance pass, not a GPU or WAN benchmark.
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { stock } from '../shared/catalog'
import { events, autopilot } from '../shared/race'
import { Tape } from '../src/replay/tape'
import { Session } from '../shared/session'
import { raceDriver } from './raceDriver'
import { idle } from '../shared/physics'
import { venues } from '../shared/network'
await R.init()
let failed = 0
const gridOnly = process.argv.includes('--grid')
const lossOnly = process.argv.includes('--loss')
const idArg = process.argv[2] && !gridOnly && !lossOnly ? Number(process.argv[2]) : undefined
for (const [id,event] of events.entries()) {
  if (gridOnly || !event.lumen || (idArg !== undefined && idArg !== id)) continue
  const s = new Session(stock(6), 'Balanced', 5, event, false, undefined, {difficulty:0,finishField:true})
  try {
    if(lossOnly){
      for(let i=0;i<36000&&!s.run!.done;i++){
        const input=autopilot(s.player,s.run!,3,['sprint','circuit'].includes(event.kind) ? .65 : .47)
        if(event.kind==='drag'){input.gas=1;input.shift=0}
        s.tick(input)
      }
      const r=s.run!
      console.log(JSON.stringify({id,lossCheck:true,done:r.done,failed:r.failed,position:r.position,time:r.time}))
      assert.ok(r.done && (r.failed || r.position>1) && !r.resets,event.title)
      continue
    }
    const tape = new Tape(s)
    for (let i=0;i<Math.max(21000,event.length*11)&&s.runs.some(r=>!r.done);i++){
      const active = !s.run!.done
      const input = active ? raceDriver(s.player,s.run!,i,1.065) : idle
      s.tick(input)
      if (active) tape.record(s,input)
    }
    const field = s.runs.map(r=>({gates:r.gate + '/' + r.gates.length,done:r.done,failed:r.failed,
      position:r.position,seconds:+r.time.toFixed(2),resets:r.resets,hits:r.hits,score:Math.round(r.score)}))
    const playback=new Session(stock(6),'Balanced',5,event,false,undefined,{difficulty:0})
    try {
      tape.read(tape.end,playback)
      assert.ok(tape.size>25 && Math.abs(playback.run!.progress-s.run!.progress)<1)
      const finish=playback.run!.progress
      tape.read(tape.end/2,playback)
      assert.ok(playback.run!.progress>0 && playback.run!.progress<finish)
    } finally { playback.dispose() }
    console.log(JSON.stringify({id,name:event.title,length:Math.round(event.length),online:venues.includes(id),field}))
    if (s.runs.some(r=>!r.done||r.failed||r.gate!==r.gates.length)) failed++
  } finally {s.dispose()}
}
assert.equal(failed,0,'All starters must cross all mandatory gates and finish.')

// Same authoritative six-seat grid used by the online host (four independently
// driven input streams and two native bots); this intentionally uses no sockets.
if (idArg === undefined && !lossOnly)
  for (const id of venues.filter(i => events[i].lumen)) {
    const drivers = [3,1,0,2,1,0].map((model,i)=>({id:(i<4?'human-':'ai-seat-')+i,model,bot:i>=4,ready:true}))
    const s = Session.grid(id,drivers,true)
    try {
      const spacing = Math.min(...s.cars.flatMap((a,i)=>s.cars.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.z-b.z))))
      assert.ok(spacing>=5,'non-overlapping paired start rows')
      const overtakes = new Set<string>()
      for (let i=0;i<25000 && s.runs.some(r=>!r.done);i++){
        const positions = s.runs.map(r=>r.position)
        s.tick(idle, s.runs.map((r,j)=>j>=4||r.done||s.countdown>0 ? idle : raceDriver(s.cars[j],r,i,1.02+j*.025)))
        if(s.time>4)
          for(let a=0;a<6;a++) for(let b=a+1;b<6;b++){
            if((positions[a]<positions[b]) !== (s.runs[a].position<s.runs[b].position))
              overtakes.add(a+'-'+b)
          }
      }
      console.log(JSON.stringify({id,grid:'4 inputs + 2 authoritative bots',spacing:+spacing.toFixed(2),pairsChangingOrder:overtakes.size,
        field:s.runs.map(r=>({gates:r.gate,position:r.position,time:+r.time.toFixed(2),resets:r.resets,hits:r.hits}))}))
      assert.ok(s.runs.every(r=>r.done && !r.failed && !r.resets && r.gate===r.gates.length))
      assert.deepEqual(s.runs.map(r=>r.position).sort(),[1,2,3,4,5,6])
      assert.ok(overtakes.size>0,'at least one pair of cars changed race order after the launch')
    } finally {s.dispose()}
  }
