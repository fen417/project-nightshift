import { highRoof } from '../../shared/catalog'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Constants } from '@babylonjs/core/Engines/constants'
import { Vector4 } from '@babylonjs/core/Maths/math.vector'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { Model } from '../../shared/catalog'
import { Batch, type Point } from './geometry'
import { WiperMotor, bladeEnd, bladeStart, hinge, parked, pivots, travel } from './wiperMotor'

import { sideBow } from './starterGlazing'
import bow from '../../shared/glazing.json'
import bodyProfiles from '../../shared/bodyProfiles.json'

// These cross sections are also the source of the exported glass in Blender.
const common = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform vec4 profile,shape;
uniform float cowl;
uniform float sectionBow;
const float pi=3.14159265;
float axisZ(float v){return mix(profile.z,profile.w,v);}
float widthAt(float v){
 float z=axisZ(v);
 return mix(shape.y+.016*exp(-(z+.55)*(z+.55)),shape.x,v)+sectionBow*sin(pi*v);
}
float bow(float x,float v){float u=x/widthAt(v);return 1.-u*u;}
float skinDepth(float x,float v){return bow(x,v)*(${bow.front}*sin(pi*v)+cowl*(1.-v)*(1.-v));}
`
const glassVertex =
  common +
  `
attribute vec3 normal;
varying vec3 panel;
void main(){
 bool front=position.z>=profile.w-.001&&abs(normal.x)<.7;
 if(front){
  // Invert the curved screen's depth, including the crown in the centre.
  float range=profile.z-profile.w;
  float v=(profile.z-position.z)/range;
  for(int i=0;i<7;i++)v=(profile.z-position.z+skinDepth(position.x,v))/range;
  panel=vec3(position.x,.8*v,1.);
 }else panel=vec3(position.zy,0.);
 gl_Position=worldViewProjection*vec4(position,1.);
}`
const armVertex =
  common +
  `
attribute vec4 color;
uniform vec4 motor;
varying vec3 paint;
void main(){
 vec2 axis=vec2(color.a<.5?${pivots[0]}:${pivots[1]},${hinge});
 vec2 st=axis+mat2(motor.x,motor.y,-motor.y,motor.x)*position.xz;
 float v=max(0.,st.y)/.8;
 float f=bow(st.x,v);
 float y=mix(profile.x,profile.y-shape.w,v)+shape.z*sin(pi*v)+f*mix(.03,.045,v);
 float z=axisZ(v)+skinDepth(st.x,v);
 vec3 pos=vec3(st.x,y+position.y*.83+min(0.,st.y)*.16,z+position.y*.57-min(0.,st.y));
 paint=color.rgb;
 gl_Position=worldViewProjection*vec4(pos,1.);
}`
const armFragment = `
precision highp float;
varying vec3 paint;
void main(){gl_FragColor=vec4(paint,1.);}
`

// Write water height into the camera colour buffer's unused alpha channel,
// after other transparent surfaces. Depth testing by the actual glazing mesh
// shields the instruments, trim and A-pillars. No second full-size target.
const glassFragment = `
precision highp float;
uniform vec4 motion,weather;
uniform float bladeReach;
varying vec3 panel;
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float age(vec2 p,float axis){
 vec2 d=p-vec2(axis,${hinge});
 float r=length(d);
 if(r<${bladeStart}||r>bladeReach)return 10.;
 float x=(atan(d.y,d.x)-${parked})/${travel};
 if(x<0.||x>1.)return 10.;
 // Solve the crank equation for the previous outward or return pass.
 float f=acos(clamp(1.-x*2.,-1.,1.))*.15915494;
 if(motion.x>=1.-f)return motion.y*(motion.x+f-1.)+motion.z;
 if(motion.x>=f)return motion.y*(motion.x-f);
 return motion.y*(motion.x+f)+motion.w;
}
float beads(vec2 p,float t,float film,float since,float slide){
 vec2 cell=floor(p);
 float seed=hash(cell);
 float life=t*(.28+.53*seed)+seed*18.;
 float u=fract(life);
 vec2 k=cell+floor(life)*.479;
 float r=hash(k+18.34);
 vec2 centre=vec2(.19+hash(k)*.62,.34+hash(k-.863)*.39);
 vec2 d=fract(p)-centre;
 d.y+=slide*(u*u-.29)*.32;
 d.y*=1.-slide*u*.37;
 float radius=(.051+r*.154)*(.72+.28*film);
 float drop=1.-smoothstep(radius*.49,radius,length(d));
 float born=smoothstep(.018,.157,u)*(1.-smoothstep(.84,.997,u));
 float gather=smoothstep(.028,.23+seed*1.54,since*(.24+film));
 float available=smoothstep(.0,.21,film*1.14-hash(k-7.4)*.834);
 return drop*born*gather*available*(.39+.55*r);
}
void main(){
 vec2 st=panel.xy;
 float ageOfFilm=panel.z>.5?min(age(st,${pivots[0]}),age(st,${pivots[1]})):10.;
 float film=weather.y;
 float t=weather.x;
 vec2 q=st;
 if(panel.z<.5)q.x+=weather.z*.018;
 float a=beads(q*27.,t,film,ageOfFilm,1.);
 float b=beads(q*61.+vec2(42.13,54.77),t*1.15,film,ageOfFilm,.29);
 float h=clamp(a+b*.67,0.,1.);
 float edge=1.-smoothstep(.006,.115,ageOfFilm);
 float ridge=.1*edge*film;
 gl_FragColor=vec4(vec3(.031,.053,.076)*ridge,min(.66,h*.63+ridge));
}`
function wipers(reach: number) {
  const batch = new Batch()
  for (let i = 0; i < 2; i++) {
    const add = (x: number, h: number, z: number): Point => [x, h, z]
    batch.beam(add(0, -0.037, 0), add(0, 0.037, 0), 0.021, 0x151922, i)
    batch.beam(add(0, 0.025, 0), add(0, 0.039, 0), 0.027, 0x0b101b, i)
    batch.beam(add(0.005, 0.034, 0.0), add(0.148, 0.036, -0.016), 0.012, 0x0a0f1a, i)
    batch.beam(add(0.14, 0.036, -0.016), add(0.417, 0.031, -0.01), 0.009, 0x18212e, i)
    batch.beam(add(0.395, 0.026, -0.01), add(0.486, 0.027, 0.0), 0.014, 0x0e1929, i)
    for (let j = 0; j < 20; j++) {
      const at = (n: number, h: number) => add(bladeStart + ((reach - bladeStart) * n) / 20, h, 0)
      batch.beam(at(j, 0.011), at(j + 1, 0.011), 0.0078, 0x070a12, i)
      batch.beam(at(j, 0.021), at(j + 1, 0.021), 0.0058, 0x253345, i)
    }
  }
  return batch
}

export class Windscreen {
  readonly motor = new WiperMotor()
  private blades: Mesh
  private arms: ShaderMaterial
  private layer: ShaderMaterial
  private motion = new Vector4()
  private weather = new Vector4()
  private rotation = new Vector4()
  private slipstream = 0
  constructor(scene: Scene, frame: TransformNode, key: Model['shape']) {
    const glass = (this.layer = new ShaderMaterial(
      'water film',
      scene,
      { vertexSource: glassVertex, fragmentSource: glassFragment },
      {
        attributes: ['position', 'normal'],
        uniforms: ['worldViewProjection', 'profile', 'shape', 'cowl', 'sectionBow', 'motion', 'weather', 'bladeReach'],
        needAlphaBlending: true,
      },
    ))
    glass.alphaMode = Constants.ALPHA_ONEONE_ONEZERO
    const arms = (this.arms = new ShaderMaterial(
      'wiper blades',
      scene,
      { vertexSource: armVertex, fragmentSource: armFragment },
      {
        attributes: ['position', 'color'],
        uniforms: ['worldViewProjection', 'profile', 'shape', 'cowl', 'sectionBow', 'motor'],
      },
    ))
    const { belt, height, screen, crown, roof_width, lift, front_drop } = bodyProfiles[key],
      tall = highRoof(key)
    for (const mat of [glass, arms]) {
      mat.backFaceCulling = false
      mat.setFloat('cowl', key === 'verto' ? bow.vertoCowl : 0)
      mat.setFloat('sectionBow', sideBow(key))
      mat.setVector4('profile', new Vector4(belt, height, screen, crown))
      mat.setVector4('shape', new Vector4(roof_width, tall ? 0.834 : 0.81, lift, 0.036 + front_drop))
    }
    // The narrow upper corners of the Verto would clip a full sweep.
    // The visible tip and the cleared rain film must end at the same radius.
    const reach = key === 'verto' ? 0.686 : bladeEnd
    glass.setFloat('bladeReach', reach)
    this.blades = wipers(reach).mesh('wipers', scene, arms)
    this.blades.parent = frame
    this.blades.alwaysSelectAsActiveMesh = true
    this.blades.isPickable = false
    this.blades.setEnabled(false)
  }
  seek(rain: number, speed: number) {
    Object.assign(this.motor, new WiperMotor())
    this.slipstream = 0
    for (let i = 0; i < 80; i++) this.motor.step(0.04, rain, speed)
  }
  update(
    dt: number,
    time: number,
    velocity: number,
    rain: number,
    inside: boolean,
    on: boolean,
    glass: Mesh | undefined,
    pane: ShaderMaterial,
  ) {
    const m = this.motor
    m.step(dt, rain, velocity)
    this.slipstream += velocity * dt
    const visible = on && (m.moving || m.film > 0.035) && !!glass
    this.blades.setEnabled((!!glass && !inside) || visible)
    if (!glass) return false
    const active = visible && inside
    const layer = active ? this.layer : pane
    if (glass.material !== layer) glass.material = layer
    glass.alphaIndex = active ? 4 : 0
    glass.setEnabled(!inside || active)
    if (this.blades.isEnabled()) {
      this.arms.setVector4('motor', this.rotation.set(Math.cos(m.angle), Math.sin(m.angle), 0, 0))
      if (active) {
        this.layer.setVector4(
          'motion',
          this.motion.set(m.phase, m.duration, m.moving ? 0 : m.elapsed, m.rest),
        )
        this.layer.setVector4('weather', this.weather.set(time, m.film, this.slipstream, 0))
      }
    }
    return active
  }
  dispose() {
    this.layer.dispose()
    this.arms.dispose()
  }
}
