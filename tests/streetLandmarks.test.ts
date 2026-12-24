import test from 'node:test'
import assert from 'node:assert/strict'
import { roads } from '../shared/roads'
import { routeSegments } from '../shared/roadGraph'
import { cityLandmarks, lumenSquare, places, numberOf, starts } from '../src/world/venues'
import { Roam } from '../src/world/roam'
import { Career } from '../src/career'
import type { Car } from '../shared/physics'
import { lot } from '../src/rendering/streetscape'
import { Batch } from '../src/rendering/geometry'
import { Front } from '../src/rendering/frontage'
import { astraGateway, marketCrown, mirageCrown, northGallery, radioMarker, sailsBeacon } from '../src/rendering/scenery/streetLandmarks'
import { uplandSites } from '../src/rendering/scenery/uplands'

test('six landmark navigation destinations are appended without shifting old place ids or awarding credits', () => {
  assert.equal(places[97],lumenSquare)
  assert.equal(numberOf(starts[11]),11)
  assert.deepEqual(places.slice(-6),cityLandmarks)
  assert.deepEqual(cityLandmarks.map(p=>p.id),[1,2,3,4,5,6])
  const c=new Career(), before=structuredClone(c.p), messages:string[]=[]
  const roam=new Roam(c,s=>messages.push(s),()=>{})
  for(const p of cityLandmarks){
    assert.ok(p.s>=0 && p.s <= roads[p.ri].length)
    assert.deepEqual(p.point,roads[p.ri].at(p.s))
    assert.ok(roam.available(p))
    const route=routeSegments({ri:0,s:150},p)
    assert.ok(route.length>0)
    assert.equal(route.at(-1)?.ri,p.ri)
    roam.set(p)
    roam.update({...p.point,speed:0,lateral:0} as Car,1)
    assert.equal(roam.destination,undefined)
    assert.equal(roam.pending,undefined)
    assert.equal(messages.at(-1),'Вы на месте · '+p.label)
  }
  assert.deepEqual(c.p,before)
})

test('fixed landmark hosts exist and new geometry is finite, small and confined to their envelopes',()=>{
  assert.equal(lot(new Batch(),0,24,-1),'cinema')
  assert.equal(lot(new Batch(),2,120,1),'terminal')
  assert.equal(lot(new Batch(),6,96,1),'bazaar')
  assert.ok(uplandSites().some(q=>q.ri===15 && q.seed===809 && q.kind==='lookout'))
  const cases: Array<[(a:Front)=>void,number,number,number]> = [
    [a=>astraGateway(a,19),10,-2,24],
    [a=>northGallery(a,19),10,-3.65,15],
    [a=>marketCrown(a,19),10,-1,10],
    [a=>mirageCrown(a,53,31),22.3,-5.3,33],
    [a=>sailsBeacon(a),30,-27,11],
    [a=>radioMarker(a,0),5.5,-2.1,4],
  ]
  for(const [make,x,z,y] of cases){
    const b=new Batch()
    make(new Front(b,{x:0,z:0,yaw:0},0))
    assert.ok(b.idx.length>0 && b.idx.length/3<1200)
    assert.ok(b.pos.every(Number.isFinite))
    for(let i=0;i<b.pos.length;i+=3){
      assert.ok(Math.abs(b.pos[i])<=x && b.pos[i+2]>=z && b.pos[i+1]<=y, 'vertex outside host envelope: '+b.pos.slice(i,i+3))
    }
  }
})
