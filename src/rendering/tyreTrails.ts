import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import { dimensions } from '../../shared/catalog'
import { wheelSites, type Car } from '../../shared/physics'
import { clamp, ground, offset, random } from '../../shared/roads'
import { tireWidth } from './wheels'
import { localWet } from '../../shared/shelter'

const header = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform float time;
varying vec2 st;
varying vec4 tint;
`
const rubberVertex =
  header +
  `
void main(){
 float age=time-color.x;
 float fade=1.-smoothstep(.61*color.z,color.z,age);
 gl_Position=color.y>0.&&age<color.z?viewProjection*vec4(position,1.):vec4(2.,2.,2.,1.);
 st=uv;
 tint=vec4(mix(vec3(.018,.021,.03),vec3(.052,.078,.108),color.w),color.y*fade);
}`
const mixin = `
precision highp float;
varying vec2 st;
varying vec4 tint;
float random(vec2 n){
 vec3 q=fract(vec3(n.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
`
const rubberFragment =
  mixin +
  `
void main(){
 float x=st.x;
 float shoulder=smoothstep(.0,.09,min(x,1.-x));
 float tread=smoothstep(.031,.145,abs(fract(x*4.+.5)-.5));
 float grain=random(floor(gl_FragCoord.xy));
 gl_FragColor=vec4(tint.rgb,tint.a*shoulder*(.72+.28*tread)*(.85+.15*grain));
}`
const sprayVertex =
  header +
  `
uniform mat4 view;
attribute vec3 normal;
void main(){
 float seed=color.w;
 float age=clamp((time-color.x)/color.z,0.,1.);
 float size=(.22+age*(1.24+seed*.64))*(1.-.25*normal.y);
 vec3 p=position;
 float shift=(age-.49*age*age)*color.z;
 // Wet wheel fans drift low and flatten as droplets settle; dry tyre smoke rises.
 vec2 drift=vec2(.40,-.24)*age*age*(.6+seed);
 p.xz+=normal.xz*shift+drift;
 float rise=mix(1.52,.94,normal.y)*age-.46*normal.y*age*age;
 p.y+=rise*color.z;
 vec3 right=vec3(view[0].x,view[1].x,view[2].x);
 vec3 up=vec3(view[0].y,view[1].y,view[2].y);
 p+=(right*(uv.x-.5)*(1.+.42*age*normal.y)+up*(uv.y-.5)*(1.-.37*age*normal.y))*size*2.;
 st=uv-.5;
 float a=smoothstep(.0,.085,age)*(1.-smoothstep(.06,1.,age));
 tint=vec4(seed,normal.y,age,a*color.y);
 gl_Position=age<1.&&color.y>.001?viewProjection*vec4(p,1.):vec4(2.,2.,2.,1.);
}`
const sprayFragment =
  mixin +
  `
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(random(i),random(i+vec2(1.,0.)),f.x),
            mix(random(i+vec2(0.,1.)),random(i+vec2(1.)),f.x),f.y);
}
void main(){
 float n=noise(st*5.+vec2(tint.x*461.,-tint.z*1.7))*.74+noise(st*13.+tint.x*193.)*.26;
 float density=(1.-smoothstep(.076,.54,length(st)+.12*(n-.5)))*(.46+.69*n);
 vec3 dust=mix(vec3(.48,.47,.51),vec3(.41,.59,.79),tint.y);
 gl_FragColor=vec4(dust,tint.a*density);
}`

// Fixed-capacity strips and billboards. Colour stores emission time, strength,
// lifetime and either moisture or a random phase. Vertices stay in world space.
class Strip {
  mesh: Mesh
  private mat: ShaderMaterial
  private vertices: Float32Array
  private extra: Float32Array
  private drift: Float32Array
  private dirty = false
  private end = 0
  count = 0
  constructor(
    private capacity: number,
    scene: Scene,
    name: string,
    private airborne = false,
  ) {
    const n = capacity
    const positions = (this.vertices = new Float32Array(n * 12))
    const colors = (this.extra = new Float32Array(n * 16))
    const normals = (this.drift = new Float32Array(n * 12))
    const uvs = new Float32Array(n * 8),
      indices = new Uint16Array(n * 6)
    for (let i = 0; i < n; i++) {
      const j = i * 4
      uvs.set([0, 0, 1, 0, 1, 1, 0, 1], 8 * i)
      indices.set([j, j + 1, j + 2, j, j + 2, j + 3], i * 6)
    }
    const data = new VertexData()
    Object.assign(data, { positions, colors, uvs, indices, normals })
    const m = (this.mesh = new Mesh(name, scene))
    data.applyToMesh(m, true)
    m.alwaysSelectAsActiveMesh = true
    m.isPickable = false
    m.setEnabled(false)
    m.alphaIndex = airborne ? 1 : -2
    const mat = (this.mat = new ShaderMaterial(
      name,
      scene,
      {
        vertexSource: airborne ? sprayVertex : rubberVertex,
        fragmentSource: airborne ? sprayFragment : rubberFragment,
      },
      {
        attributes: ['position', 'color', 'uv', 'normal'],
        uniforms: ['viewProjection', 'view', 'time'],
        needAlphaBlending: true,
      },
    ))
    mat.backFaceCulling = false
    m.material = mat
  }
  add(points: number[], t: number, power: number, life: number, detail: number, flow?: number[]) {
    const i = this.count++ % this.capacity
    this.vertices.set(points, i * 12)
    const values = [t, power, life, detail]
    for (let j = i * 4; j < i * 4 + 4; j++) {
      this.extra.set(values, j * 4)
      if (flow) this.drift.set(flow, j * 3)
    }
    this.dirty = true
    this.end = Math.max(this.end, t + life)
  }
  render(t: number) {
    this.mesh.setEnabled(this.count > 0 && t < this.end)
    if (!this.mesh.isEnabled()) return
    if (this.dirty) {
      this.mesh.updateVerticesData('position', this.vertices)
      this.mesh.updateVerticesData('color', this.extra)
      if (this.airborne) this.mesh.updateVerticesData('normal', this.drift)
      this.mesh.subMeshes[0].indexCount = 6 * Math.min(this.count, this.capacity)
      this.dirty = false
    }
    this.mat.setFloat('time', t)
  }
  clear() {
    this.end = this.count = 0
    this.mesh.setEnabled(false)
  }
}
interface Patch {
  x: number
  z: number
  nx: number
  nz: number
  at: number
  lastCloud: number
}
const surface = (x: number, z: number) => [x, ground(x, z) + 0.037, z]
export class TyreTrails {
  private track: Strip
  private cloud: Strip
  private patches = new Map<Car, Patch[]>()
  private rng = random(9631)
  constructor(scene: Scene) {
    this.track = new Strip(1280, scene, 'tread')
    this.cloud = new Strip(320, scene, 'tyre mist', true)
  }
  reset() {
    this.patches.clear()
    this.track.clear()
    this.cloud.clear()
  }
  breakStrips() {
    this.patches.clear()
  }
  wheel(car: Car, t: number, wet: number, grade: number) {
    const speed = Math.abs(car.speed)
    const [sx, sz] = dimensions[car.spec.shape]
    const width = tireWidth(car.build) * sx
    const along = Math.sin(car.yaw),
      forward = Math.cos(car.yaw)
    const roadSpray = clamp((speed - 7) / 28)
    let patches = this.patches.get(car)
    if (!patches) this.patches.set(car, (patches = []))
    for (let i = 0; i < 4; i++) {
      const [x, z] = wheelSites[i]
      const pos = offset(car, x * sx, z * sz)
      const a = patches[i]
      const dx = pos.x - (a?.x ?? 0),
        dz = pos.z - (a?.z ?? 0)
      const len = Math.hypot(dx, dz)
      const supported = car.loads[i] > 100
      if (!a || !supported || len > 7 || t - a.at > 0.27) {
        patches[i] = { x: pos.x, z: pos.z, nx: width * forward, nz: -width * along, at: t, lastCloud: t }
        continue
      }
      const water = localWet(pos.x, pos.z, wet)
      const contact = clamp((car.tires[i].slip - 0.12) * 2.05) * clamp(car.loads[i] / 2400)
      const spray = (i >= 2 ? 1 : 0.08) * clamp(0.67 * water + 0.7 * car.water[i]) * roadSpray
      const smoke = contact * (1 - water * 0.94)
      if (grade && t - a.lastCloud >= (grade === 1 ? 0.072 : 0.032) && spray + smoke > 0.05) {
        a.lastCloud = t
        const start = [pos.x, ground(pos.x, pos.z) + 0.21, pos.z]
        const seed = this.rng()
        const drift = Math.sign(x) * (0.32 + this.rng() * 1.17 + spray * 0.93)
        const velocity = clamp(car.speed * 0.13, -3, 4) * (1 - 0.7 * spray)
        const wind = [velocity * along + drift * forward, water, velocity * forward - drift * along]
        this.cloud.add(
          [...start, ...start, ...start, ...start],
          t,
          Math.min(0.43, 0.39 * smoke + 0.27 * spray),
          (0.87 + 0.46 * seed) * (1 - 0.5 * water),
          seed,
          wind,
        )
      }
      if (len < 0.235) continue
      const dir = dz * a.nx - dx * a.nz >= 0 ? 1 : -1
      const nx = (dz / len) * width * dir,
        nz = (-dx / len) * width * dir
      const strength = 0.67 * contact * (1 - 0.65 * water) + 0.27 * spray
      if (strength > 0.045) {
        this.track.add(
          [
            ...surface(a.x - a.nx, a.z - a.nz),
            ...surface(a.x + a.nx, a.z + a.nz),
            ...surface(pos.x + nx, pos.z + nz),
            ...surface(pos.x - nx, pos.z - nz),
          ],
          t,
          strength,
          contact > 0.21 ? 21 - 15 * water : 2.78,
          water,
        )
      }
      a.x = pos.x
      a.z = pos.z
      a.nx = nx
      a.nz = nz
      a.at = t
    }
  }
  draw(t: number) {
    this.track.render(t)
    this.cloud.render(t)
  }
}
