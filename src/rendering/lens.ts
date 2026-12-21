import { Effect } from '@babylonjs/core/Materials/effect'
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess'
import { FxaaPostProcess } from '@babylonjs/core/PostProcesses/fxaaPostProcess'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Engine } from '@babylonjs/core/Engines/engine'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'
import { rearGlass } from './rearView'
import { hdrAvailable, sceneSamples } from './renderBudget'

const start = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 pixel;
`
// The colour shaders use an sRGB-like working curve. Accumulate the energy
// of the four bilinear taps in linear space and preserve bright, thin signs.
Effect.ShadersStore['lioraExtractFragmentShader'] =
  start +
  `
vec3 hot(vec2 d){
 vec3 c=clamp(texture2D(textureSampler,vUV+d*pixel).rgb,0.,4.);
 return c*c*smoothstep(.38,.92,max(c.r,max(c.g,c.b)));
}
void main(){
 vec3 q=hot(vec2(-1.,-1.))+hot(vec2(1.,1.))+hot(vec2(1.,-1.))+hot(vec2(-1.,1.));
 gl_FragColor=vec4(q*.25,1.);
}`
// Five bilinear reads implement a nine-tap Gaussian along each axis.
Effect.ShadersStore['lioraBlurFragmentShader'] =
  start +
  `
void main(){
 vec3 c=texture2D(textureSampler,vUV).rgb*.227027;
 c+=(texture2D(textureSampler,vUV+1.384615*pixel).rgb
    +texture2D(textureSampler,vUV-1.384615*pixel).rgb)*.316216;
 c+=(texture2D(textureSampler,vUV+3.230769*pixel).rgb
    +texture2D(textureSampler,vUV-3.230769*pixel).rgb)*.070270;
 gl_FragColor=vec4(c,1.);
}`

Effect.ShadersStore['lioraLensFragmentShader'] =
  start +
  `
uniform vec4 optics;
#ifdef BLOOM
uniform sampler2D street;
#define ORIGINAL street
#else
#define ORIGINAL textureSampler
#endif
` +
  rearGlass +
  `
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00583))));}
float bead(float a){return a<.69?a:0.;}
vec3 onGlass(vec4 src){
 // Only the glass writes a sub-unit alpha in the cabin. The blade and
 // interior trim are fully opaque. Derive the normal from water thickness.
 vec2 dx=vec2(pixel.x,0.);
 vec2 dy=vec2(0.,pixel.y);
 vec2 n=vec2(bead(texture2D(ORIGINAL,vUV+dx).a)-bead(texture2D(ORIGINAL,vUV-dx).a),
             bead(texture2D(ORIGINAL,vUV+dy).a)-bead(texture2D(ORIGINAL,vUV-dy).a));
 vec2 st=clamp(vUV+n*vec2(pixel.x/pixel.y,1.)*.034,.001,.999);
 vec3 lens=texture2D(ORIGINAL,st).rgb;
 float k=smoothstep(.002,.17,src.a);
 float fleck=smoothstep(.14,.42,dot(n,vec2(.48,.876)));
 return mix(src.rgb,lens*vec3(.82,.91,.96)+vec3(.23,.37,.5)*fleck,k*.88);
}
vec3 compress(vec3 c){
 // A smooth shoulder above middle grey leaves the night blacks intact.
 vec3 top=max(c-.59,0.);
 return min(c,vec3(.59))+top/(1.+top*2.36);
}
void main(){
 vec4 src=texture2D(ORIGINAL,vUV);
 vec3 c=max(src.rgb,vec3(0.));
 if(optics.w>.5&&src.a<.69&&src.a>.001)c=onGlass(src);
 #ifdef BLOOM
 vec3 halo=texture2D(textureSampler,vUV).rgb;
 c=sqrt(max(vec3(0.),c*c+halo*optics.x));
 #endif
 vec2 p=vUV-.5;
 float edge=dot(p,p);
 c=compress(c*optics.y*(1.125-.73*edge));
 c.r+=optics.z*edge*.76;
 if(rearRatio>.1)c=rearGlass(vUV,c);
 c+=.0038*(grain(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(c,1.);
}`

export class Lens {
  private passes: PostProcess[] = []
  private grade = -1
  private gain = 1
  private halo = 0
  private impact = 0
  private rearRatio = 0
  private glass = false
  private supported?: number[]
  hdr = false
  constructor(
    private engine: Engine,
    private camera: FreeCamera,
    private rear: RenderTargetTexture,
  ) {}
  private sampleScene() {
    const first = this.passes[0]
    // Only the first pass holds geometry. Use the exact pair of formats
    // supported by this WebGL context and leave all smaller passes single-sampled.
    if (!first || !this.hdr || this.engine.webGLVersion < 2) return
    if (!this.supported) {
      const gl = this.engine.getRenderingCanvas()?.getContext('webgl2')
      if (!gl || gl.isContextLost()) return
      const counts = (fmt: number): number[] =>
        Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES) ?? [])
      const depth = counts(gl.DEPTH_COMPONENT24)
      const max = this.engine.getCaps().maxMSAASamples
      this.supported = counts(gl.RGBA16F).filter((n) => n <= max && depth.includes(n))
    }
    const pixels = this.engine.getRenderWidth(true) * this.engine.getRenderHeight(true)
    const samples = sceneSamples(this.grade, pixels, this.supported)
    if (first.samples !== samples) first.samples = samples
  }
  configure(grade: number) {
    if (grade === this.grade) return this.sampleScene()
    this.dispose()
    this.grade = grade
    this.hdr = hdrAvailable(grade, this.engine.getCaps())
    const type = this.hdr ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE
    const pass = (
      name: string,
      shader: string,
      ratio: number,
      params: string[],
      samplers: string[] = [],
      defines: string | null = null,
    ) => {
      const p = new PostProcess(
        name,
        shader,
        params,
        samplers,
        ratio,
        null,
        Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
        this.engine,
        false,
        defines,
        type,
      )
      this.camera.attachPostProcess(p, this.passes.length)
      this.passes.push(p)
      return p
    }
    // Babylon names the INPUT texture after each pass. Keep the full-size
    // first input alive while the next three passes work at quarter size.
    const bloom = grade > 0
    const ratio = 0.25
    if (bloom) {
      const city = pass('Scene', 'lioraExtract', 1, ['pixel'])
      city.onApply = (e) => e.setFloat2('pixel', 1 / city.width, 1 / city.height)
      const h = pass('Halo X', 'lioraBlur', ratio, ['pixel'])
      const v = pass('Halo Y', 'lioraBlur', ratio, ['pixel'])
      h.onApply = (e) => e.setFloat2('pixel', 1.18 / h.width, 0)
      v.onApply = (e) => e.setFloat2('pixel', 0, 0.95 / v.height)
    }
    const lens = pass(
      'Lens',
      'lioraLens',
      bloom ? ratio : 1,
      ['optics', 'pixel', 'rearRatio'],
      bloom ? ['street', 'backView'] : ['backView'],
      bloom ? '#define BLOOM' : null,
    )
    const first = this.passes[0]
    lens.onApply = (e) => {
      if (bloom) e.setTextureFromPostProcess('street', first)
      e.setFloat2('pixel', 1 / first.width, 1 / first.height)
      e.setFloat4('optics', this.halo, this.gain, this.impact, +this.glass)
      e.setFloat('rearRatio', this.rearRatio)
      if (this.rearRatio) e.setTexture('backView', this.rear)
    }
    const aa = new FxaaPostProcess('AA', 1, null, Constants.TEXTURE_BILINEAR_SAMPLINGMODE, this.engine)
    this.camera.attachPostProcess(aa, this.passes.length)
    this.passes.push(aa)
    this.sampleScene()
  }
  update(dt: number, garage: boolean, tunnel: number, impact: number, rearRatio: number, glass: boolean) {
    this.gain += ((garage ? 1.04 : 1.04 + 0.11 * tunnel) - this.gain) * (1 - Math.exp(-dt * 2.3))
    this.halo = (garage ? 0.059 : 0.105) * (this.hdr ? 1 : 1.25)
    this.impact = impact
    this.rearRatio = rearRatio
    this.glass = glass
  }
  dispose() {
    for (const p of this.passes) p.dispose(this.camera)
    this.passes = []
    this.grade = -1
  }
}
