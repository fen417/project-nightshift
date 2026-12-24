import test from 'node:test'
import assert from 'node:assert/strict'
import { marketFacadeModel, marketAwning } from '../src/rendering/scenery/marketFacadeModel'
import { Front } from '../src/rendering/frontage'
import { Batch } from '../src/rendering/geometry'
const front=(b:Batch)=>new Front(b,{x:0,z:0,yaw:0},0)

// Ray along the local inward Z axis. The nearest surface at an aperture
// should be the physically recessed pane, not a flat, solid upper facade.
function hitDepth(b:Batch,x:number,y:number){
  const hits:number[]=[]
  for(let i=0;i<b.idx.length;i+=3){
    const [a,c,d]=b.idx.slice(i,i+3).map(j=>b.pos.slice(j*3,j*3+3))
    const ux=c[0]-a[0],uy=c[1]-a[1],vx=d[0]-a[0],vy=d[1]-a[1]
    const cross=ux*vy-uy*vx
    if(Math.abs(cross)<1e-8)continue
    const u=((x-a[0])*vy-(y-a[1])*vx)/cross,v=(ux*(y-a[1])-uy*(x-a[0]))/cross
    if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)hits.push(a[2]+u*(c[2]-a[2])+v*(d[2]-a[2]))
  }
  return Math.min(...hits)
}
test('three market families have actual pierced facades and bounded mesh cost/parcel relief',()=>{
  const w=21,d=24,h=14
  const seen=new Set<number>()
  for(const i of [0,2,4]){
    const b=new Batch()
    marketFacadeModel(front(b),w,h,d,0x713d32,i,6)
    assert.ok(b.pos.every(Number.isFinite))
    assert.ok(b.col.every((tag,j)=>j%4!==3 || ![18,19,20,21,56].includes(tag)), "static facade must never use animated wheel/turbine material tags")
    assert.ok(b.idx.length/3<4300)
    seen.add(b.idx.length)
    for(let k=0;k<b.pos.length;k+=3){
      const [x,y,z]=b.pos.slice(k,k+3)
      assert.ok(Math.abs(x)<=w/2+.46&&y>=4.78-1e-6&&y<=h+.02&&z>=-.2&&z<=d+.31+1e-6, 'vertex out of reserved lot '+[x,y,z])
    }
    const spans=i===4?4:5,bay=(w-1.04)/spans
    const center=-w/2+.52+bay*.5
    let paneRays=0
    for(const dx of [-.22,-.13,.13,.22])
      for(const dy of [.9,1.1,1.3,1.5]){
        const depth=hitDepth(b,center+dx,4.9+dy)
        if(depth>.70&&depth<.78)paneRays++
      }
    assert.ok(paneRays>=3,'upper opening was occluded by an outer wall')
    assert.ok(hitDepth(b,-w/2+.19,6.2)<.35)
  }
  assert.equal(seen.size,3)
})
test('the market canopy has a curved four-segment canvas and scalloped hem in its original footprint',()=>{
  const b=new Batch()
  marketAwning(front(b),21,0)
  assert.ok(b.idx.length/3<300)
  assert.ok(b.pos.every(Number.isFinite))
  const profiles=new Set<number>()
  for(let i=0;i<b.pos.length;i+=3){
    const [x,y,z]=b.pos.slice(i,i+3)
    assert.ok(Math.abs(x)<=10.52 && y>=2.78 && y<=4.14&&z>=-3.27&&z<=-1.38+1e-6)
    profiles.add(+z.toFixed(2))
  }
  assert.ok(profiles.size>=5)
})
