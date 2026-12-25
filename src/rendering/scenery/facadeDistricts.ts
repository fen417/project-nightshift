import { areaOf, offset, roads } from '../../../shared/roads'
import { edge, facilities, facilityModel, hideouts, yardAt } from '../../../shared/curbs'
import { isLumenRoad } from '../../../shared/lumen'
import { hasFrontageLot, lot } from '../streetscape'
import { blockUse } from '../blocks'
import { Batch } from '../geometry'
import { GroundLight } from '../groundLight'
import type { Landscape } from './kit'
import { roadsidePlan } from './roadsidePlan'
import { roadsideLot } from './roadsideInfill'
import { addFacadeProfiles } from './facadeProfiles'

type Plot={ri:number;s:number;side:number;pocket?:{depth:number;industrial:boolean}}
const coastRoads=new Set([10,11,13])

/** Add only non-Liora road lots (including the actual upland chalets,
 * workshops, terrace/palmhouse frontages and built outer-road pockets).
 * Existing central Liora/Lumen recipes already carry their own same profiles.
 * Register metadata on Low; rebuild the original CPU shell only inside a
 * Medium+ detail callback or the build-time district encoder. */
export function registerOuterFacadeProfiles(ctx: Pick<Landscape,'detail'>) {
  const groups=new Map<string,Plot[]>()
  const add=(p:Plot)=>{
    const key=p.ri+'-'+Math.floor(p.s/144)
    const list=groups.get(key)
    if(list)list.push(p);else groups.set(key,[p])
  }
  for(const [ri,r] of roads.entries()){
    if(isLumenRoad(ri))continue
    for(let s=0;s<r.length;s+=24)for(const side of [-1,1]){
      if(!hasFrontageLot(ri,s,side))continue
      const area=areaOf(ri,s),use=blockUse(ri,s,side,area)
      if(area===2&&use!=='chalet'&&!coastRoads.has(ri))continue
      if(area===3&&use!=='shed')continue
      if(ri<14&&area<2&&!coastRoads.has(ri))continue
      add({ri,s,side})
    }
  }
  // The original fuel/service addresses bypass the urban-lot callback.
  // Include every existing depot and yard without proposing any new footprint.
  for(const p of [...facilities,...hideouts])add({ri:p.ri,s:p.s,side:p.side})
  for(const [ri,plots] of roadsidePlan)for(const [s,side,size,family] of plots){
    if(![0,1,3,4,6].includes(family))continue
    add({ri,s,side,pocket:{depth:size?16:10,industrial:family===3||family===4}})
  }
  for(const [key,plots] of groups){
    const road=roads[plots[0].ri]
    const mid=(Math.min(...plots.map(p=>p.s))+Math.max(...plots.map(p=>p.s)))*.5
    const centre=road.at(mid)
    const radius=12+Math.max(...plots.map(p=>{
      const q=road.at(p.s,p.side*(road.halfWidth+34))
      return Math.hypot(q.x-centre.x,q.z-centre.z)
    }))
    for(const tier of [1,2] as const)ctx.detail({
      id:'facade-periphery-'+key+'-'+tier,x:centre.x,z:centre.z,radius,
      minTier:tier,reach:tier===1?146:88,
      build(b){
        // Tiny offline/fallback light collector just satisfies the original
        // roadside builder API. It never touches the real scene light atlas.
        const scratchLight=new GroundLight(1)
        for(const p of plots){
          const source=new Batch()
          if(p.pocket){
            const k=roadsideLot(source,scratchLight,p.ri,p.s,p.side)
            if(!k?.shell)continue
            const q=road.at(p.s,p.side*(Math.abs(edge(p.ri,p.s,p.side))+7.2))
            q.yaw+=p.side*Math.PI*.5
            addFacadeProfiles(b,source,q,p.pocket.depth,tier,p.pocket.industrial?'industrial':'urban')
          }else{
            let central=false
            const k=lot(source,p.ri,p.s,p.side,()=>{central=p.ri<14})
            if(central||!k||['forest','port','crane','refinery','coppice','promenade'].includes(k))continue
            const q=road.at(p.s,p.side*(road.halfWidth+18.5));q.yaw+=p.side*Math.PI*.5
            const yard=k==='yard'?yardAt(p.ri,p.s,p.side,.1):undefined
            const front=yard?{...yard.point,yaw:q.yaw}:k==='venue'?
              offset(facilityModel(p.ri,p.s,p.side),0,-12):offset(q,0,-12.31)
            addFacadeProfiles(b,source,front,k==='chalet'?15:k==='terrace'?20:24,tier,
              k==='chalet'?'timber':k==='shed'||k==='yard'||k==='venue'?'industrial':k==='terrace'?'resort':'urban')
          }
        }
      },
    })
  }
}
