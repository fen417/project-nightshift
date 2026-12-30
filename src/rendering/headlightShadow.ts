import { Constants } from '@babylonjs/core/Engines/constants'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import type { Vector4 } from '@babylonjs/core/Maths/math.vector'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import type { Scene } from '@babylonjs/core/scene'
import type { CarView } from './car'
import { HeightCaptureSignature } from './shadowCapture'
import type { LocalCarShadow } from './localCarShadow'

// Single central visibility projection for the pair of dipped beams.
// Use explicit light coordinates for both passes, independent of camera jitter.
function depthMaterial(scene: Scene, street: boolean, pose: Vector4, mount: Vector4) {
  const ink = new ShaderMaterial(street ? 'street beam depth' : 'traffic beam depth',scene,{
    vertexSource: `precision highp float;
      attribute vec3 position;
      ${street ? 'attribute vec4 color;' : ''}
      uniform mat4 world;
      uniform vec4 beamPose,optic;
      varying float forwardDepth;
      void main(){
        vec3 p=(world*vec4(position,1.)).xyz;
        vec2 delta=p.xz-beamPose.xy;
        float x=dot(delta,vec2(beamPose.w,-beamPose.z));
        float z=dot(delta,beamPose.zw)-optic.z;
        float y=p.y-optic.x-optic.y*z;
        forwardDepth=z;
        gl_Position=vec4(x/.82,(y+.10*z)/.28,1.006*z-.46,z);
        ${street ? `float k=mod(color.a,32.);
        bool solid=k<1.5 || (k>10.5 && k<14.5) || (k>21.5 && k<24.5);
        if(!solid)gl_Position=vec4(2.,2.,2.,1.);` : ''}
      }`,
    fragmentSource: `precision highp float;
      varying float forwardDepth;
      void main(){
        vec2 v=fract(clamp(forwardDepth/78.,0.,.9999)*vec2(1.,255.));
        gl_FragColor=vec4(v.x-v.y/255.,v.y,0.,1.);
      }`
  },{attributes:street ? ['position','color'] : ['position'], uniforms:['world','beamPose','optic']})
  ink.backFaceCulling = false
  return ink.setVector4('beamPose',pose).setVector4('optic',mount)
}

export class HeadlightShadow {
  readonly target: RenderTargetTexture
  private street: ShaderMaterial
  private traffic: ShaderMaterial
  private known = new WeakSet<AbstractMesh>()
  private signature = new HeightCaptureSignature()
  private blocks: AbstractMesh[] = []
  private list: AbstractMesh[] = []
  constructor(private scene: Scene, readonly width: number, private pose: Vector4, private mount: Vector4,
    private receivers: ShaderMaterial[]) {
    this.street = depthMaterial(scene,true,pose,mount)
    this.traffic = depthMaterial(scene,false,pose,mount)
    const t = this.target = new RenderTargetTexture('Dipped beam visibility',{width,height:width*3/8},
      scene,false,false,Constants.TEXTURETYPE_UNSIGNED_BYTE,false,Constants.TEXTURE_NEAREST_SAMPLINGMODE)
    t.renderList = []
    t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
    t.clearColor = new Color4(1,1,1,1)
    t.renderParticles = t.renderSprites = false
    t.refreshRate = 0
    t.customIsReadyFunction = m => (m.name === 'block' || m.name === 'height caster' ? this.street : this.traffic).isReady(m)
    for (const m of receivers) m.setTexture('beamDepth',t)
    scene.customRenderTargets.unshift(t)
  }
  private intersects(x: number,z: number,w: number,d: number) {
    const p = this.pose, dx = x-p.x, dz = z-p.y
    const f = dx*p.z+dz*p.w-this.mount.z, a = Math.abs(p.z), b = Math.abs(p.w)
    const extent = a*w+b*d
    if (f + extent < .22 || f - extent > 77) return false
    // Support of the AABB along the two actual projector side planes.
    // Using independent maxima for depth and lateral offset admitted
    // entire blocks beside the light, displacing real occluders on turns.
    const s = dx*p.w - dz*p.z
    return s - .82*f <= Math.abs(p.w - .82*p.z)*w + Math.abs(p.z + .82*p.w)*d &&
          -s - .82*f <= Math.abs(p.w + .82*p.z)*w + Math.abs(p.z - .82*p.w)*d
  }
  private score = (m: AbstractMesh) => {
    const b = m.getBoundingInfo().boundingBox, c = b.centerWorld, e = b.extendSizeWorld
    return Math.max(0,Math.abs(c.x-this.pose.x)-e.x)**2 + Math.max(0,Math.abs(c.z-this.pose.y)-e.z)**2
  }
  private compare = (a: AbstractMesh,b: AbstractMesh) => this.score(a)-this.score(b)
  private add(m: AbstractMesh, ink: ShaderMaterial) {
    if (!this.known.has(m)) {
      this.target.setMaterialForRendering(m,ink)
      this.known.add(m)
    }
    this.list.push(m)
  }
  update(cars: CarView[],anchor: number, local?: LocalCarShadow) {
    this.list.length = this.blocks.length = 0
    const candidates = this.scene.getActiveMeshCandidates()
    for (let i=0;i<candidates.length;i++) {
      const m = candidates.data[i]
      if (m.name !== 'block' || !m.isWorldMatrixFrozen || !m.isVisible || !m.isEnabled()) continue
      const b = m.getBoundingInfo().boundingBox, c = b.centerWorld, e = b.extendSizeWorld
      if (this.intersects(c.x,c.z,e.x,e.z)) this.blocks.push(m)
    }
    const budget = 5
    if (this.width <= 512 && this.blocks.length > budget) {
      this.blocks.sort(this.compare)
      this.blocks.length = budget
    }
    for (const m of this.blocks) {
      const caster = local ? local.streetCaster(m) : m
      if (caster) this.add(caster,this.street)
    }
    for (let i=0;i<cars.length;i++) {
      if (i===anchor || !cars[i].root.isEnabled()) continue
      const p = cars[i].root.position
      if (!this.intersects(p.x,p.z,3,3)) continue
      const m = cars[i].shadowBody()
      if (m?.isEnabled() && m.isVisible) this.add(m,this.traffic)
    }
    const submitted = this.target.renderList!
    if (submitted.length!==this.list.length || this.list.some((m,i)=>submitted[i]!==m))
      submitted.splice(0,submitted.length,...this.list)
    // beamReady=0 bypasses the sampler entirely. No need to clear an
    // empty map each time the car moves out on to an open road.
    if (this.list.length && this.signature.changed(this.pose,this.list,this.mount)) this.target.resetRefreshCounter()
    for (const m of this.receivers) m.setFloat('beamReady',this.list.length ? 1/this.width : 0)
  }
  dispose() {
    const at = this.scene.customRenderTargets.indexOf(this.target)
    if (at>=0) this.scene.customRenderTargets.splice(at,1)
    this.target.dispose()
    this.street.dispose()
    this.traffic.dispose()
  }
}
