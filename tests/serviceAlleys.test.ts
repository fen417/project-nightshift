import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { alleyWalls, curbs, edge } from '../shared/curbs'
import { routeSegments, closest } from '../shared/roadGraph'
import { Car, idle, worldForCity } from '../shared/physics'
import { distance, ground, offset, roads, type Pose } from '../shared/roads'
import { alleyAt, alleyClearance, alleyHitsRect, alleyLocal, serviceAlleys } from '../shared/serviceAlleys'
import { pavementLift } from '../shared/vehicle/roadSkin'
import { lumenBlocks } from '../shared/lumen'
import { lumenParcels } from '../shared/lumenParcels'
import { buildServiceAlleyScenery, serviceFacadeSpan } from '../src/rendering/scenery/serviceAlleys'
import type { GroundLight } from '../src/rendering/groundLight'
before(async () => { await R.init() })

test('seven private short cuts, minor savings only, old roads and public navigation unchanged', () => {
  assert.equal(serviceAlleys.length, 7)
  assert.equal(roads.length, 54)
  for (const a of serviceAlleys) {
    const publicRoute = routeSegments(...a.mouths)
    const roadDistance = publicRoute.reduce((sum, s) => sum + s.length, 0)
    assert.ok(a.length >= 44 && a.length <= 95)
    assert.ok(a.width >= 3.5 && a.width <= 4.1)
    assert.ok(roadDistance-a.length > 15 && roadDistance-a.length < 90, a.id)
    assert.ok(publicRoute.every(r => r.ri >= 0 && r.ri < roads.length))
    const p = alleyAt(a, a.length / 2)
    assert.ok(closest(p).ri < roads.length)
    assert.ok(alleyClearance(p) < -3.4)
    assert.ok(Math.abs(pavementLift(p.x,p.z)-.235) < .01)
    assert.ok(alleyHitsRect(p, 19, 22))
  }
})
test('service parcel reservations match independent polygon intersection at every street frontage and every Lumen building', () => {
  type Shape = Pose[]
  const corners = (p:Pose,w:number,d:number):Shape => [
    offset(p,-w/2,0),offset(p,w/2,0),offset(p,w/2,d),offset(p,-w/2,d),
  ]
  const cross=(a:Pose,b:Pose,c:Pose)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
  const inside=(p:Pose,r:Shape)=>r.every((a,i)=>cross(a,r[(i+1)%r.length],p)>=-1e-8)
  const edges=(r:Shape)=>r.map((p,i)=>[p,r[(i+1)%r.length]] as const)
  const hit=(a:Shape,b:Shape)=>a.some(p=>inside(p,b)) || b.some(p=>inside(p,a)) ||
    edges(a).some(([u,v])=>edges(b).some(([p,q])=>{
      const eps=1e-8
      if(Math.max(u.x,v.x)<Math.min(p.x,q.x)-eps || Math.max(p.x,q.x)<Math.min(u.x,v.x)-eps ||
         Math.max(u.z,v.z)<Math.min(p.z,q.z)-eps || Math.max(p.z,q.z)<Math.min(u.z,v.z)-eps) return false
      return cross(u,v,p)*cross(u,v,q)<=eps && cross(p,q,u)*cross(p,q,v)<=eps
    }))
  const pad=3.2
  const reserves=serviceAlleys.map(a=>corners(a.origin,2*(a.width+pad),a.length))
  const testPlot=(front:Pose,w:number,d:number)=>{
    const expected=reserves.some(r=>hit(corners(front,w,d),r))
    assert.equal(alleyHitsRect(front,w,d,pad),expected)
    return expected
  }
  let clear=0,blocked=0
  // Exact conservative footprint used by the legacy streetscape proposal.
  for(const r of roads)for(let s=0;s<r.length;s+=24)for(const side of [-1,1]){
    const q=r.at(s,side*(r.halfWidth+18.5));q.yaw+=side*Math.PI/2
    if(testPlot(offset(q,0,-12.31),28,43))blocked++;else clear++
  }
  // Genuine Lumen footprints, including the retained civic and other landmarks.
  const removed=lumenParcels(lumenBlocks).filter(p=>testPlot(p.front,p.width,p.depth)).map(p=>p.id)
  assert.deepEqual(removed,[
    'lumen-r1c2-south-0','lumen-r1c2-south-1','lumen-r1c2-west-0',
    'lumen-r5c4-north-0','lumen-r5c4-east-0',
  ])
  assert.ok(blocked>10 && clear>1000)
})
test('all service facades retreat behind the public road and keep visible entrances clear on every preset', () => {
  let triangles=0, lamps=0
  const light = { lamps:{ add(){lamps++} }, spot(){} } as unknown as GroundLight
  for(const pair of alleyWalls){
    const a=pair[0].alley
    for(const wall of pair){
      const {lo,hi}=serviceFacadeSpan(wall)
      assert.ok(hi-lo>16)
      for(const [s,m] of [[lo-.36,a.mouths[0]],[hi+.36,a.mouths[1]]] as const)
        for(let d=1.25;d<=6.8;d+=.15) {
          const p=alleyAt(a,s,wall.side*(a.width+d)), q=roads[m.ri].nearest(p)
          assert.ok(q.d-Math.abs(edge(m.ri,q.s,q.lane<0?-1:1))>=.59,a.id+' public lane overlap')
        }
    }
    buildServiceAlleyScenery(a,pair,{light,far(batch,name){
      triangles+=batch.idx.length/3
      assert.ok(batch.idx.length/3<12000,name)
      for(let i=0;i<batch.pos.length;i+=3){
        const [x,y,z]=batch.pos.slice(i,i+3)
        assert.ok(Number.isFinite(x+y+z))
        const q=alleyLocal(a,{x,z}), h=y-ground(x,z)
        if(Math.abs(q.side)<a.width-.06) assert.ok(h<.4||h>4.9,name+' obstacle in service lane')
      }
    }})
  }
  console.log('Service facade budget',triangles,'triangles,',lamps,'emitters')
  assert.ok(triangles<80000 && lamps<80)
})
test('each service architect family has real sloping roof planes and static facade material tags', () => {
  const light = { lamps:{ add(){} }, spot(){} } as unknown as GroundLight
  for(const pair of alleyWalls){
    const a=pair[0].alley
    let slopes=0
    buildServiceAlleyScenery(a,pair,{light,far(batch,name){
      if(name!==`service/${a.id}`)return
      assert.ok(batch.col.every((v,i)=>i%4!==3||![18,19,20,21,56].includes(v)))
      for(let i=0;i<batch.pos.length;i+=12){
        const [nx,ny,nz]=batch.norm.slice(i,i+3)
        const h=batch.pos[i+1]-ground(batch.pos[i],batch.pos[i+2])
        if(h>5.8 && ny>.20 && ny<.99 && Math.hypot(nx,nz)>.1) slopes++
      }
    }})
    assert.ok(slopes>=8,a.id+' has no developed roof silhouette')
  }
})
test('each of fourteen service walls meets both public curbs at exact shared vertices', () => {
  for (const pair of alleyWalls) for (const wall of pair) {
    for (const [i, p] of [wall.a, wall.b].entries()) {
      const ri = wall.alley.mouths[i].ri
      assert.ok(curbs[ri].some(c => distance(c.a,p)<1e-7 || distance(c.b,p)<1e-7), wall.alley.id)
      assert.ok(Math.abs(Math.abs(alleyLocal(wall.alley,p).side)-wall.alley.width)<1e-6)
    }
    for(let i=1;i<wall.segments.length;i++)
      assert.ok(distance(wall.segments[i-1].b,wall.segments[i].a)<1e-7)
  }
})
test('a normal player car drives all seven alleys in both directions; walls contain a side impact', () => {
  const world = worldForCity()
  try {
    const c = new Car(world,stock(5),serviceAlleys[0].origin)
    const start=(p: ReturnType<typeof alleyAt>, speed: number) => {
      c.reset(p); c.speed=speed
      c.body.setLinvel({x:Math.sin(p.yaw)*speed,y:0,z:Math.cos(p.yaw)*speed},true)
    }
    for(const a of serviceAlleys) {
      for(const rev of [false,true]) {
        const p=alleyAt(a,rev?a.length:0); if(rev)p.yaw+=Math.PI
        start(p,13)
        let reached=false
        for(let i=0;i<700;i++) {
          c.before({...idle,gas:.38},0); world.step(); c.after()
          const q=alleyLocal(a,c)
          assert.ok(c.collision < .1 && Math.abs(q.side)<1, a.id+' collision/drift '+c.collision)
          assert.ok(c.y-ground(c.x,c.z)<.7, a.id+' upward launch')
          if(rev?q.s<=.7:q.s>=a.length-.7){reached=true;break}
        }
        assert.ok(reached,a.id+' could not traverse')
      }
      for(const side of [-1,1]) {
        const p=alleyAt(a,a.length*.5)
        p.yaw+=side*Math.PI/2; start(p,25)
        let hit=0
        for(let i=0;i<48;i++) {
          c.before(idle,0); world.step(); c.after()
          hit=Math.max(hit,c.collision)
          assert.ok(Math.abs(alleyLocal(a,c).side)<a.width+.15, a.id+' escaped sidewall')
        }
        assert.ok(hit>2,a.id+' sidewall did not contain impact')
      }
    }
  } finally { world.free() }
})
