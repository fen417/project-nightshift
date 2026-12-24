import assert from 'node:assert/strict'
import test from 'node:test'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Scene } from '@babylonjs/core/scene'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { filmPeak, chaseIntent, damping, shutterValid, streetExposure } from '../src/rendering/cinematic'
import { CameraRig } from '../src/rendering/cameraRig'
import { Atmosphere } from '../src/rendering/atmosphere'
import { roads, ground, angle } from '../shared/roads'
import type { Car } from '../shared/physics'

test('film toe separates dark detail without lifting black, shoulder remains monotonic even on HDR lights', () => {
  assert.equal(filmPeak(0), 0)
  for (let x = .0005; x < 8; x += .0005) {
    assert.ok(filmPeak(x) > filmPeak(x - .0005))
    assert.ok(filmPeak(x) < .985)
  }
  assert.ok(filmPeak(.035) > .035)
  assert.ok(filmPeak(.22) > .22 && filmPeak(.22) < .25)
  assert.ok(filmPeak(2.5) > filmPeak(1))
  for (const x of [.50, .60, 1]) {
    const dy = filmPeak(x+.0001)-filmPeak(x)
    assert.ok(dy < .00012)
  }
})

test('exposure context is bounded; no exposure history through invalid frame lengths', () => {
  for (const tunnel of [0, .5, 1])
    for (const fog of [0, 1])
      for (const warmth of [-1, 1]) {
        const g = streetExposure(tunnel, fog, warmth)
        assert.ok(g > 1.03 && g < 1.20)
      }
  assert.ok(streetExposure(1, 0, 0) > streetExposure(0, 0, 0))
  assert.equal(shutterValid(0), false)
  assert.equal(shutterValid(.141), false)
  assert.equal(shutterValid(1/144), true)
  const settle = (hz: number) => {
    let gain = 1
    for(let i=0;i<2*hz;i++) gain += (1.14-gain)*damping(1.6,1/hz)
    return gain
  }
  assert.ok(Math.abs(settle(30)-settle(144)) < 1e-10)
})

test('Lumen has cool air and Mirage has warm harbour lamps; blends across 42m cells without visible color jumps', () => {
  const atm = new Atmosphere()
  const l = roads[34].at(410), m = roads[14].at(1325)
  atm.update(l.x,l.z,false)
  const cold=atm.warmth
  assert.ok(cold<-.25)
  atm.update(m.x,m.z,false)
  const warm=atm.warmth
  assert.ok(warm>.25)
  for(const [from,to] of [[l,m],[l,{x:-350,z:-1280}]]){
    const n=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z))
    atm.update(from.x,from.z,false)
    let last=atm.fill.clone(), haze=atm.haze.clone()
    for(let i=1;i<=n;i++){
      atm.update(from.x+(to.x-from.x)*i/n,from.z+(to.z-from.z)*i/n,false)
      assert.ok(Vector3.Distance(last,atm.fill)<.02,'district fill jumped')
      assert.ok(Vector3.Distance(haze,atm.haze)<.02,'district haze jumped')
      last.copyFrom(atm.fill);haze.copyFrom(atm.haze)
    }
  }
  atm.update(l.x,l.z,true)
  const garage=atm.fill.clone()
  atm.update(m.x,m.z,true)
  assert.ok(garage.equals(atm.fill))
  assert.equal(atm.warmth,0)
})

test('speed intent has bounded relative movement; camera remains on the vehicle and independent of frame cadence', () => {
  Object.defineProperty(globalThis,'innerWidth',{value:1280,configurable:true})
  Object.defineProperty(globalThis,'innerHeight',{value:720,configurable:true})
  const engine=new NullEngine({renderWidth:1280,renderHeight:720,textureSize:512,deterministicLockstep:false,lockstepMaxSteps:4})
  const scene=new Scene(engine)
  const cam=new FreeCamera('cinema-test',Vector3.Zero(),scene)
  scene.activeCamera=cam
  cam.minZ=.25
  cam.maxZ=2250
  const r=roads[34].at(410,1.5)
  const c={...r,y:ground(r.x,r.z),pitch:0,roll:0,groundSpeed:0,nitroLevel:0,accel:0,impact:0,slip:0,build:{height:0},spec:{shape:'coupe'}} as unknown as Car
  const orbit={orbit:0,elevation:2,zoom:8,inspectMode:false}
  const run=(hz:number)=>{
    const rig=new CameraRig()
    const steady={...c,groundSpeed:80,nitroLevel:1,accel:5} as Car
    rig.snap(c)
    for(let i=0;i<2*hz;i++)rig.position(cam,steady,0,false,1/hz,i/hz,orbit)
    const pos=cam.position.clone()
    const ndc=Vector3.TransformCoordinates(new Vector3(c.x,c.y+.65,c.z),cam.getViewMatrix(true).multiply(cam.getProjectionMatrix(true)))
    assert.ok(Math.abs(ndc.x)<.025, 'centering')
    assert.ok(ndc.y>-.52 && ndc.y<-.12, 'bottom-middle framing')
    assert.ok(Math.abs(ground(c.x,c.z)-cam.position.y)<2.75)
    assert.ok(Math.hypot(pos.x-c.x,pos.z-c.z)>6&&Math.hypot(pos.x-c.x,pos.z-c.z)<8)
    assert.ok(cam.fov>1.14 && cam.fov<1.34)
    // A sudden 180-degree orientation change cannot leave the rig staring
    // far away from the vehicle; a snap/cut establishes the new pose.
    const turn={...steady,yaw:c.yaw+Math.PI} as Car
    rig.position(cam,turn,0,false,1/hz,0,orbit)
    const facing=Math.atan2(c.x-cam.position.x,c.z-cam.position.z)
    assert.ok(Math.abs(angle(facing-turn.yaw))<=.151)
    rig.snap(turn)
    rig.position(cam,turn,0,false,0,0,orbit)
    const snapped=Math.atan2(c.x-cam.position.x,c.z-cam.position.z)
    assert.ok(Math.abs(angle(snapped-turn.yaw))<.001, 'snap heading '+angle(snapped-turn.yaw))
    return pos
  }
  try {
    assert.ok(Vector3.Distance(run(30),run(144))<.002)
    for (let speed=0;speed<160;speed+=2)
      for(const accel of [-30,0,30]){
        const i=chaseIntent(speed,accel,1)
        assert.ok(i.follow>=.56 && i.follow<=1)
        assert.ok(i.travel>=-.56&&i.travel<1.14)
        assert.ok(i.gaze>=10 && i.gaze<=14.5)
      }
    // Speed-FOV toggle and replay maintain the established static chase/cabin
    // optical axis and settings; enabling speed cannot move the reverse camera.
    for (const idx of [0, 1, 2, 3]) {
      const rig=new CameraRig(), v={...c,groundSpeed:80,nitroLevel:1} as Car
      rig.snap(c)
      rig.position(cam,v,idx,false,1,1,orbit,v,false,false)
      const fov=cam.fov
      rig.position(cam,c,idx,false,1,2,orbit,c,false,false)
      assert.equal(cam.fov,fov)
    }
  } finally { scene.dispose(); engine.dispose() }
})
