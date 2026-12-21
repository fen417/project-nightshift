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

// Same parametric windscreen as Body.screen in tools/vehicles/surfaces.py.
// Row values are the belt, roof, cowl, roof edge and half-width in model space.
export const screens: Record<Model['shape'], number[]> = {
  coupe: [0.879, 1.335, 1.044, 0.251, 0.629],
  yarix: [0.862, 1.499, 1.269, 0.348, 0.635],
  volf: [0.917, 1.584, 1.394, 0.495, 0.694],
  verto: [0.952, 1.617, 1.529, 0.318, 0.695],
  hatch: [0.892, 1.527, 1.223, 0.397, 0.693],
  fastback: [0.943, 1.364, 0.871, 0.14, 0.681],
  sedan: [0.899, 1.447, 1.122, 0.334, 0.673],
  suv: [1.061, 1.764, 1.001, 0.522, 0.765],
  gt: [0.839, 1.324, 0.93, 0.175, 0.616],
  sport: [0.802, 1.219, 1.314, 0.428, 0.593],
}

const common = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform vec4 profile,shape;
const float pi=3.14159265;
float axisZ(float v){return mix(profile.z,profile.w,v);}
float widthAt(float v){
 float z=axisZ(v);
 return mix(shape.y+.016*exp(-(z+.55)*(z+.55)),shape.x,v)+.026*sin(pi*v);
}
float bow(float x,float v){float u=x/widthAt(v);return 1.-u*u;}
`
const glassVertex =
  common +
  `
attribute vec3 normal;
varying vec3 panel;
void main(){
 bool front=position.z>.035&&abs(normal.x)<.7;
 if(front){
  // Invert the curved screen's depth, including the crown in the centre.
  float range=profile.z-profile.w;
  float v=(profile.z-position.z)/range;
  for(int i=0;i<5;i++)v=(profile.z-position.z+.07*bow(position.x,v)*sin(pi*v))/range;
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
 float z=axisZ(v)+.07*f*sin(pi*v);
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
varying vec3 panel;
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float age(vec2 p,float axis){
 vec2 d=p-vec2(axis,${hinge});
 float r=length(d);
 if(r<${bladeStart}||r>${bladeEnd})return 10.;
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
function wipers() {
  const batch = new Batch()
  for (let i = 0; i < 2; i++) {
    const add = (x: number, h: number, z: number): Point => [x, h, z]
    batch.beam(add(0, -0.037, 0), add(0, 0.037, 0), 0.021, 0x151922, i)
    batch.beam(add(0, 0.025, 0), add(0, 0.039, 0), 0.027, 0x0b101b, i)
    batch.beam(add(0.005, 0.034, 0.0), add(0.148, 0.036, -0.016), 0.012, 0x0a0f1a, i)
    batch.beam(add(0.14, 0.036, -0.016), add(0.417, 0.031, -0.01), 0.009, 0x18212e, i)
    batch.beam(add(0.395, 0.026, -0.01), add(0.486, 0.027, 0.0), 0.014, 0x0e1929, i)
    for (let j = 0; j < 20; j++) {
      const at = (n: number, h: number) => add(bladeStart + ((bladeEnd - bladeStart) * n) / 20, h, 0)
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
        uniforms: ['worldViewProjection', 'profile', 'shape', 'motion', 'weather'],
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
        uniforms: ['worldViewProjection', 'profile', 'shape', 'motor'],
      },
    ))
    const [belt, roof, cowl, edge, width] = screens[key],
      tall = highRoof(key)
    for (const mat of [glass, arms]) {
      mat.backFaceCulling = false
      mat.setVector4('profile', new Vector4(belt, roof, cowl, edge))
      mat.setVector4(
        'shape',
        new Vector4(
          width,
          tall ? 0.834 : 0.81,
          key === 'yarix' ? 0.077 : tall ? 0.035 : key === 'gt' || key === 'sport' ? 0.087 : 0.076,
          0.036 +
            {
              yarix: 0.118,
              volf: 0.062,
              verto: 0.074,
              hatch: 0.064,
              gt: 0.055,
              coupe: 0.056,
              fastback: 0.027,
              suv: 0.027,
              sport: 0.027,
              sedan: 0.027,
            }[key],
        ),
      )
    }
    this.blades = wipers().mesh('wipers', scene, arms)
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
