import { Constants } from '@babylonjs/core/Engines/constants'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { Camera } from '@babylonjs/core/Cameras/camera'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import type { Scene } from '@babylonjs/core/scene'
import type { CarView } from './car'
import type { Car } from '../../shared/physics'

/** Shared local orthographic height shadow. Low uses the contact decal,
 * Medium includes cars, High and Ultra include nearby static street furniture.
 * Store caster elevation relative to the snapped local origin after projecting along a key light.
 * Compare receiver height so a car on an overpass does not shade the top of a nearby hill. */
export const carShadowSample = `
uniform sampler2D carShadow;
#ifdef LITE_STREET
const vec4 shadowOrigin=vec4(0.);
#else
uniform vec4 shadowOrigin;
#endif

float roadCast(vec3 p){
 if(shadowOrigin.w<=0.)return 0.;
 vec2 uv=.5+(p.xz-shadowOrigin.xy-vec2(.53,-.33)*(p.y-shadowOrigin.z))/shadowOrigin.w;
 if(any(lessThan(uv,vec2(.015)))||any(greaterThan(uv,vec2(.985))))return 0.;
 float height=clamp((p.y-shadowOrigin.z+12.)/24.,0.,1.)+.0047;
 vec2 off=vec2(shadowOrigin.w<70.?.00165:.00112);
 vec2 a=texture2D(carShadow,uv+off).rg;
 vec2 b=texture2D(carShadow,uv-off).rg;
 vec2 c=texture2D(carShadow,uv+vec2(off.x,-off.y)).rg;
 vec2 d=texture2D(carShadow,uv+vec2(-off.x,off.y)).rg;
 float edge=smoothstep(.008,.09,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 vec4 occluded=smoothstep(height,height+.012,vec4(a.x,b.x,c.x,d.x));
 // Street shade leaves the emissive pavement pools legible in both weathers.
 return .25*edge*dot(occluded,mix(vec4(.42),vec4(1.),vec4(a.y,b.y,c.y,d.y)));
}
`

export class LocalCarShadow {
  private target: RenderTargetTexture
  private camera: FreeCamera
  private ink: ShaderMaterial
  private streetInk: ShaderMaterial
  private known = new WeakSet<AbstractMesh>()
  private casters: AbstractMesh[] = []
  private anchorX = Infinity
  private anchorZ = Infinity
  private origin = new Vector4()
  private aim = new Vector3()
  private list: AbstractMesh[] = []
  private ids: number[] = []
  constructor(
    private scene: Scene,
    private road: ShaderMaterial,
    readonly quality: number,
    private facade?: ShaderMaterial,
  ) {
    const size = Math.min(scene.getEngine().getCaps().maxRenderTextureSize, quality === 3 ? 1024 : 512)
    const camera = (this.camera = new FreeCamera('vehicle key', new Vector3(0, 32, 0), scene))
    camera.mode = Camera.ORTHOGRAPHIC_CAMERA
    camera.orthoLeft = camera.orthoBottom = -66
    camera.orthoRight = camera.orthoTop = 66
    camera.upVector.set(0, 0, 1)
    camera.minZ = 0.1
    camera.maxZ = 120
    const t = (this.target = new RenderTargetTexture(
      'vehicle caster heights',
      size,
      scene,
      false,
      false,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,
      false,
      Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    ))
    t.activeCamera = camera
    t.renderList = this.list
    t.renderParticles = false
    t.renderSprites = false
    t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
    t.clearColor = new Color4(0, 0, 0, 1)
    // Origin moves with the car. Never sample last frame's map using today's projection.
    t.refreshRate = 1
    this.ink = new ShaderMaterial(
      'vehicle height ink',
      scene,
      {
        vertexSource: `precision highp float;attribute vec3 position;uniform mat4 world;uniform vec4 shadowOrigin;
      varying float h;void main(){vec3 p=(world*vec4(position,1.)).xyz;float y=p.y-shadowOrigin.z;
      vec2 g=(p.xz-shadowOrigin.xy-vec2(.53,-.33)*y)/(shadowOrigin.w*.5);
      h=clamp((y+12.)/24.,0.,1.);gl_Position=vec4(g,1.-2.*h,1.);}`,
        fragmentSource: `precision highp float;varying float h;void main(){gl_FragColor=vec4(h,1.,0.,1.);}`,
      },
      { attributes: ['position'], uniforms: ['world', 'shadowOrigin'] },
    )
    this.ink.backFaceCulling = false
    this.streetInk = new ShaderMaterial(
      'street caster ink',
      scene,
      {
        vertexSource: `precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      uniform vec4 shadowOrigin;
      varying float h;
      void main(){
        float k=mod(color.a,32.);
        vec3 p=position;
        float y=p.y-shadowOrigin.z;
        vec2 g=(p.xz-shadowOrigin.xy-vec2(.53,-.33)*y)/(shadowOrigin.w*.5);
        h=clamp((y+12.)/24.,0.,1.);
        // Skip glow cards, foliage rectangles, tiled road lips and overlays.
        bool solid=k<1.5 || (k>10.5 && k<14.5) || (k>21.5 && k<24.5);
        gl_Position=solid?vec4(g,1.-2.*h,1.):vec4(2.,2.,2.,1.);
      }`,
        fragmentSource: `precision highp float;varying float h;void main(){gl_FragColor=vec4(h,0.,0.,1.);}`,
      },
      { attributes: ['position', 'color'], uniforms: ['shadowOrigin'] },
    )
    this.streetInk.backFaceCulling = false
    road.setTexture('carShadow', t)
    this.facade?.setTexture('carShadow',t)
  }
  private streetCasters(x: number, z: number, span: number) {
    // Only identity-transform world batches. Reuse the spatially culled
    // candidate list, refreshing on travel rather than every physics tick.
    if ((this.anchorX - x) ** 2 + (this.anchorZ - z) ** 2 >= 36) {
      this.anchorX = x
      this.anchorZ = z
      this.casters.length = 0
      const all = this.scene.getActiveMeshCandidates()
      for (let i = 0; i < all.length; i++) {
        const mesh = all.data[i]
        if (mesh.name !== 'block' || !mesh.isWorldMatrixFrozen) continue
        const b = mesh.getBoundingInfo().boundingBox
        const near = span * 0.5 + 14
        if (
          b.maximumWorld.x < x - near ||
          b.minimumWorld.x > x + near ||
          b.maximumWorld.z < z - near ||
          b.minimumWorld.z > z + near
        )
          continue
        this.casters.push(mesh)
      }
      if (this.casters.length > 8) {
        const score = (m: AbstractMesh) => {
          const c = m.getBoundingInfo().boundingBox.centerWorld
          return (c.x - x) ** 2 + (c.z - z) ** 2
        }
        this.casters.sort((a, b) => score(a) - score(b))
        this.casters.length = 8
      }
      for (const m of this.casters)
        if (!this.known.has(m)) {
          this.target.setMaterialForRendering(m, this.streetInk)
          this.known.add(m)
        }
    }
    this.streetInk.setVector4('shadowOrigin', this.origin)
    for (const m of this.casters) this.list.push(m)
  }
  update(cars: Car[], views: CarView[], environment: number, p = cars[0]) {
    const span = this.quality === 3 ? 82 : 58,
      size = this.target.getSize().width
    const step = span / size
    const x = Math.round(p.x / step) * step,
      z = Math.round(p.z / step) * step
    this.origin.set(x, z, p.y, span)
    this.ink.setVector4('shadowOrigin', this.origin)
    this.road.setVector4('shadowOrigin', this.origin)
    this.facade?.setVector4('shadowOrigin',this.origin)
    this.camera.position.set(x, p.y + 35, z)
    this.aim.set(x, p.y, z)
    this.camera.setTarget(this.aim)
    this.ids.length = 0
    for (let i = 0; i < cars.length; i++)
      if (
        cars[i].body.isEnabled() &&
        Math.abs(cars[i].x - x) < span * 0.48 &&
        Math.abs(cars[i].z - z) < span * 0.48 &&
        Math.abs(cars[i].y - p.y) < 10
      )
        this.ids.push(i)
    this.ids.sort(
      (a, b) => (cars[a].x - x) ** 2 + (cars[a].z - z) ** 2 - (cars[b].x - x) ** 2 - (cars[b].z - z) ** 2,
    )
    this.list.length = 0
    for (let j = 0; j < Math.min(this.ids.length, this.quality === 3 ? 4 : 2); j++) {
      const m = views[this.ids[j]].shadowBody()
      if (!m || !m.isEnabled()) continue
      if (!this.known.has(m)) {
        this.target.setMaterialForRendering(m, this.ink)
        this.known.add(m)
      }
      this.list.push(m)
    }
    if (environment >= 2) this.streetCasters(x, z, span)
    // Reapply in case the engine wrapped the supplied Array on assignment.
    if (this.target.renderList !== this.list) this.target.renderList = this.list
    if (!this.scene.customRenderTargets.includes(this.target))
      this.scene.customRenderTargets.unshift(this.target)
  }
  dispose() {
    this.road.setVector4('shadowOrigin', this.origin.set(0, 0, 0, 0))
    this.facade?.setVector4('shadowOrigin', this.origin)
    const at = this.scene.customRenderTargets.indexOf(this.target)
    if (at >= 0) this.scene.customRenderTargets.splice(at, 1)
    this.target.dispose()
    this.ink.dispose()
    this.streetInk.dispose()
    this.camera.dispose()
  }
}
