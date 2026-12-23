// Same canonical legacy positions on two different releases; measures Node CPU only, not browser FPS.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Road } from '../shared/roads'
type Graph=typeof import('../shared/roadGraph')
async function bench(folder:string) {
 const get=async(name:string)=>import(pathToFileURL(resolve(folder,'shared',name+'.ts')).href)
 const {roads}=await get('roads') as {roads:Road[]}, {closest}=await get('roadGraph') as Graph
 const poses=roads.slice(0,22).flatMap((r,ri)=>Array.from({length:80},(_,i)=>({p:r.at((i+.5)*r.length/80,Math.sin(i)*3.1),ri})))
 const ms:number[]=[]
 let fingerprint=0
 for(let pass=0;pass<8;pass++){
  const start=performance.now();let sum=0
  for (const {p,ri} of poses){const a=closest(p,ri);sum+=a.ri*100000+Math.round(a.s*1000)}
  if(pass) ms.push(performance.now()-start)
  fingerprint=sum
 }
 ms.sort((a,b)=>a-b)
 return {roads:roads.length,queries:poses.length,medianMs:+ms[3].toFixed(2),fingerprint}
}
const a=await bench(process.argv[2]||'.'), b=await bench(process.argv[3]||'.')
assert.equal(a.fingerprint,b.fingerprint)
console.log(JSON.stringify({baseline:a,expanded:b}))
