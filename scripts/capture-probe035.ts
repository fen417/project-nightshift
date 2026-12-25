// Tiny real-WebGL fixture: production height caster, receiver visibility and
// harbour capture scheduling. No gameplay state modification or audio.
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { LocalCarShadow } from '../src/rendering/localCarShadow'
import { CaptureVisibility } from '../src/rendering/captureVisibility'
import { HarbourWater } from '../src/rendering/harbourWater'
import { Batch } from '../src/rendering/geometry'
import type { Car } from '../shared/physics'
import type { CarView } from '../src/rendering/car'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'

export async function probe(){
 const canvas = document.querySelector<HTMLCanvasElement>('canvas')!
 const engine=new Engine(canvas,false,{preserveDrawingBuffer:true})
 const scene=new Scene(engine),camera=new FreeCamera('test',new Vector3(0,5,-9),scene)
 camera.setTarget(Vector3.Zero());camera.minZ=.045;camera.maxZ=4300;camera.fov=1
 const shader=new ShaderMaterial('receiver',scene,{vertexSource:'precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;void main(){gl_Position=worldViewProjection*vec4(position,1.);}',fragmentSource:'precision highp float;void main(){gl_FragColor=vec4(.2,.4,.6,1.);}'},{attributes:['position'],uniforms:['worldViewProjection','shadowOrigin'],samplers:['carShadow']})
 shader.backFaceCulling=false
 try{
   const street=new Batch()
   // Six rejected quads for each solid quad, actual packed source colors.
   for(let k=0;k<3;k++){
     street.quad([k*2,2,0],[k*2+1,2,0],[k*2+1,2,1],[k*2,2,1],0xFFFFFF,0)
     for(let j=0;j<6;j++)street.quad([k*2,3+j*.1,j],[k*2+1,3+j*.1,j],[k*2+1,3+j*.1,1+j],[k*2,3+j*.1,1+j],0xFFFFFF,2)
   }
   const block=street.mesh('block',scene,shader,'static');block.freezeWorldMatrix()
   const bodyBatch=new Batch();bodyBatch.box([0,1,0],2,1,4,0xFF0000)
   const body=bodyBatch.mesh('panels',scene,shader)
   const car={x:0,y:0,z:0,body:{isEnabled:()=>true}} as unknown as Car
   const views=[{shadowBody:()=>body} as unknown as CarView]
   const sh=new LocalCarShadow(scene,shader,2)
   const internal=sh as unknown as {target:RenderTargetTexture,compact:Map<Mesh,Mesh|null>}
   const t=internal.target, next=()=>new Promise<void>(r=>setTimeout(r,15))
   let draws=0;t.onAfterRenderObservable.add(()=>draws++)
   for(let i=0;i<10;i++){sh.update([car],views,2,car,true);scene.render();await next()}
   await scene.whenReadyAsync()
   sh.update([car],views,2,car,true);scene.render()
   const compact=internal.compact, proxy=compact.get(block), cp=await t.readPixels()
   if(!proxy||proxy===block||!cp)throw Error('missing compact caster')
   const active=scene.getActiveMeshes().data.slice(0,scene.getActiveMeshes().length)
   if(active.includes(proxy))throw Error('shadow-only mesh leaked into main camera')
   const initial=draws;for(let i=0;i<5;i++){sh.update([car],views,2,car,false);scene.render()}
   const reused=draws-initial
   internal.compact=new Map();t.refreshRate=1;sh.update([car],views,2,car,false);scene.render()
   const original=await t.readPixels()
   if(!original)throw Error('missing original texture')
   const a=new Uint8Array(cp.buffer,cp.byteOffset,cp.byteLength), b=new Uint8Array(original.buffer,original.byteOffset,original.byteLength)
   let mismatch=0, nonzero=0;for(let i=0;i<a.length;i++){if(a[i]!==b[i])mismatch++;if(i%4!==3&&a[i])nonzero++}
   internal.compact=compact;t.refreshRate=0;sh.update([car],views,2,car,false);scene.render()
   const prior=draws;body.position.x+=.5;sh.update([car],views,2,car,false);scene.render()
   const moved=draws-prior
   // Babylon's once-only render target must be invalidated on restore even
   // with an unchanged signature. Verify the restored texture against the
   // actual pre-loss caster pixels, when the driver exposes the extension.
   const gl=(engine as unknown as {_gl:WebGL2RenderingContext})._gl, lose=gl.getExtension('WEBGL_lose_context')
   let restored: {captures:number,mismatch:number} | null=null
   if(lose){
     const pixels=await t.readPixels()
     if(!pixels)throw Error('missing pre-loss shadow texture')
     const lost=new Promise<void>(r=>engine.onContextLostObservable.addOnce(()=>r()))
     const reset=new Promise<void>(r=>engine.onContextRestoredObservable.addOnce(()=>r()))
     lose.loseContext()
     await Promise.race([lost,new Promise((_,reject)=>setTimeout(()=>reject(Error('context lost timeout')),15000))])
     await next();lose.restoreContext()
     await Promise.race([reset,new Promise((_,reject)=>setTimeout(()=>reject(Error('context restore timeout')),18000))])
     const before=draws
     for(let i=0;i<6;i++){sh.update([car],views,2,car,false);scene.render();await next()}
     const after=await t.readPixels()
     if(!after)throw Error('missing restored shadow texture')
     const oldData=new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength)
     const newData=new Uint8Array(after.buffer,after.byteOffset,after.byteLength)
     let diff=0;for(let i=0;i<oldData.length;i++)if(oldData[i]!==newData[i])diff++
     restored={captures:draws-before,mismatch:diff}
   }
   // Main camera's current projection and 112-metre shader cutoff. Use a
   // real static road receiver with its own shader material.
   const roadMat=shader.clone('road-fixture')
   const roadBatch=new Batch();roadBatch.quad([-2,0,4],[-2,0,10],[2,0,10],[2,0,4],0xFFFFFF,1)
   const road=roadBatch.mesh('tarmac',scene,roadMat);road.freezeWorldMatrix()
   const roadVisibility=new CaptureVisibility()
   const updateRoad=(z:number,tz:number)=>{camera.position.set(0,1,z);camera.setTarget(new Vector3(0,0,tz));roadVisibility.refresh(camera);return roadVisibility.road(scene,roadMat,camera.position)}
   const roadCases=[updateRoad(0,7),updateRoad(0,-7),updateRoad(-130,7),updateRoad(0,7)]
   // Water's selected plane is inside this camera's front rectangle, then
   // behind it without changing distance or quality. An absent target must
   // rejoin in the first returning frame.
   const fallback=RawTexture.CreateRGBATexture(new Uint8Array([1,2,3,255]),1,1,scene,false,false,Texture.NEAREST_SAMPLINGMODE)
   const mirror=new MirrorTexture('road-fixture',32,scene,false)
   const water=new HarbourWater(scene,fallback,()=>{})
   const visibility=new CaptureVisibility()
   const updateWater=(tz:number)=>{
     camera.position.set(160,3,-180);camera.setTarget(new Vector3(160,-4,tz));visibility.refresh(camera)
     water.update(160,-180,2,mirror,visibility)
     return scene.customRenderTargets.some(t=>t.name==='Quay reflection')
   }
   const quay=[updateWater(-310),updateWater(-90),updateWater(-310)]
   const compactTris=proxy.getTotalIndices()/3;water.release();sh.dispose();mirror.dispose();fallback.dispose()
   return {renderer:engine.getGlInfo().renderer,sourceTris:block.getTotalIndices()/3,compactTris,
     pixelBytes:a.length,nonzero,mismatch,reused,moved,restored,roadCases,quay,glError:(engine as unknown as {_gl:WebGL2RenderingContext})._gl.getError()}
 }finally{scene.dispose();engine.dispose()}
}
