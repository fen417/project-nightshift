import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { Effect } from '@babylonjs/core/Materials/effect'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'

const slots = 6
type Pose = { x: number; y: number; z: number; yaw: number; tick: number }
export const motionUniforms = [
  'priorFromEye',
  'eyeAxes',
  'bounds',
  'transforms',
  'displacements',
  'movingCount',
  'jitter',
]

// Calculate screen velocity on demand from the visible depth. Car roots use
// rendered (interpolated) transforms. The fitted volumes are approximate:
// keep wheels, disocclusions and transparent edges subject to colour clipping.
export const velocityShader = `
uniform mat4 priorFromEye,eyeAxes;
uniform vec4 bounds[6],transforms[6],displacements[6];
uniform int movingCount;
uniform vec2 jitter;
vec4 historyPosition(vec3 point){
 vec3 rel=mat3(eyeAxes)*point;
 for(int i=0;i<6;i++){
   if(i>=movingCount || point.z>68.)break;
   vec3 p=rel-bounds[i].xyz;
   if(p.y<.09||p.y>1.96||dot(p.xz,p.xz)>10.)continue;
   vec4 basis=transforms[i];
   vec2 local=vec2(dot(p.xz,vec2(basis.x,-basis.y)),dot(p.xz,basis.yx));
   if(any(greaterThan(abs(local),basis.zw)))continue;
   vec4 d=displacements[i];
   vec2 rotated=d.w*p.xz;
   float s=bounds[i].w;
   rotated+=s*vec2(p.z,-p.x);
   vec3 shift=d.xyz+vec3(rotated.x-p.x,0.,rotated.y-p.z);
   point+=shift*mat3(eyeAxes);
   break;
 }
 return priorFromEye*vec4(point,1.);
}
`

export class FrameMotion {
  private prior = Matrix.Identity()
  private viewToWorld = Matrix.Identity()
  private fromEye = Matrix.Identity()
  private previous = new WeakMap<TransformNode, Pose>()
  private bounds = new Float32Array(slots * 4)
  private basis = new Float32Array(slots * 4)
  private delta = new Float32Array(slots * 4)
  private distances = new Float32Array(slots)
  private eye = Vector3.Zero()
  private forward = Vector3.Zero()
  private tick = 0
  private count = 0
  private last = -1
  valid = false
  travel = 0
  jx = 0
  jy = 0
  reset() {
    this.last = -1
    this.valid = false
  }
  prepare(camera: FreeCamera, cars: readonly { root: TransformNode }[], mode: number) {
    const v = camera.getViewMatrix(),
      p = camera.getProjectionMatrix(),
      eye = camera.position
    v.invertToRef(this.viewToWorld)
    const m = this.viewToWorld.m
    this.valid =
      mode >= 0 &&
      this.last === mode &&
      Vector3.DistanceSquared(eye, this.eye) < 196 &&
      m[8] * this.forward.x + m[9] * this.forward.y + m[10] * this.forward.z > 0.91
    this.travel = this.valid ? Vector3.Distance(eye, this.eye) : 0
    this.last = mode
    this.eye.copyFrom(eye)
    this.forward.set(m[8], m[9], m[10])
    this.viewToWorld.multiplyToRef(this.prior, this.fromEye)
    v.multiplyToRef(p, this.prior)
    this.count = 0
    this.tick++
    for (const { root } of cars) {
      if (!root.isEnabled()) continue
      const { x, y, z } = root.position,
        yaw = root.rotation.y
      const a = x - eye.x,
        b = y - eye.y,
        c = z - eye.z,
        dist = a * a + b * b + c * c
      if (dist > 4096 || a * m[8] + b * m[9] + c * m[10] < -3) continue
      let old = this.previous.get(root)
      if (!old) {
        old = { x, y, z, yaw, tick: -1 }
        this.previous.set(root, old)
      }
      const dx = old.x - x,
        dy = old.y - y,
        dz = old.z - z,
        turn = old.yaw - yaw
      const track = old.tick === this.tick - 1 && dx * dx + dy * dy + dz * dz < 196
      old.x = x
      old.y = y
      old.z = z
      old.yaw = yaw
      old.tick = this.tick
      if (!track) continue
      let slot = this.count
      if (slot === slots) {
        slot = 0
        for (let j = 1; j < slots; j++) if (this.distances[j] > this.distances[slot]) slot = j
        if (dist >= this.distances[slot]) continue
      } else this.count++
      this.distances[slot] = dist
      const j = slot * 4
      this.bounds[j] = a
      this.bounds[j + 1] = b
      this.bounds[j + 2] = c
      this.bounds[j + 3] = Math.sin(turn)
      this.basis[j] = Math.cos(yaw)
      this.basis[j + 1] = Math.sin(yaw)
      this.basis[j + 2] = 1.04 * root.scaling.x
      this.basis[j + 3] = 2.39 * root.scaling.z
      this.delta[j] = dx
      this.delta[j + 1] = dy
      this.delta[j + 2] = dz
      this.delta[j + 3] = Math.cos(turn)
    }
  }
  bind(e: Effect) {
    e.setMatrix('priorFromEye', this.fromEye)
    e.setMatrix('eyeAxes', this.viewToWorld)
    e.setInt('movingCount', this.count)
    e.setFloatArray4('bounds', this.bounds)
    e.setFloatArray4('transforms', this.basis)
    e.setFloatArray4('displacements', this.delta)
    e.setFloat2('jitter', this.jx, this.jy)
  }
}
