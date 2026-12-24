// Comparable data census. This is a sampled road graph, NOT a browser screenshot.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { roads, roadNames, connections, junctions } from '../shared/roads'
import { routeSegments, exits } from '../shared/roadGraph'
import { events } from '../shared/race'
import { venues } from '../shared/network'
import { isLumenRoad, lumenBlocks } from '../shared/lumen'
import { lumenParcels } from '../shared/lumenParcels'
import { execFileSync } from 'node:child_process'
const out=process.argv[2]
if(!out)throw new Error('node --import tsx scripts/qa-world-census.ts OUTPUT_DIRECTORY')
mkdirSync(out,{recursive:true})
const deg=connections.map((_,i)=>exits(i).length)
const contact=connections.map((c,i)=>c.some(s=>isLumenRoad(s.ri))&&c.some(s=>!isLumenRoad(s.ri))?i:-1).filter(i=>i>=0)
const lines=roads.map((r,i)=>{
  assert.ok(r.length>0 && Number.isFinite(r.length), 'length on road '+i)
  const n=Math.ceil(r.length/6)
  return Array.from({length:n+1},(_,j)=>r.at(j/n*r.length))
})
let pairs=0
for(let i=0;i<roads.length;i++)for(let j=0;j<roads.length;j++)if(i!==j){
 const route=routeSegments({ri:i,s:roads[i].length*.33},{ri:j,s:roads[j].length*.67})
 assert.ok(route.length && route.every(r=>Number.isFinite(r.length)&&r.length>0),'no GPS '+i+'>'+j)
 pairs++
}
assert.equal(roadNames.length,roads.length)
assert.ok(venues.every(id=>id>=0&&id<events.length),'invalid network event')
const metadata={revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  roads:roads.length, metres:Math.round(roads.reduce((a,r)=>a+r.length,0)), junctions:deg.filter(d=>d>=3).length,
  degrees:Object.fromEntries([...new Set(deg)].sort().map(n=>[n,deg.filter(d=>d===n).length])),
  lumenBlocks:lumenBlocks.length,lumenBuildingParcels:lumenParcels(lumenBlocks).length,
  lumenGatewayNodes:contact,events:events.length,onlineRoutes:venues.length, reachableOrderedPairs:pairs,
  roadNames,eventTitles:events.map(e=>e.title),source:'world geometry and shortest paths, not visual or driving tests'}
writeFileSync(join(out,'world.json'),JSON.stringify(metadata,null,2))
for(const [name,box] of [['atlas',[-2000,-2200,4000,4200]],['lumen',[-1560,850,1240,1050]]] as const){
 const width=box[2]/300,col= (ri:number) => isLumenRoad(ri)?'#55ddc8':ri<22?'#a3b6cb':'#ffc678'
 const paths=lines.map((p,ri)=>'<polyline fill="none" stroke="'+col(ri)+'" stroke-width="'+width+'" points="'+p.map(t=>t.x.toFixed(1)+','+(-t.z).toFixed(1)).join(' ')+'"/>').join('\n')
 const blocks=lumenBlocks.map(b=>'<rect x="'+b.x0+'" y="'+(-b.z1)+'" width="'+(b.x1-b.x0)+'" height="'+(b.z1-b.z0)+'" fill="#21505d" />').join('')
 const dots=junctions.map((p,i)=>deg[i]>=3?'<circle cx="'+p.x+'" cy="'+(-p.z)+'" r="'+width*1.22+'" fill="'+(contact.includes(i)?'#ff8a55':'#eef4f8')+'"/>':'').join('')
 writeFileSync(join(out,name+'-diagram.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+box.join(' ')+'"><rect x="'+box[0]+'" y="'+box[1]+'" width="'+box[2]+'" height="'+box[3]+'" fill="#101a29"/>'+blocks+paths+dots+'</svg>')
}
console.log(JSON.stringify({...metadata,roadNames:undefined,eventTitles:undefined}))
if(process.argv[3]){
  const {readFileSync}=await import('node:fs')
  const previous=JSON.parse(readFileSync(process.argv[3],'utf8'))
  const delta=Object.fromEntries((['roads','metres','junctions','lumenBlocks','lumenBuildingParcels','events','onlineRoutes','reachableOrderedPairs'] as const).map(k=>[k,metadata[k]-previous[k]]))
  writeFileSync(join(out,'world-delta.json'),JSON.stringify({from:previous.revision,to:metadata.revision,delta,oldEventTitleChanges:previous.eventTitles.flatMap((title:string,i:number)=>title===metadata.eventTitles[i]?[]:[{id:i,from:title,to:metadata.eventTitles[i]}])},null,2))
}
