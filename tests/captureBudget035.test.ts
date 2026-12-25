import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { Plane } from '@babylonjs/core/Maths/math.plane'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'
import { CaptureVisibility, intersectsCapture, receiverWithin, scheduleCapture } from '../src/rendering/captureVisibility'
import { compactStreetCaster, HeightCaptureSignature } from '../src/rendering/shadowCapture'
import { firstRunTier, adaptScale, renderScale, displayScale } from '../src/rendering/renderBudget'

test('receiver culling retains even partial/near-plane intersections, range endpoints and unknowns', () => {
  const pl = [new Plane(1,0,0,0)]
  const box = (x0:number,x1:number) => [{x:x0,y:0,z:0},{x:x1,y:0,z:0}] as const
  assert.equal(intersectsCapture(pl,...box(-3,-1)),false)
  assert.equal(intersectsCapture(pl,...box(-3,.01)),true)
  assert.equal(intersectsCapture(pl,...box(-3,-.2)),true)
  assert.equal(intersectsCapture(pl,...box(NaN,NaN)),true)
  const eye = {x:0,y:0,z:0}
  assert.equal(receiverWithin(eye,...box(112,200),112),true)
  assert.equal(receiverWithin(eye,...box(113,200),112),false)
  assert.equal(receiverWithin(eye,...box(-200,0),112),true)
})
test('capture frustum uses this frame camera turn, not stale scene matrices', () => {
  const engine = new NullEngine({renderWidth:1280,renderHeight:720,textureSize:512,deterministicLockstep:false,lockstepMaxSteps:4})
  const scene = new Scene(engine)
  try {
    const camera = new FreeCamera('qa',new Vector3(0,1,0),scene)
    camera.minZ=.045;camera.maxZ=4300;camera.fov=1
    camera.setTarget(new Vector3(0,1,10))
    const visible = new CaptureVisibility()
    visible.refresh(camera)
    const front = [{x:-1,y:0,z:2},{x:1,y:2,z:10}] as const
    const rear = [{x:-1,y:0,z:-10},{x:1,y:2,z:-2}] as const
    assert.equal(visible.box(...front),true)
    assert.equal(visible.box(...rear),false)
    assert.equal(visible.box({x:-1,y:0,z:-.2},{x:1,y:2,z:.1}),true)
    // Rotate without rendering in between; the newly visible receiver needs
    // an immediate fresh target before this frame's scene.render.
    camera.setTarget(new Vector3(0,1,-10))
    visible.refresh(camera)
    assert.equal(visible.box(...front),false)
    assert.equal(visible.box(...rear),true)
  } finally { scene.dispose();engine.dispose() }
})
test('a hidden reflection is removed but re-entry triggers a fresh frame exactly once', () => {
  let resets=0
  const target = {resetRefreshCounter:()=>resets++} as unknown as RenderTargetTexture
  const scene = {customRenderTargets:[]} as unknown as Scene
  scheduleCapture(scene,target,true)
  scheduleCapture(scene,target,true)
  assert.equal(resets,1)
  assert.deepEqual(scene.customRenderTargets,[target])
  scheduleCapture(scene,target,false)
  scheduleCapture(scene,target,false)
  assert.equal(scene.customRenderTargets.length,0)
  scheduleCapture(scene,target,true)
  assert.equal(resets,2)
  assert.deepEqual(scene.customRenderTargets,[target])
})
test('compacted street caster preserves mixed triangles, order and valid alpha tags', () => {
  const positions=Float32Array.from({length:36},(_,i)=>i-.51)
  const colors=new Float32Array(48)
  // p0-p2 rejected, p3-p5 mixed (p3 casts), p6-p8 rejected, p9-p11 solid.
  const tags=[2,2,2,32,2,2,29,30,31,0,11,54]
  tags.forEach((a,i)=>colors[4*i+3]=a)
  const result=compactStreetCaster(positions,colors,Uint16Array.from({length:12},(_,i)=>i))
  assert.ok(result)
  assert.deepEqual([...result.indices],[0,1,2,3,4,5])
  assert.deepEqual([...result.positions],[...positions.slice(9,18),...positions.slice(27,36)])
  assert.deepEqual([...result.colors.filter((_,i)=>i%4===3)],[32,2,2,0,11,54])
  assert.equal(compactStreetCaster(positions,colors,Uint16Array.from([3,4,5,9,10,11])),undefined)
})
test('height map only reuses exact origin, world transform and immutable caster data', () => {
  const engine=new NullEngine(),scene=new Scene(engine)
  const body=new Mesh('panels',scene),v=new VertexData()
  v.positions=[0,0,0,1,0,0,0,1,0];v.indices=[0,1,2];v.applyToMesh(body)
  const stamp=new HeightCaptureSignature(),o=new Vector4(0,0,0,58)
  try {
    assert.equal(stamp.changed(o,[body]),true)
    assert.equal(stamp.changed(o,[body]),false)
    body.position.x=.0005
    assert.equal(stamp.changed(o,[body]),true)
    assert.equal(stamp.changed(o,[body]),false)
    body.setVerticesData('position',[0,0,0,2,0,0,0,1,0])
    assert.equal(stamp.changed(o,[body]),true)
    assert.equal(stamp.changed(o,[body]),false)
    o.y=1
    assert.equal(stamp.changed(o,[body]),true)
    body.setEnabled(false)
    assert.equal(stamp.changed(o,[body]),true)
    body.setVerticesData('position',[0,0,0,2,0,0,0,1,0],true)
    assert.equal(stamp.changed(o,[body]),true)
    assert.equal(stamp.changed(o,[body]),true)
    assert.equal(stamp.changed(o,[]),true)
    assert.equal(stamp.changed(o,[]),false)
  } finally {scene.dispose();engine.dispose()}
})

test('real ANGLE UHD610 adapter gets existing Low automatic 30-ish FPS budget, not a forced custom downgrade', () => {
  const q=firstRunTier('ANGLE (Intel, Intel(R) UHD Graphics 610 (0x00009BA8) Direct3D11 vs_5_0 ps_5_0, D3D11)',16384)
  assert.equal(q,0)
  const base=renderScale(q,1280,720,16384)
  assert.equal(base,1)
  assert.equal(adaptScale(q,base,base,31),1)
  assert.ok(adaptScale(q,base,base,41)>base)
  assert.equal(adaptScale(q,base,2,75),1.39)
  assert.equal(displayScale(3,100,3,1280,720,2,16384),1)
})
