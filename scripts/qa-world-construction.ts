import '@babylonjs/core/Meshes/instancedMesh'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { buildCity } from '../src/rendering/city'
import { GroundLight } from '../src/rendering/groundLight'
import { createHash } from 'node:crypto'
const engine = new NullEngine(), scene = new Scene(engine)
const mats=Array.from({length:5},(_,i)=>new StandardMaterial('m'+i,scene))
const light=new GroundLight(1152)
const t=performance.now()
const stream=buildCity(scene,mats[0] as any,mats[1] as any,mats[2] as any,mats[3] as any,light,mats[4] as any)
const elapsed=performance.now()-t
const hash=createHash('sha256')
let vertices=0,triangles=0
for(const mesh of scene.meshes){
 vertices+=mesh.getTotalVertices();triangles+=mesh.getTotalIndices()/3
 hash.update(mesh.name+';'+mesh.getTotalVertices()+';'+mesh.getTotalIndices()+';')
 for(const key of ['position','normal','color','uv']){
  const data=mesh.getVerticesData(key)
  if(data)hash.update(Buffer.from(Float32Array.from(data).buffer))
 }
 const ix=mesh.getIndices();if(ix)hash.update(Buffer.from(Uint32Array.from(ix).buffer))
}
hash.update(light.pixels);hash.update(Buffer.from(light.lamps.snapshot().buffer))
const signature=hash.digest('hex')
console.log(JSON.stringify({elapsed,vertices,triangles,meshes:scene.meshes.length,recipes:stream.stats().recipes,hash:signature}))
if(process.env.NS_WORLD_EXPECT_HASH&&signature!==process.env.NS_WORLD_EXPECT_HASH)throw Error('world geometry/light signature changed')
scene.dispose();engine.dispose()
