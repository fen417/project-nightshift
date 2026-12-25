// Reproducible 100 Hz authority simulation. No fixture teleportation, no
// modified police controller, no rendered assets/network fetches.
import assert from 'node:assert/strict'
import R from '#rapier'
import {Session} from '../shared/session'
import {events,autopilot} from '../shared/race'
import {distance} from '../shared/roads'
import {idle} from '../shared/physics'
await R.init()
for(const eid of [0,4,6]){
  const s=Session.grid(eid,[{id:'a',model:0,ready:true},{id:'b',model:1,ready:true}],true,0,true)
  s.countdown=0
  let closest=Infinity,first:number|null=null,contact=0,blocks=0,maxPace=0
  try{
    for(let i=0;i<3500;i++){
      s.tick(idle,s.runs.map((r,j)=>autopilot(s.cars[j],r,-1,1.1)))
      const p=s.racePolice!,leader=s.cars[p.leader]
      if(p.units[0].siren&&first===null)first=s.time
      if(p.blockActive)blocks++
      if(leader)for(const u of p.units.slice(0,2))if(u.siren){
        const d=distance(leader,u.car)
        closest=Math.min(closest,d);maxPace=Math.max(maxPace,u.car.groundSpeed)
        if(d<5)contact++
      }
    }
    assert.ok(first!==null && first<15)
    assert.ok(closest<5,'real pursuit reaches current leader')
    assert.ok(blocks>100,'physical cordon deployed during ordinary 35s race')
    assert.equal(s.runs.length,2)
    console.log(JSON.stringify({id:eid,event:events[eid].title,first,closest,contactSeconds:contact/100,blockSeconds:blocks/100,maxPace,progress:s.runs.map(r=>r.progress)}))
  }finally{s.dispose()}
}
