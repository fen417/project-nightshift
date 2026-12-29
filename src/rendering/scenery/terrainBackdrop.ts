import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { random } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'
import { clearance, terrainPoint } from '../streetscape'
import { harbours } from '../harbourWater'
import { terrainRidge } from './terrainFinish'
import { terrainBed } from './taigaTerrain'
import { terrainNorth } from '../../../shared/north'

type Mesh=ReturnType<Batch['mesh']>
type Band={side:0|1|2|3;lo:number;hi:number;height:number;seed:number}
const bands:Band[]=[
  // Outer visual land only; two separate western sections preserve the
  // original open bay, exactly the same shoreline gap as horizon.ts.
  {side:2,lo:-1830,hi:-590,height:104,seed:41},
  {side:2,lo:805,hi:terrainNorth,height:118,seed:73},
  {side:0,lo:-1536,hi:1920,height:89,seed:123},
  {side:1,lo:-1536,hi:1920,height:138,seed:298},
  {side:3,lo:-1840,hi:terrainNorth,height:98,seed:437},
]
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const smooth=(x:number)=>{x=clamp(x);return x*x*(3-2*x)}
const point=(side:number,u:number,depth:number):Point=>{
  const x=side===2?-1536-depth:side===3?1920+depth:u
  const z=side===0?-1920-depth:side===1?terrainNorth+depth:u
  return [x,terrainPoint(x,z)-3,z]
}
/** Thin low-detail geographic ridge layers beyond the existing playable
 * world boundary. Broad coherent slopes, not an added roadway/landmass.
 * Small high-frequency peaks break the unnaturally straight old skyline. */
export function ridgeBand(band:Band,tier:number){
  const b=new Batch(),layers=tier===3?3:2
  const colors=[0x243638,0x34434a,0x465059]
  const n=Math.ceil((band.hi-band.lo)/(tier===3?25:44))
  for(let layer=0;layer<layers;layer++){
    const phase=band.seed*.13+layer*1.9
    const depth=65+layer*250, breadth=230+layer*48
    const sample=(i:number,j:number):Point=>{
      const t=i/n,u=band.lo+(band.hi-band.lo)*t
      const fade=smooth(t*9)*smooth((1-t)*9)
      const ridge=.56+.19*Math.sin(u*.0097+phase)+.13*Math.sin(u*.022+phase*1.5)+.085*Math.sin(u*.046+phase*.7)
        +.035*Math.sin(u*.109+phase)
      const jag=tier>=3?1.25*Math.sin(u*.73+phase*4.7)+.8*Math.sin(u*1.27+phase):0
      const crest=band.height*(1+.18*layer)*ridge*fade+jag*fade
      const bend=29*Math.sin(u*.013+phase)+11*Math.sin(u*.029-phase)
      const profile=[0,.39,1,.58,0],distance=depth+bend+breadth*j*.25
      const p=point(band.side,u,distance)
      p[1]+=Math.max(0,crest*profile[j])
      return p
    }
    for(let i=0;i<n;i++)for(let j=0;j<4;j++){
      const a=sample(i,j),c=sample(i+1,j),d=sample(i+1,j+1),e=sample(i,j+1)
      b.quad(a,c,d,e,colors[layer],terrainRidge+32)
    }
  }
  return b
}
export type QuayLight={foot:Point;h:number;phase:number;warm:boolean}
const isWater=(x:number,z:number)=>harbours.some(([a,b,c,d])=>x>=a&&x<=b&&z>=c&&z<=d)
export function quayLights(index:number){
  const [x0,x1,z0,z1,level]=harbours[index],r=random(41042+index*182)
  const list:QuayLight[]=[]
  // Distant shore only. Every light is on existing land, away from the
  // road/kerb envelope and the actual water rectangles. No fake new docks.
  for(let side=0;side<4;side++){
    const length=side<2?z1-z0:x1-x0
    for(let s=16;s<length-14;s+=31+r()*27){
      const u=s+(r()-.5)*8,inset=6+r()*7
      const x=side===0?x0-inset:side===1?x1+inset:x0+u
      const z=side===2?z0-inset:side===3?z1+inset:z0+u
      const p={x,z,yaw:0},y=terrainBed(x,z)
      const draw=r()
      if(isWater(x,z)||y<level-.15||y>level+16||clearance(p)<61||draw<.25)continue
      list.push({foot:[x,y,z],h:3.5+r()*2.9,phase:r()*Math.PI*2,warm:r()>.13})
    }
  }
  return list
}
export function buildQuayLights(index:number){
  const b=new Batch()
  for(const {foot:[x,y,z],h,phase,warm} of quayLights(index)){
    const dx=Math.cos(phase)*.63,dz=Math.sin(phase)*.63
    const post:Point=[x,y+h,z],head:Point=[x+dx,y+h-.08,z+dz]
    b.beam([x,y-.12,z],post,.075,0x4a4d4d,32)
    b.beam(post,head,.053,0x52514d,32)
    b.box([head[0],head[1]+.105,head[2]],.69,.27,.58,0x45484a,32)
    // Small emissive lenses are actual world geometry and naturally appear
    // in the existing harbor mirror. Keep cool/warm variations believable.
    b.box(head,.57,.13,.47,warm?0xffbb71:0xc1dbeb,34.125)
  }
  return b
}

/** No prototype or GPU allocation on Low/Medium. The original landscape is
 * always present; optional distant ridges/lights arrive one batch per frame
 * only after the main city shader is ready. Reflections reuse existing lists. */
export class TerrainBackdrop{
  private tier=0
  private pending:(()=>Batch)[]=[]
  private live:Mesh[]=[]
  constructor(private scene:Scene,private material:ShaderMaterial,private add:(m:Mesh)=>void,private remove:(m:Mesh)=>void){}
  get active(){return this.tier>=2}
  configure(tier:number){
    const next=tier>=3?3:tier>=2?2:0
    if(next===this.tier)return
    this.tier=next;this.reset()
  }
  update(){
    const next=this.pending.shift()
    if(!next)return
    let m:Mesh|undefined
    try{
      const b=next()
      if(!b.idx.length)return
      m=b.mesh('Natural skyline and quay lights',this.scene,this.material,'static')
      m.freezeWorldMatrix()
      this.add(m);this.live.push(m)
    }catch(err){
      if(m&&!m.isDisposed()){this.remove(m);m.dispose(false,false)}
      console.warn('Optional skyline detail unavailable',err)
    }
  }
  reset(){
    for(const m of this.live){this.remove(m);if(!m.isDisposed())m.dispose(false,false)}
    this.live=[];this.pending=[]
    // On a garage transition or session reset the current High/Ultra quality
    // remains; recreate distant resources lazily when driving resumes.
    if(this.tier)this.pending=[...bands.map(b=>()=>ridgeBand(b,this.tier)),...harbours.map((_,i)=>()=>buildQuayLights(i))]
  }
  dispose(){this.tier=0;this.reset()}
  stats(){return {terrainBackdropTier:this.tier,terrainBackdropMeshes:this.live.length,terrainBackdropQueued:this.pending.length}}
}
