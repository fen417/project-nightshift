// Private WebGL showroom fixture for actual vehicle/kit meshes and shaders.
// No new gameplay, UI entry, network or audio. No production import.
import { Engine } from '@babylonjs/core/Engines/engine'
import { Constants } from '@babylonjs/core/Engines/constants'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3,Vector4 } from '@babylonjs/core/Maths/math.vector'
import R from '#rapier'
import { Unit } from '../shared/police/unit'
import { CarView } from '../src/rendering/car'
import { Batch } from '../src/rendering/geometry'
import { policeKit } from '../src/rendering/pursuitProps'
import { responseFinish } from '../src/rendering/pursuitView'
import { vert,vehicle,city } from '../src/rendering/shaders'
import { liveryAtlas,plates } from '../src/rendering/livery'
import { settings } from '../src/settings'
import type { Build } from '../shared/catalog'
const optional=import.meta.glob('../src/rendering/policeAppearance.ts',{eager:true}) as Record<string,{policeVisualBuild?:(b:Build,tier:number)=>Build}>
const visual=(b:Build,tier:number)=>optional['../src/rendering/policeAppearance.ts']?.policeVisualBuild?.(b,tier)??b
const engine=new Engine(document.querySelector<HTMLCanvasElement>('#fleet')!,true,{preserveDrawingBuffer:true,stencil:false})
const scene=new Scene(engine); scene.clearColor=new Color4(.024,.033,.049,1)
const camera=new FreeCamera('studio',new Vector3(5,2.8,6.7),scene);camera.minZ=.05;camera.maxZ=45;camera.fov=.73
const blank=RawTexture.CreateRGBATexture(new Uint8Array([70,80,94,255]),1,1,scene,false,false,Texture.NEAREST_SAMPLINGMODE)
const atlas=liveryAtlas(scene);plates(atlas,['','Л110ДП','Л114ДП','Л118ДП']);atlas.update()
const zero=new Vector4(0,0,0,0), lamps=new Float32Array(72)
function mat(src:string,alpha=false){
 const shader=new ShaderMaterial('QA material',scene,{vertexSource:(src===vehicle?'#define VEHICLE\n':src===city?'#define DISTRICT\n':'')+vert,fragmentSource:src},{attributes:['position','uv','normal','color'],uniforms:['world','worldViewProjection','viewProjection','eye','time','weatherTier','climate','fillLight','airGlow','driver','cars','signals','beaconA','beaconB','unitPaint','mirrors','beamMount','beamPeerA','beamPeerB','mountPeerA','mountPeerB','streetLook','areaPractical','tailActivity','roadResidue','axleFrame','bayProbeOn','trim','damage','finish','sticker','plateSlot','tint','indoor','sideView','detailBlend','streetRange','roadTier','shadowOrigin','signalMask','probeCells','hasAggregate','environmentTier','airTier','covered','mirrorCut','spray','lightBars'],samplers:src===vehicle?['livery','groundLight','district','backView','probeTex','horizonTex','bayEnv']:['atlas','groundLight','probeTex','carShadow'],needAlphaBlending:alpha})
 shader.backFaceCulling=false
 for(const key of (src===vehicle?['livery','groundLight','district','backView','probeTex','horizonTex','bayEnv']:['atlas','groundLight','probeTex','carShadow']))shader.setTexture(key,key==='livery'?atlas:blank)
 shader.setVector3('fillLight',new Vector3(.44,.47,.54)).setVector3('airGlow',new Vector3(.12,.16,.23)).setVector3('eye',camera.position)
 for(const key of ['damage','signals','driver','beaconA','beaconB','beamMount','beamPeerA','beamPeerB','mountPeerA','mountPeerB','areaPractical','tailActivity','axleFrame','mirrorCut','spray','signalMask','shadowOrigin'])shader.setVector4(key,zero)
 shader.setVector4('climate',new Vector4(0,0,0,0)).setVector4('streetLook',new Vector4(0,1,0,0)).setVector4('roadResidue',new Vector4(-1,0,-1,-1)).setArray4('lightBars',lamps)
 shader.setFloat('indoor',1).setFloat('streetRange',50).setFloat('environmentTier',2).setFloat('probeCells',0).setFloat('bayProbeOn',0)
 return shader
}
const metal=mat(city), glow=mat(city,true);glow.alphaMode=Constants.ALPHA_ADD;glow.disableDepthWrite=true
const floor=new Batch();floor.quad([-10,0,-10],[-10,0,10],[10,0,10],[10,0,-10],0x263343,0);floor.mesh('floor',scene,metal)
await R.init?.();const world=new R.World({x:0,y:-9.8,z:0})
const fleet=Array.from({length:5},(_,tier)=>{
 const unit=new Unit(world,{x:0,z:0,yaw:0},tier,tier);unit.place({x:0,z:0,yaw:0},0,0,'patrol');unit.car.y=0
 const sm=mat(vehicle), fx=mat(city,true),b=visual(unit.car.build,tier)
 sm.setVector4('unitPaint',responseFinish(unit.car)).setFloat('tint',b.tint).setFloat('plateSlot',1).setFloat('finish',b.finish)
 const view=new CarView(scene,b,sm,metal,false,fx,undefined,undefined,undefined,false,tier)
 const kit=policeKit(unit)
 const body=kit.metal.mesh('equipment',scene,metal);body.parent=view.frame
 const red=kit.red.mesh('red',scene,metal),blue=kit.blue.mesh('blue',scene,metal)
 red.parent=blue.parent=view.frame
 const ruby=kit.ruby.mesh('ruby',scene,glow),ice=kit.ice.mesh('ice',scene,glow);ruby.parent=ice.parent=view.frame
 view.requestDetail(b,()=>{});view.root.setEnabled(false)
 return {unit,view,red,blue,ruby,ice,sm,fx}
})
const ready=()=>fleet.every(f=>f.view.detailState!=='waiting')
const timeout=performance.now()+20000
while(!ready()&&performance.now()<timeout){await new Promise(r=>setTimeout(r,40))}
if(!fleet.every(f=>f.view.detailState==='ready'))throw Error('Police GLBs not ready '+fleet.map(f=>f.view.detailState))
Object.assign(window,{fleetQA:async(tier:number,side='front',grade=2,active=false)=>{
 settings.quality=grade;settings.customActive=false
 const f=fleet[tier], u=f.unit, v=f.view
 for(const a of fleet)a.view.root.setEnabled(a===f)
 for(const m of v.detail.getChildMeshes())if(m.name==='plume')m.setEnabled(false)
 const pose=side==='side'?new Vector3(7.2,1.37,.05):side==='rear'?new Vector3(4.4,2.1,-5.8):new Vector3(4.6,2.3,5.7)
 camera.position.copyFrom(pose);camera.setTarget(new Vector3(0,u.car.spec.shape==='suv'?1.0:.78,0))
 for(const mat of [metal,glow,f.sm,f.fx])mat.setVector3('eye',camera.position)
 // Low/Medium traffic shell / actual GLB respectively. The production
 // renderer makes the same detailBlend choice by world distance.
 v.update(u.car,false,.24,grade===0?42:8,0,false)
 f.red.setEnabled(active);f.blue.setEnabled(false);f.ruby.setEnabled(active);f.ice.setEnabled(false)
 document.querySelector('#label')!.textContent=`${u.spec.name} · ${u.car.spec.name} / ${grade===0?'Proxy':'GLB'} · ${active?'маячок':'дежурство'}`
 scene.activeCamera=camera
 for(let i=0;i<3;i++){scene.render();await new Promise(r=>setTimeout(r,50))}
 await Promise.race([scene.whenReadyAsync(),new Promise((_,reject)=>setTimeout(()=>reject(Error("shader readiness timeout")),10000))]);const drawBefore=(engine as any)._drawCalls.current;scene.render();
 const gl=(engine as any)._gl;gl.finish()
 return {tier,side,grade,active,asset:v.detailState,triangles:scene.getActiveIndices()/3,draws:(engine as any)._drawCalls.current-drawBefore,glError:gl.getError()}
}})
