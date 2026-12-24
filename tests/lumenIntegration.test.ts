import test from 'node:test'
import assert from 'node:assert/strict'
import { roads, junctions, random, offset, type Pose } from '../shared/roads'
import { closest, routeSegments } from '../shared/roadGraph'
import { edge } from '../shared/curbs'
import { clearance, publicRoadClearance } from '../src/rendering/streetscape'
import { serviceAlleys } from '../shared/serviceAlleys'
import { Atmosphere } from '../src/rendering/atmosphere'
import { Career } from '../src/career'
import { parseSave, exportSave } from '../src/profiles/codec'
import { Roam } from '../src/world/roam'
import { lumenSquare, places, numberOf, pin, starts } from '../src/world/venues'
import type { Car } from '../shared/physics'

test('named Lumen destination is available without career progression, navigates, then clears without an interaction/reward; save/load keeps new road', () => {
  const career = new Career(), messages: string[] = [], roam = new Roam(career, s => messages.push(s), () => {})
  const before = structuredClone(career.p)
  assert.equal(numberOf(lumenSquare), 97)
  assert.equal(places[97], lumenSquare)
  assert.ok(starts.slice(32).every(p => numberOf(p) > numberOf(lumenSquare)))
  assert.equal(numberOf(starts[11]), 11)
  assert.equal(numberOf(pin(lumenSquare.point)), -1)
  assert.equal(roam.available(lumenSquare), true)
  assert.equal(lumenSquare.point.x,-1090)
  assert.equal(lumenSquare.point.z,-1278)
  for (const start of [{ri:21,s:324}, {ri:17,s:375}]) {
    const legs=routeSegments(start,lumenSquare)
    assert.ok(legs.length>=3)
    assert.equal(legs.at(-1)?.ri,24)
    assert.ok(legs.some(l => l.ri === 31 || l.ri === 32))
  }
  roam.set(lumenSquare)
  roam.update({...lumenSquare.point, speed:0, lateral:0} as Car, 1)
  assert.equal(roam.destination, undefined)
  assert.equal(roam.pending,undefined)
  assert.deepEqual(messages,['Вы на месте · Люмен · Биржевая площадь'])
  roam.remember(lumenSquare.point)
  assert.equal(career.p.street?.ri,24)
  assert.deepEqual(parseSave(exportSave(career.p))?.street,career.p.street)
  assert.deepEqual(career.p.wins,before.wins)
  assert.equal(career.p.credits,before.credits)
  assert.deepEqual(career.p.discovered,before.discovered)
})
test('road-envelope rejection is exactly equivalent to exhaustive centreline + asymmetric kerb searches; the scenery union adds only the actual service-rectangle distance', () => {
  // Independent polygon-distance oracle: finite segment projection and
  // winding sign, not the service-rectangle SDF or its local coordinates.
  const rectangles = serviceAlleys.map(a => [
    offset(a.origin,-a.width,0), offset(a.origin,a.width,0),
    offset(a.origin,a.width,a.length), offset(a.origin,-a.width,a.length),
  ])
  const dist = (p:Pose, poly:Pose[]) => {
    let min=Infinity, inside=true
    for(let i=0;i<poly.length;i++){
      const a=poly[i], b=poly[(i+1)%poly.length]
      const x=b.x-a.x,z=b.z-a.z,px=p.x-a.x,pz=p.z-a.z
      const t=Math.max(0,Math.min(1,(px*x+pz*z)/(x*x+z*z)))
      min=Math.min(min,Math.hypot(px-t*x,pz-t*z))
      if(x*pz-z*px < -1e-8)inside=false
    }
    return inside ? -min : min
  }
  const rng=random(260), points:Pose[]=[...junctions,...roads.flatMap(r => [0,.33,.67,.999].map(s=>r.at(s*r.length,(rng()-.5)*40)))]
  for(let i=0;i<350;i++) points.push({x:-1600+rng()*3200,z:-1550+rng()*3100,yaw:rng()*Math.PI*2})
  for(const a of serviceAlleys) for(const s of [-2,0,a.length/4,a.length/2,a.length,a.length+2])
    for(const lane of [-a.width-3,-a.width,-a.width+.4,0,a.width-.4,a.width,a.width+3])
      points.push(offset(a.origin,lane,s))
  let added=0, legacy=0
  const visited=new Set<number>()
  for (const p of points) {
    const prev = Math.floor(rng()*(roads.length+1))-1
    let best=Infinity, d=Infinity, ideal:ReturnType<typeof closest>|undefined
    for (const [ri,r] of roads.entries()) {
      const q=r.nearest(p), score=q.d-(prev===ri?2.5:0)+(.8-.8*Math.abs(Math.cos(r.at(q.s).yaw-p.yaw)))
      d=Math.min(d,q.d-Math.abs(edge(ri,q.s,q.lane<0?-1:1)))
      if (score<best){ best=score;ideal={ri,...q} }
    }
    assert.deepEqual(closest(p,prev),ideal)
    assert.equal(publicRoadClearance(p),d)
    const distances=rectangles.map(rect=>dist(p,rect))
    const reserved = Math.min(...distances)
    if(reserved >= d) {
      assert.equal(clearance(p),d)
      legacy++
    } else {
      assert.ok(Math.abs(clearance(p)-reserved)<1e-8, 'actual service rectangle distance')
      added++
      visited.add(distances.indexOf(reserved))
    }
  }
  assert.ok(added>70 && legacy>350, 'both service and legacy envelope cases exercised: '+added+'/'+legacy)
  assert.equal(visited.size,serviceAlleys.length,'every private reservation hit by oracle')
})
test('Lumen at night has its own ambient fill and blends softly to the neighbouring foundry', () => {
  const atm=new Atmosphere()
  const color=(x:number,z:number)=>{atm.update(x,z,false);return atm.fill.asArray()}
  assert.notDeepEqual(color(-1100,-1278),color(-400,-1180))
  let last=color(-1070,-1000)
  for(let z=-1002;z>=-1278;z-=2){
    const v=color(-1070,z)
    for(let i=0;i<3;i++) assert.ok(Math.abs(v[i]-last[i])<.035)
    last=v
  }
})
