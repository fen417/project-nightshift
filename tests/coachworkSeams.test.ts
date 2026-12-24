import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { models, dimensions, wheelRadius } from '../shared/catalog'
import profiles from '../shared/bodyProfiles.json'
import { decodeShell, type VehicleAsset } from '../src/rendering/glb'
import { refineCoachwork } from '../src/rendering/coachworkFinish'

type Part = VehicleAsset[number]
type V = [number, number, number]
type Facet = { p: [V,V,V]; n: [V,V,V] }
const triplets = (part:Part):Facet[] => {
  const point=(i:number,p:Float32Array):V=>[p[3*i],p[3*i+1],p[3*i+2]]
  const out:Facet[]=[]
  for(let i=0;i<part.indices.length;i+=3) {
    const ids=[part.indices[i],part.indices[i+1],part.indices[i+2]]
    out.push({p:ids.map(k=>point(k,part.positions)) as Facet['p'],n:ids.map(k=>point(k,part.normals)) as Facet['n']})
  }
  return out
}
class SideSheet {
  private bins=new Map<string,Facet[]>()
  constructor(parts:Part[]) {
    for(const part of parts) for(const f of triplets(part)) {
      if(f.p.every(v=>v[0]<.72))continue
      const u=f.p.map(v=>v[2]*24),v=f.p.map(v=>v[1]*24)
      for(let z=Math.floor(Math.min(...u));z<=Math.floor(Math.max(...u));z++)
        for(let y=Math.floor(Math.min(...v));y<=Math.floor(Math.max(...v));y++){
          const k=z+':'+y,list=this.bins.get(k)??[]
          list.push(f);this.bins.set(k,list)
        }
    }
  }
  sample(z:number,y:number) {
    let best:{x:number,n:V}|undefined
    for(const {p:[a,b,c],n} of this.bins.get(Math.floor(z*24)+':'+Math.floor(y*24))??[]){
      const u=b[2]-a[2],v=b[1]-a[1],s=c[2]-a[2],t=c[1]-a[1],den=u*t-v*s
      if(Math.abs(den)<1e-10)continue
      const f=((z-a[2])*t-(y-a[1])*s)/den,g=(u*(y-a[1])-v*(z-a[2]))/den
      if(f<-.0001||g<-.0001||f+g>1.0001)continue
      const x=a[0]+f*(b[0]-a[0])+g*(c[0]-a[0])
      if(x<.72||(best&&best.x>=x))continue
      const dir=n[0].map((w,k)=>w+f*(n[1][k]-w)+g*(n[2][k]-w)) as V
      const l=Math.hypot(...dir)*(dir[0]>=0?1:-1)
      best={x,n:dir.map(w=>w/(l||1)) as V}
    }
    return best
  }
}
const angle=(a:V,b:V)=>Math.acos(Math.max(-1,Math.min(1,a.reduce((n,w,i)=>n+w*b[i],0))))*180/Math.PI

test('painted side charts on all ten vehicles have no overlapping wheel-station faces or projecting stock rocker fin',async()=>{
  for(const {shape} of models) {
    const file=await readFile(new URL('../assets/models/'+shape+'.glb',import.meta.url))
    const parts=refineCoachwork(await decodeShell(Uint8Array.from(file).buffer,shape),shape)
    const paint=parts.find(p=>p.name==='paint')!,p=profiles[shape],scale=dimensions[shape][1],r=wheelRadius(shape)
    const run=(r+p.gap)*1.015/scale
    const stations=[-1.34-run,-1.34+run,1.34-run,1.34+run]
    let overlaps=0
    for(const {p:t} of triplets(paint)){
      const z=t.map(v=>v[2]),y=t.map(v=>v[1])
      if(Math.max(...z)-Math.min(...z)<.00019&&Math.max(...y)-Math.min(...y)>.008&&
        t.every(v=>Math.abs(v[0])>.74&&v[1]>.12)&&stations.some(k=>Math.abs(k-z[0])<.001))overlaps++
    }
    // Any rectangular rib at the exact vertical side of the wheel opening
    // is the overlapping same-Z strip from the old construction, not a crease.
    assert.equal(overlaps,0,shape+' coincident arch-rib side faces')

    const sheet=new SideSheet([paint]),angles:number[]=[]
    // Exclude the real rolled wheel lip: normals are supposed to turn
    // there. Measure the smooth quarter panels above its highest side return.
    for(const z of stations)for(let y=Math.max(p.clearance+.13,r+.15);y<p.belt-.025;y+=.022) {
      const [a,b,c]=[sheet.sample(z-.005,y),sheet.sample(z+.005,y),sheet.sample(z,y)]
      if(!a||!b||!c||Math.abs(a.x-b.x)>.015)continue
      angles.push(angle(a.n,b.n))
    }
    const extreme=angles.filter(v=>v>25).length
    assert.ok(angles.length>=15,shape+' sampled continuous skin')
    assert.ok(extreme<=Math.max(4,angles.length*.08),shape+' abrupt reflection normal jumps: '+extreme+'/'+angles.length)

    if(['coupe','fastback','gt','sport'].includes(shape)){
      const carbon=new SideSheet(parts.filter(p=>p.name==='carbon'))
      let exposed=0
      for(let z=-1.34+run+.015;z<1.34-run-.015;z+=.018)
        for(let y=p.clearance+.075;y<p.clearance+.21;y+=.017){
          const [a,b]=[sheet.sample(z,y),carbon.sample(z,y)]
          if(a&&b&&b.x>a.x+.009)exposed++
        }
      assert.equal(exposed,0,shape+' detached stock carbon tongue over rocker')
    }
    console.log(shape,{overlaps,samples:angles.length,extreme,max:Math.max(...angles).toFixed(2)})
  }
})
