// Compare the actual authored splines, route metadata, and GPS graph across revisions.
// Positive geometry results are not a substitute for drive/visual testing.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve,join } from 'node:path'
import { writeFileSync } from 'node:fs'
const [base,candidate,out]=process.argv.slice(2)
if(!base||!candidate||!out)throw Error('Usage: node --import tsx scripts/qa-world-compatibility.ts BASE_DIR CANDIDATE_DIR OUTPUT_JSON')
async function from(root:string,p:string){return import(pathToFileURL(resolve(root,p)).href)}
const [[old,oldRace,oldNet],[next,newRace,newNet,nextGraph]]=await Promise.all([
 Promise.all([from(base,'shared/roads.ts'),from(base,'shared/race.ts'),from(base,'shared/network.ts')]),
 Promise.all([from(candidate,'shared/roads.ts'),from(candidate,'shared/race.ts'),from(candidate,'shared/network.ts'),from(candidate,'shared/roadGraph.ts')]),
])
const roadErrors:unknown[]=[], eventErrors:unknown[]=[], gateChanges:unknown[]=[], seamErrors:unknown[]=[]
const gap=(a:any,b:any)=>Math.hypot(a.x-b.x,a.z-b.z)
const turn=(a:any,b:any)=>Math.abs(Math.atan2(Math.sin(a.yaw-b.yaw),Math.cos(a.yaw-b.yaw)))
let roadChecks=0,eventChecks=0,gateChecks=0
for(const [id,r] of old.roads.entries()){
 const q=next.roads[id];if(!q){roadErrors.push({id,problem:'missing existing road'});continue}
 if(old.roadNames[id]!==next.roadNames[id]||q.length<r.length-.001||q.loop!==r.loop||q.halfWidth!==r.halfWidth)
   roadErrors.push({id,problem:'address metadata changed',old:[old.roadNames[id],r.length,r.loop,r.halfWidth],candidate:[next.roadNames[id],q.length,q.loop,q.halfWidth]})
 const n=Math.ceil(r.length/5);let maxDelta=0,maxYaw=0
 for(let i=0;i<=n;i++)for(const lane of [-4,0,4]){
   const s=i/n*r.length,u=r.at(s,lane),v=q.at(s,lane)
   maxDelta=Math.max(maxDelta,gap(u,v));maxYaw=Math.max(maxYaw,turn(u,v));roadChecks++
 }
 if(maxDelta>.001||maxYaw>.001)roadErrors.push({id,maxDelta,maxYaw,problem:'legacy saved address drift'})
}
for(const [id,e] of oldRace.events.entries()){
 const f=newRace.events[id];if(!f){eventErrors.push({id,problem:'missing legacy event'});continue}
 const keys=['title','kind','start','length','target','reward','area','laps','traffic','closures','crown']
 const changes=keys.filter(k=>JSON.stringify(e[k])!==JSON.stringify(f[k]))
 if(changes.length)eventErrors.push({id,changes,problem:'legacy event metadata'})
 const r=e.route??old.ring,q=f.route??next.ring
 const n=Math.ceil(e.length/5);let maxDelta=0,maxYaw=0
 for(let i=0;i<=n;i++){const s=i/n*e.length,u=r.at(e.start+s),v=q.at(f.start+s);maxDelta=Math.max(maxDelta,gap(u,v));maxYaw=Math.max(maxYaw,turn(u,v));eventChecks++}
 if(maxDelta>.001||maxYaw>.001)eventErrors.push({id,maxDelta,maxYaw,problem:'legacy course geometry'})
 const a=new oldRace.Run(e),b=new newRace.Run(f)
 if(a.gates.length!==b.gates.length || a.gates.some((x:number,i:number)=>Math.abs(x-b.gates[i])>.0001))eventErrors.push({id,problem:'legacy timing stations changed'})
 // measureGate is independent of the visible minimap; same route must retain gate cuts.
 const oldGate=await from(base,'shared/raceGates.ts'),newGate=await from(candidate,'shared/raceGates.ts')
 for(let i=0;i<a.gates.length;i++){const x=oldGate.measureGate(r,e.start,a.gates[i]),y=newGate.measureGate(q,f.start,b.gates[i]);gateChecks++
  if(gap(x,y)>.001||Math.abs(x.left-y.left)>.01||Math.abs(x.right-y.right)>.01||x.ri!==y.ri)gateChanges.push({id,i,left:[x.left,y.left],right:[x.right,y.right],roads:[x.ri,y.ri]})
 }
}
const graph=next.connections.map((con:any[],node:number)=>({node,arms:con.map(x=>x.ri),gap:Math.max(...con.map(s=>gap(s.road.at(s.s),next.junctions[node])))}))
for(const g of graph) if(g.gap>1.5)seamErrors.push(g)
// Broad-phase x/z grid of geometric centerline crossings, compared with
// junction definitions. Baseline omissions are retained separately (e.g. bridges).
function intersections(data:any){
 const buckets=new Map<string,any[]>(),seen=new Set<string>(),result=new Map<string,{roads:number[],x:number,z:number}>(),cell=40
 const cross=(x:number,y:number,z:number,w:number)=>x*w-y*z
 function handle(a:any,b:any){
  if(a.ri===b.ri)return
  const segId=a.ri<b.ri?a.id+'/'+b.id:b.id+'/'+a.id
  if(seen.has(segId))return;seen.add(segId)
  const den=cross(a.dx,a.dz,b.dx,b.dz)
  if(Math.abs(den)<1e-7)return
  const vx=b.x-a.x,vz=b.z-a.z,u=cross(vx,vz,b.dx,b.dz)/den,v=cross(vx,vz,a.dx,a.dz)/den
  if(u<0||u>1||v<0||v>1)return
  const x=a.x+a.dx*u,z=a.z+a.dz*u
  if(data.connections.some((con:any[],i:number)=>con.some(c=>c.ri===a.ri)&&con.some(c=>c.ri===b.ri)&&gap({x,z},data.junctions[i])<4))return
  const p=[a.ri,b.ri].sort((i,j)=>i-j)
  const id=p.join('/')+':'+Math.round(x/3)+','+Math.round(z/3)
  result.set(id,{roads:p,x:Math.round(x*100)/100,z:Math.round(z*100)/100})
 }
 for(const [ri,r] of data.roads.entries()){
  for(let i=1;i<r.samples.length;i++){
   const a=r.samples[i-1],b=r.samples[i],s={ri,id:ri+':'+i,x:a.x,z:a.z,dx:b.x-a.x,dz:b.z-a.z}
   for(let x=Math.floor(Math.min(a.x,b.x)/cell);x<=Math.floor(Math.max(a.x,b.x)/cell);x++)
    for(let z=Math.floor(Math.min(a.z,b.z)/cell);z<=Math.floor(Math.max(a.z,b.z)/cell);z++){
     const k=x+':'+z,bucket=buckets.get(k)??[]
     for(const t of bucket)handle(t,s)
     bucket.push(s);buckets.set(k,bucket)
    }
  }
 }
 return [...result.values()]
}
const previousCrossings=intersections(old),newCrossings=intersections(next)
const uncoveredCrossings=newCrossings.filter(v=>!previousCrossings.some(p=>JSON.stringify(p.roads)===JSON.stringify(v.roads)&&gap(v,p)<3.01))
const oldVenueChanges=oldNet.venues.flatMap((id:number,i:number)=>id===newNet.venues[i]?[]:[{i,before:id,after:newNet.venues[i]}])
const report={roadChecks,eventChecks,gateChecks,roadErrors,eventErrors,gateChanges,seamErrors,oldVenueChanges,
 baselineUnmappedCrossings:previousCrossings,candidateUnmappedCrossings:newCrossings,newUnmappedCrossings:uncoveredCrossings,
 courseVersion:[oldNet.courseVersion,newNet.courseVersion],networkVersion:[oldNet.networkVersion,newNet.networkVersion],
 caveat:'Unmapped centerline crossings are investigation points, not automatically defects (possible grade separation).'}
writeFileSync(out,JSON.stringify(report,null,2));console.log(JSON.stringify({...report,baselineUnmappedCrossings:previousCrossings.length,candidateUnmappedCrossings:newCrossings.length},null,2))
assert.equal(roadErrors.length+eventErrors.length+oldVenueChanges.length,0,'legacy identity or geometry changed')
