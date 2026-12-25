import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector4 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { dimensions } from '../../shared/catalog'
import { wheelSites, type Car } from '../../shared/physics'
import { clamp, ground, random } from '../../shared/roads'
import { tireWidth } from './wheels'
import { localWet } from '../../shared/shelter'
import { lightLibrary } from './groundLight'
import { WetContact } from './weatherContact'
import { liveTrailSlots, uploadLiveIndices, writeQuadIndices } from './liveIndices'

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
varying vec2 world;
void main(){
 float age=time-color.x;
 float fade=1.-smoothstep(.61*color.z,color.z,age);
 gl_Position=color.y>0.&&age>=0.&&age<color.z?viewProjection*vec4(position,1.):vec4(2.,2.,2.,1.);
 st=uv;
 world=position.xz;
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
varying vec2 world;
void main(){
 float x=st.x;
 float shoulder=smoothstep(.0,.09,min(x,1.-x));
 float span=fwidth(x);
 float tread=mix(smoothstep(.031,.145,abs(fract(x*4.+.5)-.5)),.79,smoothstep(.04,.24,span));
 // The road holds the grain still. Do not pin noise to the camera sensor.
 float grain=mix(random(floor(world*22.)),.5,smoothstep(.007,.055,length(fwidth(world))));
 gl_FragColor=vec4(tint.rgb,tint.a*shoulder*(.74+.26*tread)*(.91+.09*grain));
}`

// normal.xz stores the initial horizontal velocity. normal.y identifies the
// spray type, with 0..1 for vapour and 2..3 for ballistic droplets.
export const sprayVertex =
  header +
  lightLibrary +
  `
uniform mat4 view;
uniform vec4 driver;
uniform float brakes;
attribute vec3 normal;
varying vec3 lighting;
void main(){
 float seed=color.w;
 float age=clamp((time-color.x)/max(.001,color.z),0.,1.);
 if(time<color.x || age>=1. || color.y<.001){
   gl_Position=vec4(2.,2.,2.,1.);
   st=vec2(0.);tint=vec4(0.);lighting=vec3(0.);return;
 }
 float drop=step(1.5,normal.y),wet=normal.y-2.*drop;
 vec3 right=vec3(view[0].x,view[1].x,view[2].x);
 vec3 up=vec3(view[0].y,view[1].y,view[2].y);
 vec3 p=position;
 st=uv*2.-1.;
 float a=smoothstep(.0,.068,age)*(1.-smoothstep(.12,1.,age));
 vec3 corner;
 if(drop>.5){
   // The projected tangent turns as the droplet reaches its apex. One
   // lifetime spans an entire arc at 9.81 m/s², then the ribbon disappears.
   float vy=4.905*color.z;
   p.xz+=normal.xz*color.z*age*(1.-.21*age);
   p.y+=vy*color.z*age*(1.-age);
   vec3 v=vec3(normal.x,vy*(1.-2.*age),normal.z);
   vec2 heading=vec2(dot(v,right),dot(v,up));
   float len=length(heading);
   heading/=max(.001,len);
   vec2 local=heading*st.y*(.02+.009*len)+vec2(-heading.y,heading.x)*st.x*(.009+.008*seed);
   corner=right*local.x+up*local.y;
 }else{
   float size=(.165+age*(1.48+seed*.53))*(1.-.23*wet);
   float shift=(age-.49*age*age)*color.z;
   // Spray follows the initial wake before the low fan spreads out. Dry
   // tyre smoke drifts at the same prevailing wind angle as falling rain.
   vec2 drift=vec2(.43,-.24)*age*age*(.6+seed);
   p.xz+=normal.xz*shift+drift;
   p.y+=(mix(1.47,1.32,wet)*age-.82*wet*age*age)*color.z;
   float curl=.13*sin(6.28*seed+age*3.14);
   vec2 spin=mat2(cos(curl),sin(curl),-sin(curl),cos(curl))*st;
   corner=(right*spin.x*(1.+.6*age*wet)+up*spin.y*(1.-.37*age*wet))*size;
 }
 vec2 delta=p.xz-driver.xy;
 float side=dot(delta,vec2(driver.w,-driver.z)),along=dot(delta,driver.zw);
 float tail=(1.-smoothstep(.04,.9,abs(abs(side)-.73)))*smoothstep(1.65,2.16,-along)*exp(-abs(along+2.42)*.68);
 float front=smoothstep(1.78,3.4,along)*(1.-smoothstep(.56,1.+max(0.,along)*.18,abs(abs(side)-.74)))*exp(-abs(along)*.059);
 lighting=vec3(.39,.435,.50)+vec3(.87,.066,.026)*tail*(.65+.76*brakes)+vec3(.57,.68,.82)*front;
 #ifdef WET_LIGHT
 lighting+=irradiance(p).rgb*.67;
 #endif
 tint=vec4(seed,normal.y,age,a*color.y);
 gl_Position=viewProjection*vec4(p+corner,1.);
}`
export const sprayFragment =
  mixin +
  `
varying vec3 lighting;
void main(){
 if(tint.y>1.5){
   float shape=(1.-smoothstep(.12,.93,abs(st.x)))*(1.-smoothstep(.08,.96,abs(st.y+.044)));
   gl_FragColor=vec4(lighting*vec3(.97,1.06,1.15),tint.a*shape);
   return;
 }
 vec2 curl=st*vec2(5.,4.2)+vec2(tint.x*461.,-tint.z*3.);
 float n=sin(curl.x+.94*cos(curl.y))*cos(curl.y+.74*sin(curl.x));
 float fine=sin(dot(curl,vec2(2.1,-1.64))+n*2.95);
 float density=(1.-smoothstep(.12,1.,length(st)+.104*n))*(.79+.21*n+.12*fine);
 vec3 dust=mix(vec3(.72,.67,.65),vec3(.65,.74,.84),tint.y);
 gl_FragColor=vec4(dust*lighting,tint.a*density);
}`

export const tyreBudget = [
  { marks: 384, spray: 40, interval: 0.14 },
  { marks: 704, spray: 128, interval: 0.072 },
  { marks: 1024, spray: 352, interval: 0.033 },
  { marks: 1280, spray: 832, interval: 0.021 },
] as const

// Mesh handles survive quality changes because render lists retain references.
// Only the typed buffers and their GPU allocations need to be replaced.
class Strip {
  mesh: Mesh
  private mat: ShaderMaterial
  private vertices!: Float32Array
  private extra!: Float32Array
  private drift?: Float32Array
  private indices!: Uint16Array
  private liveSlots!: Uint16Array
  private compact = false
  private compactCount = 0
  private sent = 0
  private end = 0
  private capacity = 0
  count = 0
  constructor(
    scene: Scene,
    name: string,
    private airborne = false,
    light?: RawTexture,
  ) {
    const m = (this.mesh = new Mesh(name, scene))
    m.alwaysSelectAsActiveMesh = true
    m.isPickable = false
    m.setEnabled(false)
    m.alphaIndex = airborne ? 1 : -2
    const mat = (this.mat = new ShaderMaterial(
      name,
      scene,
      {
        vertexSource: airborne ? (light ? '#define WET_LIGHT\n' : '') + sprayVertex : rubberVertex,
        fragmentSource: airborne ? sprayFragment : rubberFragment,
      },
      {
        attributes: airborne ? ['position', 'color', 'uv', 'normal'] : ['position', 'color', 'uv'],
        uniforms: airborne
          ? ['viewProjection', 'view', 'time', 'driver', 'brakes']
          : ['viewProjection', 'time'],
        samplers: light ? ['groundLight'] : [],
        needAlphaBlending: true,
      },
    ))
    if (light) mat.setTexture('groundLight', light)
    mat.backFaceCulling = false
    mat.disableDepthWrite = true
    if (!airborne) mat.zOffset = -0.5
    m.material = mat
  }
  resize(n: number) {
    if (this.capacity === n) return
    this.clear()
    this.capacity = n
    const positions = (this.vertices = new Float32Array(n * 12))
    const colors = (this.extra = new Float32Array(n * 16))
    const normals = (this.drift = this.airborne ? new Float32Array(n * 12) : undefined)
    const uvs = new Float32Array(n * 8),
      indices = (this.indices = new Uint16Array(n * 6))
    this.liveSlots = new Uint16Array(n)
    this.compact = false
    this.compactCount = 0
    const corners = [0, 0, 1, 0, 1, 1, 0, 1]
    for (let i = 0; i < n; i++) {
      uvs.set(corners, 8 * i)
      writeQuadIndices(indices, i, i * 6)
    }
    const data = new VertexData()
    Object.assign(data, { positions, colors, uvs, indices, normals })
    this.mesh.geometry?.releaseForMesh(this.mesh, true)
    data.applyToMesh(this.mesh, true)
  }
  private emit(t: number, power: number, life: number, detail: number) {
    const i = this.count++ % this.capacity
    for (let j = i * 16; j < i * 16 + 16; j += 4) {
      this.extra[j] = t
      this.extra[j + 1] = power
      this.extra[j + 2] = life
      this.extra[j + 3] = detail
    }
    this.end = Math.max(this.end, t + life)
    return i * 12
  }
  mark(p: Float32Array, t: number, power: number, life: number, wet: number) {
    this.vertices.set(p, this.emit(t, power, life, wet))
  }
  puff(
    x: number,
    y: number,
    z: number,
    vx: number,
    wet: number,
    vz: number,
    t: number,
    power: number,
    life: number,
    seed: number,
  ) {
    const i = this.emit(t, power, life, seed)
    const v = this.vertices,
      d = this.drift!
    for (let j = i; j < i + 12; j += 3) {
      v[j] = x
      v[j + 1] = y
      v[j + 2] = z
      d[j] = vx
      d[j + 1] = wet
      d[j + 2] = vz
    }
  }
  render(t: number, driver?: Vector4, brakes = 0) {
    this.mesh.setEnabled(this.count > 0 && t < this.end)
    if (!this.mesh.isEnabled()) return
    if (this.sent !== this.count) {
      // Only the new quads changed. Old ribbons and droplets animate by shader
      // clock, not by CPU. A wrapped ring has at most two contiguous writes.
      const count = Math.min(this.capacity, this.count - this.sent)
      const first = count === this.capacity ? 0 : this.sent % this.capacity
      const n = Math.min(count, this.capacity - first)
      this.upload(first, n)
      if (n < count) this.upload(0, count - n)
      this.sent = this.count
    }
    this.selectLive(t)
    this.mat.setFloat('time', t)
    if (driver) this.mat.setVector4('driver', driver).setFloat('brakes', brakes)
  }
  private selectLive(t: number) {
    const span = Math.min(this.count, this.capacity), indices = this.indices
    const n = liveTrailSlots(this.liveSlots, this.extra, this.count, t)
    // When almost every particle is alive, preserve the static index buffer.
    // Enter sparse mode only when the saved vertex/triangle work outweighs
    // the index upload; use hysteresis to avoid thrashing on heavy spray.
    const removed = span - n
    const compact = this.compact
      ? removed > Math.max(8, span * .1)
      : removed > Math.max(16, span * .25)
    if (!compact) {
      if (this.compact) {
        for (let i = 0; i < this.capacity; i++) writeQuadIndices(indices, i, i * 6)
        // Restore full capacity so subsequent emissions need no index uploads.
        uploadLiveIndices(this.mesh, indices, this.capacity * 6)
      }
      this.mesh.subMeshes[0].indexCount = span * 6
    } else {
      let changed = !this.compact || this.compactCount !== n
      for (let i = 0; i < n; i++) {
        const slot = this.liveSlots[i], at = i * 6
        if (indices[at] !== slot * 4) {
          writeQuadIndices(indices, slot, at)
          changed = true
        }
      }
      if (changed) uploadLiveIndices(this.mesh, indices, n * 6)
      else this.mesh.subMeshes[0].indexCount = n * 6
      this.compactCount = n
    }
    this.compact = compact
    // Small sparse batches retain the shader's original clip path, but no
    // point in submitting a batch if every slot has already expired.
    if (!n) this.mesh.setEnabled(false)
  }
  private upload(first: number, n: number) {
    const write = (kind: string, data: Float32Array, stride: number) => {
      const vb = this.mesh.getVertexBuffer(kind)
      const buffer = vb?.getBuffer()
      // Buffer.updateDirectly discards Babylon's retained full array on partial
      // writes. Keep that *same* array available for context restoration and
      // geometry readers; this array was passed to applyToMesh on resize.
      if (buffer && vb!.getData() === data) {
        const start = first * stride, end = (first + n) * stride
        const sub = start === 0 && end === data.length ? data : data.subarray(start, end)
        this.mesh.getEngine().updateDynamicVertexBuffer(buffer, sub, start * data.BYTES_PER_ELEMENT)
      } else this.mesh.updateVerticesData(kind, data)
    }
    write('position', this.vertices, 12)
    write('color', this.extra, 16)
    if (this.drift) write('normal', this.drift, 12)
  }
  clear() {
    this.sent = this.end = this.count = 0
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
  supported: boolean
  left: number
  right: number
}
export class TyreTrails {
  private track: Strip
  private cloud: Strip
  private patches = new Map<Car, Patch[]>()
  private rng = random(9631)
  private surface: WetContact
  private ribbon = new Float32Array(12)
  private driver = new Vector4()
  private observer?: Car
  private grade = -1
  constructor(scene: Scene, light?: RawTexture) {
    this.track = new Strip(scene, 'tread')
    this.cloud = new Strip(scene, 'tyre mist', true, light)
    this.surface = new WetContact(scene)
  }
  reset() {
    this.patches.clear()
    this.observer = undefined
    this.track.clear()
    this.cloud.clear()
    this.rng = random(9631)
  }
  breakStrips() {
    this.patches.clear()
  }
  private drawMark(
    a: Patch,
    x: number,
    z: number,
    nx: number,
    nz: number,
    t: number,
    power: number,
    life: number,
    wet: number,
  ) {
    const p = this.ribbon
    // A small depth bias protects the receiving road only. Never stamp across a
    // hole, or fit the marks to the analytical terrain below the rendered road.
    const h = this.surface
    const left = h.height(x - nx, z - nz),
      right = h.height(x + nx, z + nz)
    const first = Number.isFinite(a.left) ? a.left : h.height(a.x - a.nx, a.z - a.nz)
    const second = Number.isFinite(a.right) ? a.right : h.height(a.x + a.nx, a.z + a.nz)
    a.left = left
    a.right = right
    if (!Number.isFinite(first + second + left + right)) return
    const lift = 0.009
    p[0] = a.x - a.nx
    p[1] = first + lift
    p[2] = a.z - a.nz
    p[3] = a.x + a.nx
    p[4] = second + lift
    p[5] = a.z + a.nz
    p[6] = x + nx
    p[7] = right + lift
    p[8] = z + nz
    p[9] = x - nx
    p[10] = left + lift
    p[11] = z - nz
    this.track.mark(p, t, power, life, wet)
  }
  wheel(car: Car, t: number, wet: number, grade: number, wetSpray = true) {
    const budget = tyreBudget[grade]
    if (this.grade !== grade) {
      this.grade = grade
      this.reset()
      this.track.resize(budget.marks)
      this.cloud.resize(budget.spray)
    }
    this.observer ??= car
    const speed = car.groundSpeed
    const [sx, sz] = dimensions[car.spec.shape]
    const width = tireWidth(car.build) * sx
    const along = Math.sin(car.yaw),
      forward = Math.cos(car.yaw)
    const roadSpray = clamp((speed - 6) / 32)
    let patches = this.patches.get(car)
    if (!patches) this.patches.set(car, (patches = []))
    for (let i = 0; i < 4; i++) {
      const [x, z] = wheelSites[i]
      const px = car.x + x * sx * forward + z * sz * along,
        pz = car.z - x * sx * along + z * sz * forward
      const supported = car.loads[i] > 100
      if (!patches[i]) {
        patches[i] = {
          x: px,
          z: pz,
          nx: width * forward,
          nz: -width * along,
          at: t,
          lastCloud: t,
          supported,
          left: NaN,
          right: NaN,
        }
        continue
      }
      const a = patches[i]
      const dx = px - a.x,
        dz = pz - a.z
      const len = Math.hypot(dx, dz)
      if (!supported || !a.supported || len > 7 || t < a.at || t - a.at > 0.27) {
        a.x = px
        a.z = pz
        a.nx = width * forward
        a.nz = -width * along
        a.at = a.lastCloud = t
        a.supported = supported
        a.left = a.right = NaN
        continue
      }
      const water = localWet(px, pz, wet)
      const pool = Math.min(water, car.water[i])
      const load = clamp(car.loads[i] / 2400)
      const contact = clamp((car.tires[i].slip - 0.12) * 2.05) * load
      const leading = car.speed >= 0 ? i < 2 : i >= 2
      const spray = (leading ? 0.08 + 0.17 * pool : 1) * clamp(0.66 * water + 0.71 * pool) * roadSpray * load
      const smoke = contact * (1 - water * 0.94)
      if (
        t - a.lastCloud >= budget.interval &&
        (wetSpray ? spray + smoke : smoke) > 0.061 &&
        (!leading || grade >= 2 || smoke > 0.2)
      ) {
        a.lastCloud = t
        const start = this.surface.height(px, pz)
        const h = Number.isFinite(start) ? start : ground(px, pz)
        const seed = this.rng()
        const drift = Math.sign(x) * (0.32 + this.rng() * 1.17 + spray * 1.24) + car.lateral * 0.08
        const velocity = clamp(car.speed * 0.13, -3, 4) * (1 - 0.7 * spray)
        const strength = Math.min(0.42, 0.38 * smoke + (wetSpray ? 0.28 * spray : 0))
        this.cloud.puff(
          px,
          h + 0.163,
          pz,
          velocity * along + drift * forward,
          wetSpray ? water : 0,
          velocity * forward - drift * along,
          t,
          strength,
          (0.95 + 0.38 * seed) * (1 - 0.42 * water),
          seed,
        )
        // Pooled water ejects a second, short ballistic fan. Keep it in the
        // same dynamic draw as the diffuse wake. Low emits just the latter.
        if (wetSpray && grade >= 2 && spray > 0.19) {
          const count = grade === 3 ? 1 + Number(pool > 0.28) + Number(pool > 0.68) : Number(pool > 0.17)
          for (let j = 0; j < count; j++) {
            const seed = this.rng(),
              kick = Math.sign(x) * (0.91 + 1.96 * seed + pool * 1.72)
            const back = -Math.sign(car.speed) * (0.73 + this.rng() * 2.7 + spray * 1.17)
            this.cloud.puff(
              px,
              h + 0.055,
              pz,
              back * along + kick * forward,
              2 + water,
              back * forward - kick * along,
              t,
              (0.27 + 0.36 * seed) * spray,
              0.21 + 0.24 * this.rng() + 0.13 * pool,
              seed,
            )
          }
        }
      }
      if (len < 0.235) continue
      const dir = dz * a.nx - dx * a.nz >= 0 ? 1 : -1
      const nx = (dz / len) * width * dir,
        nz = (-dx / len) * width * dir
      const strength = 0.67 * contact * (1 - 0.65 * water) + 0.27 * spray
      if (strength > 0.045) {
        this.drawMark(a, px, pz, nx, nz, t, strength, contact > 0.21 ? 21 - 15 * water : 2.78, water)
      } else {
        a.left = a.right = NaN
      }
      a.x = px
      a.z = pz
      a.nx = nx
      a.nz = nz
      a.at = t
    }
  }
  draw(t: number) {
    const car = this.observer
    if (car) this.driver.set(car.x, car.z, Math.sin(car.yaw), Math.cos(car.yaw))
    this.track.render(t)
    this.cloud.render(t, this.driver, car?.braking ? 1 : 0)
  }
}
