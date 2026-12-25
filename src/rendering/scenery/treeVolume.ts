import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { random } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'
import { canopyKey, type CanopySite } from './canopySites'

type Mesh=ReturnType<Batch['mesh']>
export const branchBark=12+3/16
export const leafCluster=9+1/8
const TAU=Math.PI*2
const plus=(a:Point,b:Point):Point=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const scale=(a:Point,k:number):Point=>[a[0]*k,a[1]*k,a[2]*k]
const colors=[0x544b40,0x5e5143,0x655b4b,0x494539,0x756655]
const brown=(i:number)=>colors[((i%colors.length)+colors.length)%colors.length]
/** One slanted volumetric leaf patch. Reuses the dense, trunk-free side crop
 * of each existing photographic atlas species; irregular alpha silhouette is
 * applied only to the new leafCluster material, never to legacy tree cards. */
export function canopyPatch(b:Batch,p:Point,yaw:number,w:number,h:number,tilt:number,species:number){
  const axis:Point=[Math.cos(yaw)*w*.5,0,Math.sin(yaw)*w*.5]
  const up:Point=[-Math.sin(yaw)*Math.sin(tilt)*h*.5, Math.cos(tilt)*h*.5, Math.cos(yaw)*Math.sin(tilt)*h*.5]
  const corner=(s:number,t:number)=>plus(p,plus(scale(axis,s),scale(up,t)))
  b.quad(corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1),0xffffff,leafCluster,.32/4,.061,(species+.12)/4,.066)
}
function fullCard(b:Batch,s:CanopySite,yaw:number){
  const axis:Point=[Math.cos(yaw)*s.width*.5,0,Math.sin(yaw)*s.width*.5],
    p=plus(s.foot,[0,s.height*.475,0]),up:Point=[0,s.height*.5,0]
  const corner=(x:number,y:number)=>plus(p,plus(scale(axis,x),scale(up,y)))
  const bleed=3/2048
  b.quad(corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1),0xffffff,9,.25-2*bleed,.1875-2*bleed,s.species*.25+bleed,bleed)
}
/** Clipping-free small leaf sprays for existing planted beds. No new planter
 * volume or collisions; both High and Ultra can call the same primitive. */
export function shrubVolume(b:Batch,s:CanopySite,quality:number){
  const r=random(Math.floor(s.foot[0]*17+s.foot[2]*31+s.foot[1]*13)+103)
  const count=quality>=3?6:4
  for(let j=0;j<count;j++){
    const a=s.yaw+j*2.399963
    const radial=s.width*(.12+.09*r()),h=s.height*(.31+.19*r())
    const p=plus(s.foot,[Math.cos(a)*radial*.7,h,Math.sin(a)*radial*.7])
    canopyPatch(b,p,a+.4,s.width*.59,s.height*.68,.34+r()*.59,s.species)
    if(quality>=3)canopyPatch(b,p,a+1.4,s.width*.48,s.height*.65,-.33,s.species)
  }
}
export function treeVolume(b:Batch,s:CanopySite,quality:number){
  if(s.height<=2.1){shrubVolume(b,s,quality);return}
  const high=quality>=3, fir=s.species<2
  const seed=Math.floor(s.foot[0]*71+s.foot[2]*31+s.height*113)
  const r=random(seed+41013), h=s.height, w=s.width
  const phase=s.yaw+r()*TAU
  const lean=w*.04*(r()-.5),leanZ=w*.05*(r()-.5)
  const centre=(t:number):Point=>plus(s.foot,[lean*t*t,h*t,leanZ*t*t])
  const radius=Math.min(.27,Math.max(.052,h*(fir?.015:.018)))
  // Real tapered bark shaft. It fills the alpha tree card's paper trunk,
  // preserving its centre/root and extending no higher than the old crown.
  const sides=high?8:6,segments=3,trunkTop=fir?.85:.66
  const ring=(t:number,j:number):Point=>{
    const a=j*TAU/sides+phase, rr=radius*(1-.82*t)*(1+.09*Math.sin(a*3+t*8))
    return plus(centre(t),[rr*Math.cos(a),0,rr*Math.sin(a)])
  }
  for(let k=0;k<segments;k++)for(let j=0;j<sides;j++){
    const u=trunkTop*k/segments,v=trunkTop*(k+1)/segments
    b.quad(ring(u,j),ring(u,j+1),ring(v,j+1),ring(v,j),brown(k+j+seed),branchBark,1,v-u,j/sides,u)
  }
  if(s.solid){fullCard(b,s,s.yaw);fullCard(b,s,s.yaw+Math.PI*.5)}
  if(fir){
    const levels=high?7:5
    const low=s.species===1?.28:.14
    for(let k=0;k<levels;k++){
      const t=low+(.84-low)*k/(levels-1)
      const reach=w*.44*(s.species===1?(.92-.44*t):Math.pow(1-t,.76))
      const n=high?4:3
      for(let j=0;j<n;j++){
        const a=phase+j*TAU/n+k*2.399963+(r()-.5)*.24
        const length=reach*(.76+.24*r())
        const drop=h*(.035+.032*r())*(1-t)
        const from=centre(t),tip=plus(from,[Math.cos(a)*length, -drop, Math.sin(a)*length])
        b.beam(from,tip,Math.max(.012,radius*.24*(1-t)),brown(k+j),branchBark)
        // Downward, elongated boughs spread around the trunk in depth, not
        // whole repeated upright sprites. A second angled patch overlaps only
        // on Ultra, with slight irregularities in pitch and height.
        const p=plus(from,[Math.cos(a)*length*.72, -drop*.6,Math.sin(a)*length*.72])
        canopyPatch(b,p,a,Math.min(w*.47,length*1.38),h*(.095-.035*t),-.38+(r()-.5)*.5,s.species)
        if(high)canopyPatch(b,plus(p,[0,-h*.018,0]),a+1.06,Math.min(w*.29,length*.93),h*.07,.46,s.species)
      }
    }
  }else{
    const n=high?10:7
    for(let j=0;j<n;j++){
      const a=phase+j*2.399963
      const level=j%3,t=.51+level*.14+r()*.055
      const radiusX=w*(.33-.105*level)*(0.7+.3*r())
      const p=plus(centre(t),[Math.cos(a)*radiusX,0,Math.sin(a)*radiusX])
      const from=centre(.22+.10*level)
      b.beam(from,p,Math.max(.018,radius*(.3-.053*level)),brown(j),branchBark)
      const cw=w*(.44-.052*level),ch=h*(.33-.038*level)
      canopyPatch(b,p,a,cw,ch,.25+(r()-.5)*.55,s.species)
      canopyPatch(b,plus(p,[0,-h*.022,0]),a+1.22,cw*.82,ch*.87,-.28,s.species)
      if(high)canopyPatch(b,p,a+2.31,cw*.66,ch*.72,.55,s.species)
    }
  }
}
type Cell={x:number;z:number;sites:CanopySite[];key:string}
const cellSide=56
export function canopyCells(sites:readonly CanopySite[]){
  const unique=new Map<string,CanopySite>()
  for(const s of sites){
    const key=canopyKey(s),prior=unique.get(key)
    if(!prior)unique.set(key,s)
    else if(prior.solid&&!s.solid)unique.set(key,{...s,height:Math.max(prior.height,s.height),width:Math.max(prior.width,s.width)})
  }
  const cells=new Map<string,Cell>()
  for(const s of unique.values()){
    const x=Math.floor(s.foot[0]/cellSide),z=Math.floor(s.foot[2]/cellSide),key=x+':'+z
    let cell=cells.get(key)
    if(!cell)cells.set(key,cell={x,z,sites:[],key})
    cell.sites.push(s)
  }
  return {cells,sites:unique.size}
}
/** Near roadside only, separate from the static district candidate count.
 * Medium/Low never build a geometry or perform the nearby grid query.
 * One new bounded sector per frame; original trees are always visible,
 * including while the optional layer compiles or a sector is absent. */
export class TreeVolume {
  private tier=0
  private index?:ReturnType<typeof canopyCells>
  private resident=new Map<string,Mesh>()
  private queued:Cell[]=[]
  private x=Infinity
  private z=Infinity
  private maxResident=0
  constructor(private sites:readonly CanopySite[],private scene:Scene,private city:ShaderMaterial,
    private add:(m:Mesh)=>void,private remove:(m:Mesh)=>void){}
  get active(){return this.tier>=2}
  configure(tier:number){
    const next=tier>=3?3:tier>=2?2:0
    if(next===this.tier)return
    this.reset()
    this.tier=next
    if(next)this.index??=canopyCells(this.sites)
    else this.index=undefined
  }
  update(x:number,z:number){
    if(!this.tier||!this.index)return
    if(Math.hypot(x-this.x,z-this.z)>8){
      this.x=x;this.z=z
      const reach=this.tier===3?112:76,limit=this.tier===3?14:8
      const wanted:Cell[]=[]
      const dist=(c:Cell)=>Math.hypot(Math.max(0,Math.abs((c.x+.5)*cellSide-x)-cellSide*.5),Math.max(0,Math.abs((c.z+.5)*cellSide-z)-cellSide*.5))
      for(let ix=Math.floor((x-reach)/cellSide);ix<=Math.floor((x+reach)/cellSide);ix++)
        for(let iz=Math.floor((z-reach)/cellSide);iz<=Math.floor((z+reach)/cellSide);iz++){
          const cell=this.index.cells.get(ix+':'+iz)
          if(cell&&dist(cell)<=reach)wanted.push(cell)
        }
      wanted.sort((a,b)=>dist(a)-dist(b)||a.key.localeCompare(b.key))
      wanted.length=Math.min(wanted.length,limit)
      const keys=new Set(wanted.map(c=>c.key))
      for(const [key,mesh] of this.resident)if(!keys.has(key)){
        this.remove(mesh);mesh.dispose(false,false);this.resident.delete(key)
      }
      this.queued=wanted.filter(c=>!this.resident.has(c.key))
    }
    const next=this.queued.shift()
    if(!next)return
    let mesh:Mesh|undefined
    try{
      const b=new Batch()
      for(const site of next.sites)treeVolume(b,site,this.tier)
      if(!b.idx.length)return
      mesh=b.mesh('Roadside leaf volume',this.scene,this.city,'static')
      mesh.freezeWorldMatrix()
      this.add(mesh)
      this.resident.set(next.key,mesh)
      this.maxResident=Math.max(this.maxResident,this.resident.size)
    }catch(err){
      if(mesh&&!mesh.isDisposed()){this.remove(mesh);mesh.dispose(false,false)}
      console.warn('Optional tree detail unavailable',err)
    }
  }
  reset(){for(const mesh of this.resident.values()){this.remove(mesh);if(!mesh.isDisposed())mesh.dispose(false,false)}
    this.resident.clear();this.queued=[];this.x=this.z=Infinity;this.maxResident=0
  }
  stats(){return {treeVolumeTier:this.tier,treeVolumeSites:this.index?.sites??0,treeVolumeCells:this.resident.size,treeVolumePeak:this.maxResident}}
}
