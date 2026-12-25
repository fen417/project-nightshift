// Run in either tree with node --import tsx scripts/qa-network-physics.ts.
// Physics time is deterministic. Packet timings use a virtual clock in milliseconds.
import R from '#rapier'
import { pathToFileURL } from 'node:url'
import { RaceHost } from '../shared/host'
import { Link } from '../src/client'
import { idle, type Car } from '../shared/physics'
import { Session } from '../shared/session'
import { angle, distance, roads, type Pose } from '../shared/roads'
import { edge } from '../shared/curbs'
import { racePolicePlan } from '../shared/police/racePolice'
import { events } from '../shared/race'
import { packFrame, unpackFrame } from '../shared/raceWire'
import type { Command, Snapshot } from '../shared/network'
import assert from 'node:assert/strict'

const roster = ['rear', 'front']
const place = (c: Car, p: Pose, speed: number) => {
  c.reset(p)
  c.speed = speed
  c.body.setLinvel({ x: speed * Math.sin(c.yaw), y: 0, z: speed * Math.cos(c.yaw) }, true)
  for (const tire of c.tires) tire.speed = speed
}
const p95 = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length * 0.95)]
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export function offlineSteer() {
  const grid=Session.grid(0,roster.map(id=>({id,model:6,ready:true})))
  const world=grid.world
  try {
    const car=grid.player
    place(car,roads[14].at(1020),35)
    let yaw=0
    for (let i=0;i<105;i++) {
      if(i===80)yaw=car.yaw
      car.before({...idle,steer:i>=80?.4:0},grid.weather.wet)
      world.step()
      car.after()
    }
    return angle(car.yaw-yaw)
  } finally {grid.dispose()}
}
export function startProbe(keepSending: boolean) {
  const h = new RaceHost(0, () => {}, 0)
  try {
    for (const id of roster) h.join(id, 6)
    for (const id of roster) h.toggle(id)
    for (const id of roster) h.loaded(id)
    const c = h.game!.player, origin = { x:c.x, z:c.z, yaw:c.yaw }
    for (let i=0;i<115;i++) {
      if (!i || keepSending) h.drive(roster[0], {...idle,seq:i,sent:i*40,gas:1})
      h.advance(0.04)
    }
    return { speed:c.speed, moved:distance(c, origin) }
  } finally { h.dispose() }
}

export type Scenario = 'rear' | 'traffic' | 'police' | 'wall' | 'burst' | 'steer'
export function netProbe(kind: Scenario, rtt: number, loss = 0) {
  let ms = 0
  const up: { at: number, id: string, data: Command }[] = []
  const down: { at: number, frame: Snapshot, wear: number[][] }[] = []
  let confirmedWearError=0, confirmedWearFrames=0
  const links = roster.map(id => {
    const l = new Link({ start() {}, grid() {}, finish() {}, disconnected() { assert.fail('unexpected disconnect') } }, () => ms+1000)
    // Same production input sampling and command echo on both ends, no DOM.
    Object.assign(l,{connection:{drive(data: Command){up.push({at:ms+rtt/2,id,data})},close(){}}})
    return l
  })
  const host = new RaceHost(0, n => {
    if (n.type !== 'frame') return links.forEach((l,i)=>l.receive('test',roster[i],n))
    if (loss && (kind==='burst' ? ms>600 && ms<600+loss : ms>=200 && ms<200+loss)) return
    const frame = unpackFrame(packFrame(n.body, roster)!,roster)!
    assert.ok(frame)
    down.push({ at:ms+rtt/2, frame, wear:host.game!.cars.slice(0,roster.length).map(c=>[...c.build.wear]) })
  },0)
  try {
    for (const id of roster) host.join(id,6)
    if (kind==='police') assert.ok(host.setPolice(roster[0],true))
    for (const id of roster) host.toggle(id)
    for (const id of roster) host.loaded(id)
    const auth=host.game!, road=roads[14], a=auth.player, b=auth.cars[1]
    auth.countdown=0
    place(a,road.at(1020),kind==='steer'?35:kind==='burst'?0:30)
    place(b,road.at(kind==='rear'?1034:kind==='burst'?1020:1230),kind==='burst'?60:0)
    if(kind==='burst')place(a,road.at(920),0)
    if(kind==='wall') {
      const p=roads[3].at(1122,edge(3,1122,1)-6)
      place(a,{...p,yaw:p.yaw+Math.PI/4},30)
    }
    if(kind==='traffic'||kind==='police') {
      let obstacle=auth.street!.cars[0], yaw=obstacle.yaw
      if(kind==='police'){
        auth.time=racePolicePlan(events[0],0,true)!.at+9
        for(const [i,r] of auth.runs.entries()){
          const at=140+i*25
          place(auth.cars[i],r.route.at(r.event.start+at,i?2:-2),27)
          r.progress=at
          r.gate=r.gates.filter(g=>g<at).length
          r.last=r.gates[r.gate-1]??0
        }
        const police=auth.racePolice!
        police.before(auth.time,0,auth.runs,auth.cars)
        obstacle=police.units[2].car
        yaw=police.block!.point.yaw
      }
      place(a,{x:obstacle.x-Math.sin(yaw)*14,z:obstacle.z-Math.cos(yaw)*14,yaw},kind==='traffic'?40:30)
    }
    let resets=0, remoteStep=0,localStep=0,overlap=0,localSolver=0,authorityHit=0,clientHit=0,peaks=0,
      previousImpact=0,initialYaw=0, yaw250=0, authorityYaw=0, yawAfter=0, frozen=0
    const errors:number[]=[], recent:number[]=[], remoteErrors:number[]=[]
    const local=links[0].s!.player, remote=links[0].s!.cars[1]
    let tow=0
    const point = (c: Car) => ({x:c.x,z:c.z,yaw:c.yaw})
    const duration=kind==='burst'?1840:kind==='steer'?2450:1800
    for(ms=0;ms<=duration;ms+=10){
      const prev=point(remote), old=point(local)
      while(up.length && up[0].at<=ms){
        const {id,data}=up.shift()!
        host.drive(id,data)
      }
      if(ms%40===0)host.advance(.04)
      while(down.length && down[0].at<=ms){
        const {frame,wear}=down.shift()!
        for(const [i,l] of links.entries()){
          l.receive('test',roster[i],{type:'frame',body:frame})
          if(l.latest!==frame)continue
          confirmedWearFrames++
          for (let seat=0;seat<roster.length;seat++) {
            const replica=l.s!.cars[i===seat?0:1].build.wear
            for(let k=0;k<4;k++) confirmedWearError=Math.max(confirmedWearError, Math.abs(replica[k]-wear[seat][k]))
          }
        }
      }
      const steer=kind==='steer' && ms>=800 && ms<1060?.4:0
      if(ms===800)initialYaw=local.yaw
      links[0].predict({...idle,steer})
      links[1].predict(idle)
      authorityHit=Math.max(authorityHit,a.impact)
      clientHit=Math.max(clientHit,local.impact)
      if(local.impact>previousImpact+.08)peaks++
      previousImpact=local.impact
      if(local.collision>1.65)localSolver++
      if(ms===1040){yaw250=angle(local.yaw-initialYaw);authorityYaw=angle(a.yaw-initialYaw)}
      if(ms===1800)yawAfter=angle(local.yaw-a.yaw)
      if(ms===180)tow=local.resetSerial+remote.resetSerial
      if(ms>=200){
        remoteStep=Math.max(remoteStep,distance(prev,remote))
        if(kind==='burst' && ms>=600 && ms<1300 && distance(prev,remote)<.01)frozen++
        localStep=Math.max(localStep,distance(old,local))
        resets=local.resetSerial+remote.resetSerial-tow
        const error=distance(a,local)
        errors.push(error)
        if(ms>duration-200)recent.push(error)
        if(kind==='burst' && ms>600+loss+700)remoteErrors.push(distance(remote,b))
        if(kind==='rear')overlap=Math.max(overlap,4.26-distance(local,remote),4.26-distance(links[1].s!.player,links[1].s!.cars[1]))
      }
    }
    const wear=a.build.wear,replicaWear=links[1].s!.cars[1].build.wear
    const worstWear = Math.max(...links.flatMap((l,i) => roster.flatMap((_,j)=>
      l.s!.cars[i===j?0:1].build.wear.map((n,k)=>Math.abs(n-auth.cars[j].build.wear[k])))))
    return {kind,rtt,loss,resets,localStep,remoteStep,frozen,overlap,localSolver,authorityHit,clientHit,peaks,
      hostHits:a.hitSerial,clientHits:local.hitSerial,
      wear:sum(wear),localWear:sum(local.build.wear),remoteWear:sum(replicaWear),worstWear,confirmedWearError,confirmedWearFrames,
      yaw250,authorityYaw,yawAfter,p95:p95(errors),settled:Math.max(...recent),remoteTail:Math.max(0,...remoteErrors)}
  } finally {
    for (const l of links) {l.leave();l.s?.dispose()}
    host.dispose()
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  await R.init()
  const show=(s:unknown)=>console.log(JSON.stringify(s,(_,v)=>typeof v==='number'?+v.toFixed(5):v))
  show({stale:startProbe(false),live:startProbe(true),offlineYaw250:offlineSteer()})
  for(const gap of [0,160,200,240,360])show(netProbe('burst',80,gap))
  for(const rtt of [0,40,140,270])show(netProbe('steer',rtt))
  for(const kind of ['rear','traffic','police','wall'] as const)for(const rtt of [30,110,230])for(const loss of [0,100,400,530])show(netProbe(kind,rtt,loss))
}
