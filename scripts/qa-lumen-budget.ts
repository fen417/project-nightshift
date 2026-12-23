// Capture-free packed-asset/residency audit. Counts actual submitted arrays, not estimated FPS/VRAM.
import assert from 'node:assert/strict'
import { readFileSync,statSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { roads, distance, type Pose } from '../shared/roads'
import { collectRecipes } from './bake-districts'
import { detailTile,unpackTile } from '../src/rendering/detailPack'
import { DetailStream,worldBudgets } from '../src/rendering/detailStream'
const all=collectRecipes(), version=JSON.parse(readFileSync('package.json','utf8')).version,
 dir=resolve(process.argv[2] || 'dist','districts',version)
const local=all.filter(r=>r.id.startsWith('lumen-')),tileKeys=new Set(local.map(detailTile))
let maxInflated=0,totalZip=0
const data=new Map([...new Set(all.map(detailTile))].map(key=>{
 const file=resolve(dir,key+'.nsg'),b=gunzipSync(readFileSync(file))
 assert.ok(b.length<=12*1024*1024,'over cache limit '+key)
 if(tileKeys.has(key)){maxInflated=Math.max(maxInflated,b.length);totalZip+=statSync(file).size}
 return [key,unpackTile(Uint8Array.from(b).buffer)]
}))
const path:Pose[] = []
for(const [ri,reverse] of [[31,1],[28,1],[24,0],[32,0]] as const){
 const r=roads[ri], from= ri===28?r.length:ri===24?276:reverse?r.length:0,
 to= ri===28?182:ri===24?r.length:reverse?0:r.length
 for(let i=0;i<=Math.ceil(Math.abs(to-from)/4);i++) path.push(r.at(from+(to-from)*i/Math.max(1,Math.ceil(Math.abs(to-from)/4))))
}
for (let i=1;i<path.length;i++) assert.ok(distance(path[i-1],path[i])<4.01,'disconnected itinerary')
for(const tier of [0,1,2,3] as const){
 const ids=new Set<string>(), demandKeys=new Set<string>()
 const stream=new DetailStream(r=>{
  let bytes=0,triangles=0
  const parts=data.get(detailTile(r))!.get(r.id)!
  ids.add(r.id)
  for(const p of parts) if(p){bytes+=p.pos.byteLength+p.norm.byteLength+p.uv.byteLength+p.col.byteLength+p.idx.byteLength;triangles+=p.idx.length/3}
  return {bytes,triangles,show(){},dispose(){}}
 },r=>{demandKeys.add(detailTile(r));return true})
 for(const r of all) stream.register(r)
 let groups=0,bytes=0,tris=0,msec=0
 // Traverse the real road polyline at 60 km/h and 60 ticks/s, giving one ordinary upload chance per tick.
 for(const p of path) for(let f=0;f<14;f++){
  stream.update(p.x,p.z,tier,msec+=1000/60)
  const s=stream.stats()
  groups=Math.max(groups,s.resident);bytes=Math.max(bytes,s.geometryBytes);tris=Math.max(tris,s.triangles)
 }
 assert.ok(groups<=worldBudgets[tier].groups)
 assert.ok(bytes<=worldBudgets[tier].bytes)
 if(tier>0) assert.ok([...ids].some(x=>x.startsWith('lumen-upper'))&&[...ids].some(x=>x.startsWith('lumen-retail')))
 else assert.equal(demandKeys.size+ids.size,0)
 stream.update(0,0,0,msec+100)
 assert.equal(stream.stats().resident,0)
 console.log(JSON.stringify({tier,groups,bytes,tris,packedFilesRequested:demandKeys.size,distinctUploads:ids.size}))
}
console.log(JSON.stringify({recipes:local.length,footprintTiles:tileKeys.size,markedCompressed:totalZip,maxTileInflated:maxInflated,routeSteps:path.length}))
