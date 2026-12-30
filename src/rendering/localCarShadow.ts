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
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { HeightCaptureSignature, compactStreetCaster, shadowSlopeX, shadowSlopeZ } from './shadowCapture'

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
 vec2 uv=.5+(p.xz-shadowOrigin.xy-vec2(${shadowSlopeX},${shadowSlopeZ})*(p.y-shadowOrigin.z))/shadowOrigin.w;
 if(any(lessThan(uv,vec2(.015)))||any(greaterThan(uv,vec2(.985))))return 0.;
 float height=clamp((p.y-shadowOrigin.z+12.)/24.,0.,1.)+.0047;
 vec2 off=vec2(shadowOrigin.w<70.?.00165:.00112);
 vec2 a=fieldTap(carShadow,uv+off).rg;
 vec2 b=fieldTap(carShadow,uv-off).rg;
 vec2 c=fieldTap(carShadow,uv+vec2(off.x,-off.y)).rg;
 vec2 d=fieldTap(carShadow,uv+vec2(-off.x,off.y)).rg;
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
  private signature = new HeightCaptureSignature()
  private compact = new Map<AbstractMesh, Mesh | null>()
  private revisions = new WeakMap<AbstractMesh, number>()
  private compactBytes = 0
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
    // Babylon observes this array. A first push into an empty renderList
    // invalidates light state on every mesh, so stage casters separately.
    t.renderList = []
    t.renderParticles = false
    t.renderSprites = false
    t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
    t.clearColor = new Color4(0, 0, 0, 1)
    // A cache is safe here, unlike the lit planar reflection: the two
    // caster shaders depend only on world matrices, vertex buffers and the
    // snapped origin. Invalidate before rendering whenever any changes.
    // Babylon automatically retries a once-only target for unready meshes.
    t.refreshRate = 0
    this.ink = new ShaderMaterial(
      'vehicle height ink',
      scene,
      {
        vertexSource: `precision highp float;attribute vec3 position;uniform mat4 world;uniform vec4 shadowOrigin;
      varying float h;void main(){vec3 p=(world*vec4(position,1.)).xyz;float y=p.y-shadowOrigin.z;
      vec2 g=(p.xz-shadowOrigin.xy-vec2(${shadowSlopeX},${shadowSlopeZ})*y)/(shadowOrigin.w*.5);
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
        vec2 g=(p.xz-shadowOrigin.xy-vec2(${shadowSlopeX},${shadowSlopeZ})*y)/(shadowOrigin.w*.5);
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
    // Once-only targets must retry if the *shadow pass* program is still
    // linking. Readiness of the normal paint/street shader is not enough.
    t.customIsReadyFunction = (mesh) => mesh.isReady(false) &&
      (mesh.name === 'block' || mesh.name === 'height caster' ? this.streetInk : this.ink).isReady(mesh)
    t.anisotropicFilteringLevel = 1
    road.setTexture('carShadow', t)
    this.facade?.setTexture('carShadow',t)
  }
  private compactCaster(source: AbstractMesh) {
    if (!(source instanceof Mesh) || !source.isWorldMatrixFrozen) return
    const p = source.getVerticesData('position'), c = source.getVerticesData('color'), i = source.getIndices()
    if (!p || !c || !i) return
    const data = compactStreetCaster(p,c,i)
    if (!data || data.bytes + this.compactBytes > 3*1048576) return
    this.compactBytes += data.bytes
    if (!data.indices.length) {
      this.compact.set(source, null)
      return
    }
    const m = new Mesh('height caster', this.scene)
    const v = new VertexData()
    v.positions = data.positions; v.colors = data.colors; v.indices = data.indices
    v.applyToMesh(m)
    m.material = this.streetInk
    m.layerMask = 0 // explicit shadow list only; neither the main nor other capture cameras
    m.metadata = {reflectionDetail:false}
    m.isPickable = false
    m.freezeWorldMatrix()
    this.compact.set(source,m)
  }
  /** Both lights use exactly the same solid tags. Fall back to the live
   * source immediately after a lamp is knocked down or restored. */
  streetCaster(source: AbstractMesh) {
    if (this.revisions.get(source) !== (source.metadata?.shadowRevision ?? 0)) return source
    const subset = this.compact.get(source)
    return subset === undefined ? source : subset
  }
  private streetCasters(span: number, allowBuild: boolean) {
    const x = this.origin.x - shadowSlopeX * this.origin.z
    const z = this.origin.y - shadowSlopeZ * this.origin.z
    // Pad by the maximum travel before refresh. The exact check runs
    // every frame in projected space, including vertical motion.
    const near = span * 0.5 + 0.1
    const travel = 6
    if ((this.anchorX - x) ** 2 + (this.anchorZ - z) ** 2 >= travel * travel) {
      this.anchorX = x
      this.anchorZ = z
      this.casters.length = 0
      const all = this.scene.getActiveMeshCandidates()
      for (let i = 0; i < all.length; i++) {
        const mesh = all.data[i]
        if (mesh.name !== 'block' || !mesh.isWorldMatrixFrozen) continue
        const b = mesh.metadata?.shadowFootprint
        if (b && (b.maxX < x - near - travel || b.minX > x + near + travel ||
                  b.maxZ < z - near - travel || b.minZ > z + near + travel)) continue
        this.casters.push(mesh)
        if (!this.known.has(mesh)) {
          this.target.setMaterialForRendering(mesh, this.streetInk)
          this.known.add(mesh)
        }
      }
    }
    this.streetInk.setVector4('shadowOrigin', this.origin)
    let built = false
    for (const m of this.casters) {
      if (m.isDisposed() || !m.isEnabled() || !m.isVisible) continue
      const b = m.metadata?.shadowFootprint
      if (b && (b.maxX < x - near || b.minX > x + near || b.maxZ < z - near || b.minZ > z + near)) continue
      // Build at most one subset during a loading-overlay render. Never
      // introduce a geometry upload hitch while a player is driving.
      if (allowBuild && !built && !this.compact.has(m) && this.compact.size < 8) {
        this.compactCaster(m)
        this.revisions.set(m,m.metadata?.shadowRevision ?? 0)
        if (!this.compact.has(m)) this.compact.set(m,m as Mesh)
        built = true
      }
      const subset = this.streetCaster(m)
      if (subset === null) continue
      this.list.push(subset && subset !== m && this.streetInk.isReady(subset) ? subset : m)
    }
  }
  update(cars: Car[], views: CarView[], environment: number, p = cars[0], allowBuild = false) {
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
        Math.abs(cars[i].x - x) < span * 0.48 &&
        Math.abs(cars[i].z - z) < span * 0.48 &&
        Math.abs(cars[i].y - p.y) < 10 && cars[i].body.isEnabled()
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
    if (environment >= 2) this.streetCasters(span, allowBuild)
    const submitted = this.target.renderList!
    if (submitted.length !== this.list.length || this.list.some((m, i) => submitted[i] !== m))
      submitted.splice(0, submitted.length, ...this.list)
    if (this.signature.changed(this.origin, this.list)) this.target.resetRefreshCounter()
    if (!this.scene.customRenderTargets.includes(this.target))
      this.scene.customRenderTargets.unshift(this.target)
  }
  dispose() {
    this.road.setVector4('shadowOrigin', this.origin.set(0, 0, 0, 0))
    this.facade?.setVector4('shadowOrigin', this.origin)
    const at = this.scene.customRenderTargets.indexOf(this.target)
    if (at >= 0) this.scene.customRenderTargets.splice(at, 1)
    this.target.dispose()
    for (const [source, subset] of this.compact)
      if (subset && subset !== source) subset.dispose()
    this.compact.clear()
    this.ink.dispose()
    this.streetInk.dispose()
    this.camera.dispose()
  }
}
