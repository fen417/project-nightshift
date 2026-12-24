import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Batch} from '../src/rendering/geometry'
import {Front} from '../src/rendering/frontage'
import {feature} from '../src/rendering/blocks'

// First physical triangle seen by a horizontal camera ray toward a frontage.
function frontDistance(b:Batch,x:number,y:number){
  let hit=Infinity
  for(let i=0;i<b.idx.length;i+=3){
    const [a,c,e]=b.idx.slice(i,i+3).map(n=>b.pos.slice(n*3,n*3+3))
    const k=(c[1]-e[1])*(a[0]-e[0])+(e[0]-c[0])*(a[1]-e[1])
    if(Math.abs(k)<1e-7)continue
    const al=((c[1]-e[1])*(x-e[0])+(e[0]-c[0])*(y-e[1]))/k
    const be=((e[1]-a[1])*(x-e[0])+(a[0]-e[0])*(y-e[1]))/k
    if(al>=0&&be>=0&&al+be<=1){
      const z=al*a[2]+be*c[2]+(1-al-be)*e[2]
      if(z>-.5)hit=Math.min(hit,z)
    }
  }
  return hit
}
test('masonry arcade entrances and upper windows are genuinely recessed',()=>{
  const b=new Batch()
  feature(new Front(b,{x:0,z:0,yaw:0},0),20,18,'arcade',5,72,1)
  assert.ok(frontDistance(b,0,2)>1.35)
  assert.ok(frontDistance(b,2,2)<.08)
  assert.ok(frontDistance(b,.25,8.86)>1.1)
  assert.ok(frontDistance(b,1.5,8.86)<.08)
  assert.ok(b.col.every((v,i)=>i%4!==3||![18,19,20,21,56].includes(v)))
})
