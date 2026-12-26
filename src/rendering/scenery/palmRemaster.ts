import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { random } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'
import { palmLeaf, palmScars } from './foliageFinish'

export type PalmSite = { foot: Point; height: number; crown: number; seed: number; yaw: number }
export type AddPalm = (site: PalmSite) => void
type Mesh = ReturnType<Batch['mesh']>
type Crown = ReturnType<Mesh['createInstance']>
const tau = Math.PI * 2
const add = (a:Point,b:Point):Point=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const mul = (a:Point,t:number):Point=>[a[0]*t,a[1]*t,a[2]*t]
const mix = (a:Point,b:Point,t:number):Point=>add(mul(a,1-t),mul(b,t))

// Four original shared models: continuous tapered trunks, irregular persistent
// leaf scars, and curved, physically separate pinnae with a folded midrib.
// No billboard crown or full triangular frond. Dimensions are metres for the
// 10m species prototype; instance transforms preserve existing local sites.
export type PalmTier=1|2|3
// Distribute lower-LOD pinnae and fronds evenly over the original seeded
// crown rather than shrinking the tree. Ultra retains every authored facet.
const keep=(i:number,n:number,wanted:number)=>Math.floor((i+1)*wanted/n)>Math.floor(i*wanted/n)
export function palmModel(variant: number, detail: PalmTier = 3) {
  const b = new Batch(), r = random(4101 + variant * 923),
    lean = .18 + .46 * r(), offset = r() * tau
  const centre = (t:number):Point=>[lean*t*t+.09*Math.sin(t*6),t*10,.14*t*t*Math.cos(offset)]
  const radius = (t:number)=>.32-.13*t+.024*Math.sin(t*17)+.10*Math.exp(-t*24)
  const ringSides=detail===3?12:detail===2?10:8,ringSteps=detail===3?28:detail===2?20:12
  const ring = (t:number,j:number):Point=>{
    const a=j*tau/ringSides
    const w=radius(t)*(1+.044*Math.sin(a*7+t*19))
    return add(centre(t),[w*Math.sin(a),0,w*Math.cos(a)])
  }
  const bark=[0x514b3f,0x5a5043,0x655b4c,0x51493e,0x6a6150]
  for(let k=0;k<ringSteps;k++) {
    const u=k/ringSteps,v=(k+1)/ringSteps
    for(let j=0;j<ringSides;j++) b.quad(ring(u,j),ring(u,j+1),ring(v,j+1),ring(v,j),bark[(j+2*k+variant)%bark.length],palmScars,1/ringSides,v-u,j/ringSides,u)
  }
  const top=centre(1)
  // A small textured skirt of weathered persistent leaf bases around the
  // narrow emergence point, not a bare cylindrical stick topped by a box.
  for(let i=0;i<22;i++) {
    const a=i*2.39996+offset,t=1-.065*r(),c=centre(t),rr=.21+.12*r(),
      point=(d:number,y:number,angle:number):Point=>add(c,[d*Math.cos(angle),y,d*Math.sin(angle)])
    if(keep(i,22,detail===3?22:detail===2?16:10))b.quad(point(rr,-.20,a-.2),point(rr,-.20,a+.2),point(rr+.14,.26,a+.11),point(rr+.14,.26,a-.11),i%4?0x554a39:0x776248,palmScars,1,.06,0,t)
  }
  const leaves=[0x3a502e,0x485d36,0x566a3e,0x344c31,0x657846,0x4b6137]
  const fronds=15+variant%2
  for(let j=0;j<fronds;j++) {
    const a=j*2.399963+offset, tier=j<3?0:j<11?1:2
    const dir:Point=[Math.cos(a),0,Math.sin(a)], cross:Point=[-Math.sin(a),0,Math.cos(a)]
    const length=(tier===0?2.30:tier===1?3.52:3.12)*(.88+.24*r())
    const rise=(tier===0?1.88:tier===1?1.42:.84)*(.84+.27*r())
    const fall=(tier===0?.32:tier===1?2.05:2.65)*(.86+.28*r())
    const curve=(t:number,w=0,lift=0):Point=>add(top,add(mul(dir,length*t),add(mul(cross,w),[0,rise*Math.sin(t*Math.PI*.83)-fall*t*t*t+lift,0])))
    const first=tier===0?0:tier===1?3:11,total=tier===0?3:tier===1?8:fronds-11
    const wanted=detail===3?total:detail===2?(tier===0?3:tier===1?6:total-1):(tier===0?2:tier===1?4:total-2)
    const frond=keep(j-first,total,wanted)
    // Tapered continuous rachis; around it the true curved pinnae alternate
    // and overlap in depth but never create a solid silhouette.
    const segments=detail===3?12:detail===2?10:8
    if(frond)for(let k=0;k<segments;k++) {
      const u=k/segments,v=(k+1)/segments, w=.034*(1-u)+.009, q=w*.87
      b.quad(curve(u,-w),curve(u,w),curve(v,q),curve(v,-q),0x69744a,palmLeaf,1,v-u,0,u)
    }
    const n=tier===0?16:23
    const pinnae=detail===3?n:detail===2?(tier===0?11:16):(tier===0?8:10)
    for(let k=0;k<n;k++) for(const side of [-1,1]) {
      // Consume the same four random samples even for omitted pinnae so all
      // qualities retain the positions, lengths and arch curvature of Ultra.
      const s=.07+.85*(k+(side===1?.32:0))/n
      const taper=Math.sin(s*Math.PI)**.69
      const span=(tier===0?.46:.83)*(0.13+.87*taper)*(.86+.25*r())
      const drop=-span*(.33+.29*r()),lift=.027+.019*r()
      const originalWidth=(.037+.036*taper)*(.88+.22*r())
      if(!frond||!keep(k,n,pinnae))continue
      const sweep=.11+.13*s
      const start=curve(s,side*.012)
      const end=curve(Math.min(1.09,s+sweep),side*span,drop)
      const mid=mix(start,end,.48)
      const ridge=add(mid,[0,lift,0])
      const width=originalWidth*(detail===3?1:detail===2?1.22:1.48),
        l=add(mid,mul(dir,-width)),rt=add(mid,mul(dir,width))
      const pigment=leaves[(k+2*j+variant+(side>0?1:0))%leaves.length]
      const dark=leaves[(k+2*j+variant+(side>0?4:3))%leaves.length]
      if(detail===1){
        b.quad(start,l,end,ridge,pigment,palmLeaf,1,.82,0,s*.65)
        b.quad(start,ridge,end,rt,dark,palmLeaf,1,.82,0,s*.65)
      }else{
        b.quad(start,l,ridge,ridge,pigment,palmLeaf,1,.45,0,s*.65)
        b.quad(start,ridge,rt,rt,dark,palmLeaf,1,.45,0,s*.65)
        if(detail===2){
          b.quad(l,ridge,end,end,pigment,palmLeaf,1,.46,0,.55)
          b.quad(ridge,rt,end,end,dark,palmLeaf,1,.46,0,.55)
        }else{
          const endRidge=add(mix(mid,end,.62),[0,.008,0]),
            l2=add(mix(mid,end,.62),mul(dir,-width*.45)),r2=add(mix(mid,end,.62),mul(dir,width*.43))
          b.quad(l,ridge,endRidge,l2,pigment,palmLeaf,1,.28,0,.55)
          b.quad(ridge,rt,r2,endRidge,dark,palmLeaf,1,.28,0,.55)
          b.quad(l2,endRidge,end,end,pigment,palmLeaf,1,.18,0,.82)
          b.quad(endRidge,r2,end,end,dark,palmLeaf,1,.18,0,.82)
        }
      }
    }
  }
  // Leaf tips emitted as (a,b,c,c) have a redundant second triangle.
  // Both copies of c use the same wind weight, even during strong gusts.
  let n=0
  for(let i=0;i<b.idx.length;i+=3){
    const a=b.idx[i], c=b.idx[i+1], d=b.idx[i+2]
    if(b.pos[c*3]===b.pos[d*3] && b.pos[c*3+1]===b.pos[d*3+1] && b.pos[c*3+2]===b.pos[d*3+2]
      && b.uv[c*2+1]===b.uv[d*2+1])continue
    b.idx[n++]=a
    b.idx[n++]=c
    b.idx[n++]=d
  }
  b.idx.length=n
  return b
}

export const palmVariant=(site:PalmSite)=>((site.seed|0)>>>0)%4
export const palmMatrix=(site:PalmSite)=>{
  const theta=site.yaw+site.seed*.61803399, s=Math.sin(theta),c=Math.cos(theta),
    k=site.crown,h=site.height/10
  return [k*c,0,-k*s,0,0,h,0,0,k*s,0,k*c,0,...site.foot,1]
}
export type PalmGroup = { variant:number; x:number; z:number; transforms:number[] }
export function groupPalms(sites: readonly PalmSite[]) {
  const groups=new Map<string,PalmGroup>()
  const side=192
  for(const site of sites) {
    const ix=Math.floor(site.foot[0]/side),iz=Math.floor(site.foot[2]/side),
      variant=palmVariant(site),key=ix+':'+iz+':'+variant
    let g=groups.get(key)
    if(!g) groups.set(key,g={variant,x:(ix+.5)*side,z:(iz+.5)*side,transforms:[]})
    g.transforms.push(...palmMatrix(site))
  }
  return [...groups.values()]
}

/** Lazy non-Low palm LODs: no prototype, vertex buffers or draw call on
 * Low; existing world recipes supply ~235 compact addresses.
 * Four shared geometries supply all ordinary meshes; sector and frustum culling keep only nearby visible trees. */
export class PalmRemaster {
  private live:{ mesh:Crown; x:number; z:number; group:number; visible:boolean }[]=[]
  private state:0|PalmTier=0
  private models:Mesh[]=[]
  private ready=false
  private defines=''
  private setReady(ready:boolean) {
    if(this.ready===ready)return
    this.ready=ready
    this.city.setFloat('palmReady',Number(ready))
  }
  constructor(private sites:readonly PalmSite[],private scene:Scene,private city:ShaderMaterial,
      private onAdd:(m:Crown)=>void,private onRemove:(m:Crown)=>void,private onVisible:(m:Crown,on:boolean)=>void){}
  configure(tier:number) {
    const detail=Math.max(0,Math.min(3,Math.round(tier))) as 0|PalmTier
    if(detail===this.state)return this.state>0
    if(this.state)this.release()
    if(!this.sites.length||detail===0)return false
    this.city.setFloat('palmReady',0)
    const owned:Crown[]=[]
    try{
      // Ordinary instances share four source draws while keeping individual
      // frustum bounds, unlike the previous whole-group thin instance path.
      const groups=groupPalms(this.sites)
      for(let g=0;g<groups.length;g++){
        const group=groups[g], matrices=group.transforms
        for(let i=0;i<matrices.length;i+=16){
          // Keep the template out of all three render lists. When a real
          // source was encountered after its instances Babylon submitted
          // the full group a second time on both road and water captures.
          let model=this.models[group.variant]
          if(!model){
            model=palmModel(group.variant,detail).mesh('Palm template',this.scene,this.city,'static')
            model.setEnabled(false)
            this.models[group.variant]=model
          }
          const mesh=model.createInstance('Ultra palm canopy')
          owned.push(mesh)
          mesh.setEnabled(false)
          mesh.unfreezeWorldMatrix()
          const k=Math.hypot(matrices[i],matrices[i+2]),h=matrices[i+5]
          mesh.rotationQuaternion=null
          mesh.scaling.set(k,h,k)
          mesh.rotation.set(0,Math.atan2(matrices[i+8],matrices[i]),0)
          mesh.position.set(matrices[i+12],matrices[i+13],matrices[i+14])
          mesh.computeWorldMatrix(true)
          mesh.freezeWorldMatrix()
          this.onAdd(mesh)
          this.live.push({mesh,x:group.x,z:group.z,group:g,visible:false})
        }
      }
      this.state=detail
    }catch(err){
      console.warn('Palm model unavailable; retaining original foliage',err)
      this.release()
      for(const m of owned) if(!m.isDisposed())m.dispose(false,false)
    }
    return this.state>0
  }
  update(x:number,z:number,range:number) {
    if(!this.state)return
    // On a teleport, first coastal visit, or material recompilation, never
    // discard the original palm while replacement shader effects are pending.
    const defines=this.city.options.defines.join('\n')
    let changed=this.defines!==defines
    this.defines=defines
    let visibleCount=0
    for(const item of this.live){
      const visible=Math.abs(x-item.x)<range+112 && Math.abs(z-item.z)<range+112
      if(item.visible!==visible){item.visible=visible;changed=true;this.onVisible(item.mesh,visible)}
      if(visible)visibleCount++
    }
    if(changed)this.setReady(false)
    if(!visibleCount){this.setReady(false);return}
    if(!this.ready){
      // Do not mask old palms until the ordinary mesh path has actually
      // submitted at least one needed replacement to the main-camera list.
      // New meshes remain enabled but shader-hidden while readiness is false.
      let ready=true
      for(const item of this.live)if(item.visible&&!item.mesh.isReady(true))ready=false
      const active=this.scene.getActiveMeshes()
      let drawable=false
      for(let i=0;i<active.length&&!drawable;i++){
        const mesh=active.data[i]
        if(mesh.name!=='Ultra palm canopy'||!mesh.isEnabled())continue
        const source=(mesh as Crown).sourceMesh
        drawable=source.subMeshes?.some(s=>s.effect?.isReady())??false
      }
      this.setReady(ready&&drawable)
    }
  }
  hide(){
    this.setReady(false)
    for(const item of this.live) if(item.visible){item.visible=false;this.onVisible(item.mesh,false)}
  }
  release(){
    this.hide()
    for(const item of this.live.reverse()){this.onRemove(item.mesh);if(!item.mesh.isDisposed())item.mesh.dispose(false,false)}
    this.live=[]
    for(const model of this.models)model?.dispose(false,false)
    this.models=[]
    this.state=0
  }
  stats(){return {palmSites:this.sites.length,palmGroups:new Set(this.live.map(x=>x.group)).size,palmGroupsVisible:new Set(this.live.filter(x=>x.visible).map(x=>x.group)).size,palmMeshes:this.live.length,palmMeshesVisible:this.live.filter(x=>x.visible).length,palmReady:this.ready,palmTier:this.state}}
}
