import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Vector4, type Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import { random } from '../../shared/roads'
import type { Car } from '../../shared/physics'
import { roofLibrary } from './roofMap'
import { LocalWeather, rainBudget } from './weatherField'
import { lightLibrary } from './groundLight'

// The drop seeds do not move with the camera. Wrap their world positions in
// a volume around the eye, fading near its edges. Project both ends of the
// relative velocity vector, then extrude perpendicular to it in pixel space.
export const fallingRainVertex =
  `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform vec4 flow,viewport,driver;
varying vec2 U;
varying vec3 light;
` +
  roofLibrary +
  lightLibrary +
  `
void main(){
 vec3 extent=vec3(38.,19.,38.);
 float seed=fract(position.z*572.58+position.y*742.43);
 vec3 wind=vec3(1.46+seed*.83,-9.3-seed*4.7,-.76);
 // Integrated gust displacement and its velocity. Multiplying a changing gust by
 // absolute time creates huge speed spikes late in a race/replay.
 float gustPhase=.43*flow.x+.71*sin(flow.x*.09)+position.x*.43;
 vec2 gust=vec2(1.56,-.55)*sin(gustPhase)+vec2(.39,.64)*sin(.79*flow.x);
 vec2 gustVelocity=vec2(1.56,-.55)*cos(gustPhase)*(.43+.0639*cos(flow.x*.09))+vec2(.39,.64)*.79*cos(.79*flow.x);
 vec3 delta=mod(position*extent+wind*flow.x+vec3(gust.x,0.,gust.y)-eye+.5*extent,extent)-.5*extent;
 wind.xz+=gustVelocity;
 vec3 p=eye+delta;
 float radius=length(delta);
 vec2 relative=p.xz-driver.xy;
 float along=dot(driver.zw,relative);
 float side=dot(vec2(driver.w,-driver.z),relative);
 vec2 coverAt=cover(p.xz);
 float hit=smoothstep(1.7,3.4,along)*(1.-smoothstep(.76,1.93+.14*along,abs(side)));
 float fade=smoothstep(1.16,2.74,radius)*(1.-smoothstep(11.3,18.99,radius));
 fade*=1.-smoothstep(7.2,9.48,abs(delta.y));
 fade*=1.-(1.-smoothstep(1.04,1.33,abs(side)))*(1.-smoothstep(2.27,2.67,abs(along)));
 fade*=1.-coverAt.r;
 float strength=flow.y*(.62+.38*flow.y);
 vec3 ray=(wind-vec3(flow.z,0.,flow.w))*(.012+.014*seed);
 vec4 start=viewProjection*vec4(p,1.);
 vec4 end=viewProjection*vec4(p+ray,1.);
 vec2 line=(end.xy*start.w-start.xy*end.w)*viewport.xy;
 float l=length(line);
 vec2 normal=vec2(-line.y,line.x)/max(.0001,l);
 vec4 clip=mix(start,end,uv.y);
 clip.xy+=normal*(uv.x*2.-1.)*(1.36+seed*.93)*viewport.zw*clip.w;
 gl_Position=clip;
 if(fade<.001||start.w<.38||end.w<.38){
   gl_Position=vec4(2.,2.,2.,1.);
   light=vec3(0.);
 }else{
   vec3 sky=vec3(.415,.568,.764);
   vec3 lamps=irradiance(p).rgb;
   light=(sky+lamps*.86+vec3(.54,.72,1.)*hit)*fade*strength*(.27+.26*seed);
 }
 U=uv;
}`
export const fallingRainFragment = `
precision highp float;
varying vec2 U;
varying vec3 light;
void main(){
 float f=(1.-abs(U.x*2.-1.))*(1.-abs(U.y*2.-1.));
 gl_FragColor=vec4(light*f,1.);
}`

export class Rain {
  readonly mesh: Mesh
  readonly material: ShaderMaterial
  private allocated = 0
  private field: LocalWeather
  private resize(n: number) {
    if (this.allocated === n) return
    const rng = random(49298),
      m = this.mesh
    const positions = new Float32Array(n * 12),
      uvs = new Float32Array(n * 8),
      indices = new Uint16Array(n * 6)
    for (let i = 0; i < n; i++) {
      const x = rng(),
        y = rng(),
        z = rng(),
        j = i * 4
      for (let k = 0; k < 4; k++) positions.set([x, y, z], (j + k) * 3)
      uvs.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8)
      indices.set([j, j + 1, j + 2, j, j + 2, j + 3], i * 6)
    }
    const data = new VertexData()
    Object.assign(data, { positions, uvs, indices })
    // Releasing the previous Babylon geometry frees its immutable vertex/index
    // buffers; the Mesh object stays stable in render lists and external references.
    if (m.geometry) m.geometry.releaseForMesh(m, true)
    data.applyToMesh(m)
    this.allocated = n
  }
  constructor(scene: Scene, cover: RawTexture, illumination: RawTexture) {
    const m = (this.mesh = new Mesh('falling rain', scene))
    this.field = new LocalWeather(scene, cover, illumination)
    m.alwaysSelectAsActiveMesh = true
    m.isPickable = false
    m.alphaIndex = 2
    m.setEnabled(false)
    const mat = (this.material = new ShaderMaterial(
      'rain streaks',
      scene,
      { vertexSource: fallingRainVertex, fragmentSource: fallingRainFragment },
      {
        attributes: ['position', 'uv'],
        uniforms: ['viewProjection', 'eye', 'driver', 'flow', 'viewport'],
        samplers: ['overhangs', 'groundLight'],
        needAlphaBlending: true,
      },
    ))
    mat.backFaceCulling = false
    mat.alphaMode = Constants.ALPHA_ADD
    mat.setTexture('overhangs', cover)
    mat.setTexture('groundLight', illumination)
    m.material = mat
  }
  update(
    c: Car,
    eye: Vector3,
    time: number,
    rain: number,
    quality: number,
    wet = rain,
    fog = 0,
    outdoor = true,
  ) {
    this.field.update(eye, time, rain, wet, fog, quality, outdoor)
    const falling = outdoor && rain > 0.018
    const count = rainBudget[quality]
    if (this.allocated > count && !falling) {
      this.mesh.geometry?.releaseForMesh(this.mesh, true)
      this.allocated = 0
    }
    this.mesh.setEnabled(falling)
    if (!falling) return
    this.resize(count)
    const engine = this.mesh.getEngine(),
      w = engine.getRenderWidth(),
      h = engine.getRenderHeight()
    const sn = Math.sin(c.yaw),
      cs = Math.cos(c.yaw)
    const v = { x: sn * c.speed + cs * c.lateral, z: cs * c.speed - sn * c.lateral }
    this.material.setVector3('eye', eye)
    this.material.setVector4('flow', new Vector4(time, rain, v.x, v.z))
    this.material.setVector4('driver', new Vector4(c.x, c.z, Math.sin(c.yaw), Math.cos(c.yaw)))
    this.material.setVector4('viewport', new Vector4(w, h, 1 / w, 1 / h))
  }
}
