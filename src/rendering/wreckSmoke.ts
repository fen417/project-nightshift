import { Constants } from '@babylonjs/core/Engines/constants'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { RawTexture3D } from '@babylonjs/core/Materials/Textures/rawTexture3D'
import { CreateIcoSphereVertexData } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.pure'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Unit } from '../../shared/police/unit'
import { clamp, offset, random } from '../../shared/roads'

// The closed hull only bounds the rays. Density lives in three dimensions.
// position = centre, normal = hull vertex in local space, color = radius,
// extinction, age and turbulence seed.
const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec3 cameraPosition;
varying vec3 ray,eye;
varying vec4 puff;
void main(){
  eye=(cameraPosition-position)/color.x;
  ray=normal-eye;
  puff=color;
  gl_Position=viewProjection*vec4(position+normal*color.x,1.);
}`
const fragmentSource = `
precision highp float;
uniform highp sampler3D field;
uniform float steps;
varying vec3 ray,eye;
varying vec4 puff;
void main(){
  vec3 d=normalize(ray);
  vec3 centre=eye-dot(eye,d)*d;
  float halfLen=sqrt(max(0.,1.-dot(centre,centre)));
  if(halfLen<.01) discard;
  float stride=2.*halfLen/steps;
  vec3 p=centre+d*(.5*stride-halfLen);
  vec3 drift=vec3(.024,-.056,.019)*puff.z+puff.w;
  float tr=1.;
  vec3 light=vec3(0.);
  for(int i=0;i<7;i++){
    if(float(i)>=steps)break;
    vec3 uv=p*.095+drift;
    float n=texture(field,uv).r*.70+texture(field,uv*2.31-drift*.65).r*.30;
    float core=1.-dot(p,p);
    float rho=smoothstep(.14,.82,core+(n-.51)*2.05)*core;
    float a=1.-exp(-stride*rho*puff.y);
    float lit=clamp(.46+.36*p.y-.33*core+.81*(n-.5)+.21*puff.z,0.,1.);
    vec3 col=mix(vec3(.042,.046,.059),vec3(.49,.51,.55),lit);
    light+=tr*a*col;
    tr*=1.-a;
    p+=stride*d;
  }
  gl_FragColor=vec4(light/max(.0001,1.-tr),1.-tr);
}`

type Puff = {
  id: number
  born: number
  seed: number
  power: number
  x: number
  y: number
  z: number
  vx: number
  vz: number
  px: number
  py: number
  pz: number
  distance: number
}
const capacity = 48
const lifetime = 2.45

export class WreckSmoke {
  private readonly mesh: Mesh
  private readonly mat: ShaderMaterial
  private readonly field: RawTexture3D
  private readonly particles: Puff[] = []
  private readonly last = new Map<number, number>()
  private readonly rng = random(3701)
  private readonly centres: Float32Array
  private readonly params: Float32Array
  private readonly size: number
  private readonly count: number
  private clock = -1
  constructor(scene: Scene) {
    const shape = CreateIcoSphereVertexData({ subdivisions: 1, radius: 1.27 })
    const local = shape.positions!,
      faces = shape.indices!
    this.size = local.length / 3
    this.count = faces.length
    this.centres = new Float32Array(local.length * capacity)
    this.params = new Float32Array(this.size * 4 * capacity)
    const hull = new Float32Array(this.centres.length),
      indices = new Uint16Array(faces.length * capacity)
    for (let i = 0; i < capacity; i++) {
      hull.set(local, i * local.length)
      for (let j = 0; j < faces.length; j++) indices[i * faces.length + j] = faces[j] + i * this.size
    }
    const data = Uint8Array.from({ length: 32 ** 3 }, () => this.rng() * 256)
    this.field = new RawTexture3D(
      data,
      32,
      32,
      32,
      Constants.TEXTUREFORMAT_RED,
      scene,
      false,
      false,
      Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    )
    this.field.wrapU = this.field.wrapV = this.field.wrapR = Constants.TEXTURE_WRAP_ADDRESSMODE
    this.mat = new ShaderMaterial(
      'engine smoke',
      scene,
      { vertexSource, fragmentSource },
      {
        attributes: ['position', 'normal', 'color'],
        uniforms: ['viewProjection', 'cameraPosition', 'steps'],
        samplers: ['field'],
        needAlphaBlending: true,
      },
    )
    this.mat.disableDepthWrite = true
    this.mat.setTexture('field', this.field)
    this.mesh = new Mesh('engine smoke volumes', scene)
    this.mesh.isPickable = false
    this.mesh.alwaysSelectAsActiveMesh = true
    this.mesh.material = this.mat
    this.mesh.setVerticesData('position', this.centres, true)
    this.mesh.setVerticesData('normal', hull)
    this.mesh.setVerticesData('color', this.params, true)
    this.mesh.setIndices(indices)
  }
  update(units: Unit[], now: number, eye: Vector3, quality: number) {
    if (now < this.clock) {
      this.particles.length = 0
      this.last.clear()
    }
    this.clock = now
    const clouds = this.particles
    const limit = [12, 22, 34, capacity][quality]
    const range = 65 + quality * 20
    for (let i = clouds.length - 1; i >= 0; i--) {
      const p = clouds[i]
      if (now - p.born >= lifetime || !units.some((u) => u.id === p.id && u.duty !== 'reserve'))
        clouds.splice(i, 1)
    }
    if (clouds.length > limit) {
      clouds.sort((a, b) => b.born - a.born)
      clouds.length = limit
    }
    for (const u of units) {
      if (u.duty === 'reserve' || u.health >= 0.27 || Math.hypot(eye.x - u.car.x, eye.z - u.car.z) > range)
        continue
      const c = u.car,
        wreck = u.duty === 'wreck'
      if (now - (this.last.get(u.id) ?? -Infinity) < (0.31 - 0.059 * quality) * (wreck ? 1 : 1.42)) continue
      this.last.set(u.id, now)
      if (clouds.length >= limit) {
        let oldest = 0
        for (let j = 1; j < clouds.length; j++) if (clouds[j].born < clouds[oldest].born) oldest = j
        clouds.splice(oldest, 1)
      }
      const seed = this.rng(),
        { x, z } = offset(c, (seed - 0.5) * 0.47, 1.48)
      clouds.push({
        id: u.id,
        born: now,
        seed,
        power: wreck ? 1.7 : 0.68,
        x,
        y: c.y + 0.84 - c.pitch * 1.48,
        z,
        vx: clamp(c.speed * Math.sin(c.yaw) + c.lateral * Math.cos(c.yaw), -12, 12),
        vz: clamp(c.speed * Math.cos(c.yaw) - c.lateral * Math.sin(c.yaw), -12, 12),
        px: 0,
        py: 0,
        pz: 0,
        distance: 0,
      })
    }
    this.mesh.setEnabled(clouds.length > 0)
    if (!clouds.length) return
    for (const p of clouds) {
      const age = now - p.born,
        tail = 0.13 * (1 - Math.exp(-age * 5)),
        phase = p.seed * 6.28 + age * 2.3
      p.px = p.x + tail * p.vx + age * (0.39 + 0.19 * Math.sin(phase))
      p.pz = p.z + tail * p.vz + age * (-0.16 + 0.13 * Math.cos(phase))
      p.py = p.y + age * (1.08 + 0.25 * p.seed)
      p.distance = Math.hypot(p.px - eye.x, p.py - eye.y, p.pz - eye.z)
    }
    clouds.sort((a, b) => b.distance - a.distance)
    let cursor = 0
    for (const p of clouds) {
      const age = now - p.born,
        life = age / lifetime,
        r = (0.38 + 0.58 * age) * (0.87 + 0.25 * p.seed)
      const fade =
        clamp(age * 10) *
        Math.pow(1 - life, 1.42) *
        clamp((range - p.distance) / 18) *
        clamp((p.distance / r - 1.3) * 1.6)
      if (fade < 0.002) continue
      for (let j = 0; j < this.size; j++, cursor++) {
        this.centres[3 * cursor] = p.px
        this.centres[3 * cursor + 1] = p.py
        this.centres[3 * cursor + 2] = p.pz
        this.params[4 * cursor] = r
        this.params[4 * cursor + 1] = fade * p.power
        this.params[4 * cursor + 2] = age
        this.params[4 * cursor + 3] = p.seed
      }
    }
    this.mesh.setEnabled(cursor > 0)
    if (!cursor) return
    this.mat.setFloat('steps', quality + 4)
    this.mesh.updateVerticesData('position', this.centres, false)
    this.mesh.updateVerticesData('color', this.params, false)
    this.mesh.subMeshes[0].indexCount = (cursor / this.size) * this.count
  }
  dispose() {
    this.mesh.dispose()
    this.mat.dispose()
    this.field.dispose()
  }
}
