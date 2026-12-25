import type { Batch, Point } from '../geometry'

/** Existing tree/hedge location and crown envelope. The original mesh is never
 * removed; High/Ultra only fill nearby crowns with a spatial detail layer. */
export type CanopySite={foot:Point;height:number;width:number;species:number;yaw:number;solid?:boolean}
type Note={site:CanopySite;anchors:number[]}
const notes=new WeakMap<Batch,Map<string,Note>>()
export const canopyKey=(s:CanopySite)=>s.foot.map((n,i)=>Math.round(n*(i===1?4:40))).join(':')
export function noteCanopy(batch:Batch,site:CanopySite,anchor?:number){
  if(site.height<.25||site.species<0||site.species>3)return
  let list=notes.get(batch)
  if(!list)notes.set(batch,list=new Map())
  const key=canopyKey(site),prior=list.get(key)
  if(!prior)list.set(key,{site,anchors:anchor===undefined?[]:[anchor]})
  else{
    if(anchor!==undefined)prior.anchors.push(anchor)
    if(prior.site.solid&&!site.solid)prior.site=site
  }
}
export function takeCanopies(batch:Batch){
  const list=notes.get(batch)
  if(!list)return []
  notes.delete(batch)
  // Lot conform() can contract an entire plot in XZ AFTER the cards are
  // emitted. Recover each actual centre and conservative envelope from the
  // final quad positions, not the pre-conform authored address.
  return [...list.values()].map(({site,anchors})=>{
    if(!anchors.length)return site
    let x=0,y=0,z=0,width=Infinity,yaw=site.yaw
    const {pos}=batch
    for(let n=0;n<anchors.length;n++){
      const i=anchors[n]
      if(i+11>=pos.length)return site
      x+=(pos[i]+pos[i+3]+pos[i+6]+pos[i+9])*.25
      y+=(pos[i+1]+pos[i+4]+pos[i+7]+pos[i+10])*.25
      z+=(pos[i+2]+pos[i+5]+pos[i+8]+pos[i+11])*.25
      const dx=pos[i+3]-pos[i],dz=pos[i+5]-pos[i+2]
      width=Math.min(width,Math.hypot(dx,dz))
      if(!n)yaw=Math.atan2(-dz,dx)
    }
    const n=anchors.length
    return {...site,foot:[x/n,y/n-site.height*.475,z/n] as Point,width,yaw}
  })
}
