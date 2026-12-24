// The engine merges many shells into rendering batches; this counts real
// generated roadside plot recipes by semantic output, NOT meshes or every tower
// silhouette in the horizon. Comparable baseline counts are intentionally scoped.
import { Batch } from '../src/rendering/geometry'
import { lot } from '../src/rendering/streetscape'
import { lumenBlocks } from '../shared/lumen'
import { lumenParcels } from '../shared/lumenParcels'
import { roads } from '../shared/roads'
import { writeFileSync } from 'node:fs'
let urbanDetails=0
const kinds:Record<string,number>={}
let withGeometry=0
for(const [ri,r] of roads.entries()){
 for(let s=0;s<r.length;s+=24)for(const side of [-1,1]){
  const batch=new Batch(),kind=lot(batch,ri,s,side,()=>urbanDetails++)
  if(!batch.idx.length||!kind)continue
  kinds[kind]=(kinds[kind]??0)+1;withGeometry++
 }
}
const buildingCategories=['yard','venue','frontage','chalet','refinery','shed','hotel','cinema','arcade','conservatory','parkade','terminal','loft','studio','bazaar','terrace','palmhouse']
const out={
  generatedRoadsideLots:withGeometry,urbanDetailPlots:urbanDetails,roadsideBuildingBearingLots:buildingCategories.reduce((n,k)=>n+(kinds[k]??0),0),
  lumenParcelBuildings:lumenParcels(lumenBlocks).length,lumenInnerBlockFootprintM2:Math.round(lumenBlocks.reduce((a,b)=>a+(b.x1-b.x0)*(b.z1-b.z0),0)),
  lotKindCounts:kinds,scope:'Roadside lot() recipes and Lumen building parcels; excludes distant backdrop, standalone landmarks, shared shells, multi-structure complexes. Not total building meshes.'
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(out,null,2));console.log(JSON.stringify(out,null,2))
