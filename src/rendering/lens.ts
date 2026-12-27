import type { PhotoCamera } from './photoCamera'
import type { CarView } from './car'
import { FrameMotion, motionUniforms, velocityShader } from './frameMotion'
import { TemporalResolve } from './temporal'
import { Effect } from '@babylonjs/core/Materials/effect'
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess'
import { FxaaPostProcess } from '@babylonjs/core/PostProcesses/fxaaPostProcess'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Engine } from '@babylonjs/core/Engines/engine'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'
import { rearGlass } from './rearView'
import { effectiveGraphics } from '../graphicsProfile'
import { settings } from '../settings'
import { filmShader, stockTexture } from './filmStock'
import { volumeShader } from './volumeLight'
import type { StreetLights } from './streetLights'
import { screenSurface } from './screenSurface'
import { hdrAvailable } from './renderBudget'
import { bloomRatio, requestedSceneSamples } from './lensBudget'
import { damping, nightFilm, shutterValid, streetExposure } from './cinematic'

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
uniform float streetHalo;
vec3 hot(vec2 d){
 vec3 c=clamp(texture2D(textureSampler,vUV+d*pixel).rgb,0.,4.);
 float peak=max(c.r,max(c.g,c.b));
 // Shoulder the halo towards the lamp itself; pavement and shop fronts
 // should not glow as broad sheets just because their midtones are visible.
 float share=mix(smoothstep(.38,.92,peak),smoothstep(.49,1.03,peak),streetHalo);
 #ifdef NIGHTSHIFT_HIGH
 if(streetHalo>.5){
   // Neutral display whites and diffusely lit sidewalk tiles should not
   // make a ghost image. Lamp cores, signs and wet speculars still do.
   share=smoothstep(.77,1.48,peak);
 }
 #elif defined(NIGHTSHIFT_REMASTER)
 // Medium's existing SDR target clips at white; isolate hot practicals
 // before the established blur without requiring an HDR render target.
 if(streetHalo>.5)share=smoothstep(.64,.97,peak);
 #endif
 vec3 energy=c*c;
 float mean=dot(energy,vec3(.2126,.7152,.0722));
 return mix(energy,vec3(mean),streetHalo*.07*smoothstep(.9,2.,peak))*share;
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
uniform vec2 nightOptics; // colour grade and normalized shutter travel
uniform vec2 filmAir; // outdoor film enabled, local warmth
#ifdef STREET_DEPTH
${velocityShader}
uniform float shutterTime;
#endif
#ifdef BLOOM
uniform sampler2D street;
#define ORIGINAL street
#else
#define ORIGINAL textureSampler
#endif
` +
  rearGlass +
  screenSurface +
  filmShader +
  volumeShader +
  nightFilm +
  `
#ifdef PHOTO
uniform vec4 corrections,stock,focus;
#ifndef STREET_DEPTH
uniform sampler2D sceneDepth;
#endif
// Reconstruct eye-space distances from the exact opaque pass. A tap on
// the sharp foreground must not bleed into the circle of a distant lamp.
float depthAt(vec2 uv) {
  float d=texture2D(sceneDepth,uv).r;
  return focus.x*focus.y/max(.0001,focus.y-d*(focus.y-focus.x));
}
vec3 defocus(vec3 center){
  float depth=depthAt(vUV);
  float coc=clamp((depth-focus.z)/max(.01,depth),-1.,1.);
  float radius=max(0.,abs(coc)-.106)*focus.w;
  if(radius<.38)return center;
  vec3 sum=center*center;
  float mass=1.;
  vec2 dir=vec2(0.,1.);
  mat2 golden=mat2(-.737369,.675490,-.675490,-.737369);
  for(int i=0;i<28;i++){
    dir=golden*dir;
    vec2 uv=clamp(vUV+pixel*dir*radius*sqrt((float(i)+.5)/28.),.0002,.9998);
    float z=depthAt(uv);
    float k=mix(1.,smoothstep(min(depth,focus.z)*.81,min(depth,focus.z),z),step(0.,coc));
    k*=.19+.81*smoothstep(0.,.18,abs(z-focus.z)/max(.1,z));
    vec3 tap=clamp(texture2D(ORIGINAL,uv).rgb,0.,3.);
    sum+=tap*tap*k;
    mass+=k;
  }
  return sqrt(sum/mass);
}
vec3 develop(vec3 c, float edge){
  float luma=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(luma),c,corrections.z);
  c*=vec3(1.+.33*corrections.w,1.+.054*corrections.w,1.-.39*corrections.w);
  c=(c-.24)*corrections.y+.24;
  c=mix(c,c*.67+vec3(.29,.245,.241),stock.x);
  return max(c,vec3(0.))*exp2(corrections.x)*(1.09-stock.y*edge*1.86);
}
#endif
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
 float peak=max(.0001,max(c.r,max(c.g,c.b)));
 float high=max(0.,peak-.61);
 float mapped=min(peak,.61)+high/(1.+2.56*high);
 vec3 individual=max(c-.61,0.);
 // Retain neon hue as a channel approaches the shoulder; white bulbs
 // and neutral interior trim remain neutral.
 return mix(min(c,vec3(.61))+individual/(1.+2.56*individual),c*(mapped/peak),.68);
}
void main(){
 vec4 src=texture2D(ORIGINAL,vUV);
 vec3 c=max(src.rgb,vec3(0.));
 #ifdef STREET_DEPTH
 float currentDepth;
 c=streetDepthEffects(src,currentDepth);
 #endif
 #ifndef PHOTO
 // Expose only the periphery. The vehicle occupies the optical centre
 // even during a drift; cockpit, rear-view, replay and photo bypass this.
 if(nightOptics.y>.002){
   vec2 radial=vUV-vec2(.5,.53);
   float side=smoothstep(.24,.43,abs(radial.x));
   float upper=smoothstep(.27,.48,radial.y);
   float edge=max(side,upper*.55)*smoothstep(.23,.61,length(radial*vec2(1.05,.93)));
   float shutter=edge*nightOptics.y;
   if(shutter>.008){
     // A resolution-independent radius gives the same shutter angle on native and scaled displays.
     vec2 reach=radial*min(25.*pixel.y,.024)*shutter;
     #ifdef STREET_DEPTH
     float depth=0.;
     bool aligned=false;
     if(shutterTime>0. && streetDepth.z>.5){
       depth=currentDepth;
       vec4 prior=historyPosition(streetPoint(vUV,depth));
       if(prior.w>.1){
         vec2 motion=(vUV-jitter-(prior.xy/prior.w*.5+.5))/pixel;
         motion*=shutterTime;
         float maxTravel=min(24.,.022/pixel.y);
         reach=pixel*motion*min(1.,maxTravel/max(.01,length(motion)))*shutter*smoothstep(8.,15.,depth);
         aligned=true;
       }
     }
     #endif
     #ifdef NIGHTSHIFT_HIGH
     #ifdef STREET_DEPTH
     if(aligned){
       // Integrate symmetrically around the exposure centre. Reject taps
       // across depth breaks instead of dragging a wall across the car.
       vec3 sum=vec3(0.);float mass=0.;
       for(int j=-2;j<=2;j++){
         if(j==0)continue;
         vec2 st=clamp(vUV+reach*(float(j)*.25),pixel,1.-pixel);
         float w=(abs(j)==1?.26:.14)*(1.-smoothstep(.08,.30,abs(streetZ(st)-depth)/max(depth,2.)));
         sum+=texture2D(ORIGINAL,st).rgb*w;
         mass+=w;
       }
       c=max(vec3(0.),c+sum-src.rgb*mass);
     }else
     #endif
     #endif
     {
     // The shutter is one-sided in time, anchored at the current image.
     vec2 uvA=clamp(vUV-reach*.39,pixel,1.-pixel);
     vec2 uvB=clamp(vUV-reach*.92,pixel,1.-pixel);
     vec3 a=texture2D(ORIGINAL,uvA).rgb;
     vec3 b=texture2D(ORIGINAL,uvB).rgb;
     float wa=.29, wb=.18;
     #ifdef STREET_DEPTH
     // Reject taps that cross the silhouette of a near obstruction.
     if(aligned){
       wa*=1.-smoothstep(.18,.42,abs(streetZ(uvA)-depth)/max(4.,depth));
       wb*=1.-smoothstep(.18,.42,abs(streetZ(uvB)-depth)/max(4.,depth));
     }
     #endif
     c=max(vec3(0.),c+wa*(a-src.rgb)+wb*(b-src.rgb));
     }
   }
 }
 #endif
 if(optics.w>.5&&src.a<.69&&src.a>.001)c=onGlass(src);
 #ifdef PHOTO
 if(focus.w>.0)c=defocus(c);
 #endif
 #ifdef BLOOM
 vec3 halo=texture2D(textureSampler,vUV).rgb;
 #if defined(NIGHTSHIFT_REMASTER) && !defined(PHOTO)
 if(atmosphere.w>.5 && filmAir.x>.5){
    halo=lensGlare(halo,vUV,pixel);
    #ifdef NIGHTSHIFT_HIGH
    if(rainLens.y>.12)c=wetOptics(c,halo,vUV,pixel);
    #endif
 }
 #endif
 c=sqrt(max(vec3(0.),c*c+halo*optics.x));
 #endif
 #ifdef STREET_VOLUME
 vec3 scatter=volumeRadiance(currentDepth);
 c=sqrt(c*c+scatter*scatter+scatter*c*.69);
 #endif
 vec2 p=vUV-.5;
 float edge=dot(p,p);
 #ifdef PHOTO
 c=compress(develop(c,edge)*optics.y);
 #else
 if(nightOptics.x>.5 && filmAir.x>.5){
   #ifdef NIGHTSHIFT_REMASTER
   c=nightPrint(c,optics.y,edge,filmAir.y);
   #else
   c=streetFilm(c,filmAir.y,edge,optics.y);
   #endif
 }else{
 if(nightOptics.x>.5){
   // A restrained split tone in display space. Near-black stays neutral, warm bulbs
   // and saturated signals retain hue; don't recolour the UI or the photo developer.
   float l=dot(c,vec3(.2126,.7152,.0722));
   float lo=smoothstep(.018,.12,l)*(1.-smoothstep(.15,.44,l));
   float hi=smoothstep(.29,.81,l);
   float neutral=1.-smoothstep(.06,.45,max(c.r,max(c.b,c.g))-min(c.r,min(c.b,c.g)));
   c=max(vec3(0.),c+neutral*(vec3(-.004,.001,.009)*lo+vec3(.011,.003,-.006)*hi));
 }
 c=compress(c*optics.y*(1.125-.73*edge));
 }
 #endif
 c.r+=optics.z*edge*.76;
 if(rearRatio>.1)c=rearGlass(vUV,c);
 c+=.0038*(grain(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(c,1.);
}`

export class Lens {
  private passes: PostProcess[] = []
  private grade = -1
  private photo?: PhotoCamera
  get ready() {
    return this.passes.length > 0 && this.passes.every((p) => p.isReady())
  }
  private film = true
  private stock = 0
  private lut?: ReturnType<typeof stockTexture>
  private glare = false
  private volumes = false
  private lights = new Float32Array(10*12)
  private fog = 0
  private rain = 0
  private tunnel = 0
  private lensWet = 0
  private clock = 0
  private shutter = 0
  private frameSeconds = 0
  private motion = new FrameMotion()
  private history?: TemporalResolve
  private temporal = 0
  get temporalMode() { return this.temporal }
  private gain = 1
  private gainReady = false
  private warmth = 0
  private halo = 0
  private impact = 0
  private rearRatio = 0
  private glass = false
  private supported = new Map<number, number[]>()
  private msaa = 0
  private screenDepth = false
  private bloom = false
  private fxaa = true
  private contact = false
  private reflect = false
  private streetEnabled = false
  get depthVolumes() { return this.screenDepth && this.volumes }
  get streetEffects() {
    return { depthContact: this.screenDepth && this.contact, wetSSR: this.screenDepth && this.reflect }
  }
  hdr = false
  constructor(
    private engine: Engine,
    private camera: FreeCamera,
    private rear: RenderTargetTexture,
    private lamps: StreetLights,
  ) {}
  private sampleScene() {
    const first = this.passes[0]
    if (!first) return
    let samples = 1
    if (this.msaa > 0 && !this.photo && !this.screenDepth && this.engine.webGLVersion >= 2) {
      const gl = this.engine.getRenderingCanvas()?.getContext('webgl2')
      if (gl && !gl.isContextLost()) {
        const format = this.hdr ? gl.RGBA16F : gl.RGBA8
        let supported = this.supported.get(format)
        if (!supported) {
          const counts = (fmt: number): number[] =>
            Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES) ?? [])
          const depth = counts(gl.DEPTH_COMPONENT24)
          const max = this.engine.getCaps().maxMSAASamples
          supported = counts(format).filter((n) => n <= max && depth.includes(n))
          this.supported.set(format, supported)
        }
        const pixels = this.engine.getRenderWidth(true) * this.engine.getRenderHeight(true)
        samples = requestedSceneSamples(this.msaa, this.screenDepth, !!this.photo, pixels, supported)
      }
    }
    if (first.samples !== samples) first.samples = samples
  }
  /** Cheap opt-in diagnostic. Babylon names passes after their inputs: the
   * Lens's quarter-sized halo input is not its full-resolution execution size. */
  get passBudget() {
    return this.passes.map((p) => {
      const input = p.inputTexture
      const output = p._outputTexture
      return {
        name: p.name,
        input: input ? [input.width, input.height] : null,
        output: output ? [output.width, output.height] : [this.engine.getRenderWidth(true), this.engine.getRenderHeight(true)],
        samples: p.samples,
        autoClear: p.autoClear,
      }
    })
  }
  private skipCoveredClear(pass: PostProcess, previous: PostProcess) {
    // Every downstream shader covers the fullscreen viewport, writes all RGBA
    // channels and never discards. Keep the clear on an incomplete warmup,
    // camera viewport change or on an unavailable shader to avoid stale data.
    pass.onActivateObservable.add(() => {
      const { x, y, width, height } = this.camera.viewport
      pass.autoClear = !previous.isReady() || x !== 0 || y !== 0 || width !== 1 || height !== 1
    })
  }
  configure(grade: number, photo?: PhotoCamera, garage = false) {
    const g = effectiveGraphics(settings),
      contact = g.ao,
      volumes = g.lightHaze && g.base >= 2 && !garage && !photo,
      reflect = g.ssr,
      bloom = g.bloom || !!photo,
      caps = this.engine.getCaps(),
      pixels = this.engine.getRenderWidth(true) * this.engine.getRenderHeight(true),
      temporal = !garage && !photo && pixels <= 4200000 && this.engine.webGLVersion >= 2 &&
        caps.depthTextureExtension && caps.maxTexturesImageUnits >= 6 && hdrAvailable(2,caps)
        ? g.temporal : 0,
      fxaa = !temporal && g.fxaa
    const change = this.stock !== g.filmStock || this.film !== g.nightGrade || this.glare !== g.lensGlare
    this.film = g.nightGrade
    this.stock = g.filmStock
    this.glare = g.lensGlare
    if(change){
      this.lut?.dispose()
      this.lut = undefined
      this.cut()
    }
    this.msaa = g.msaa
    if (
      grade === this.grade &&
      this.photo === photo &&
      this.volumes === volumes &&
      this.contact === contact &&
      this.reflect === reflect &&
      this.bloom === bloom &&
      this.temporal === temporal && this.fxaa === fxaa
    )
      return this.sampleScene()
    this.bloom = bloom
    this.fxaa = fxaa
    this.contact = contact
    this.volumes = volumes
    this.reflect = reflect
    this.dispose()
    this.photo = photo
    this.grade = grade
    this.temporal = temporal
    const sceneScale = temporal === 2 ? .75 : 1
    this.hdr = hdrAvailable(contact || reflect || volumes || temporal ? Math.max(2, grade) : grade, this.engine.getCaps())
    // Use a sampleable single-sample main depth rather than an extra scene pass or
    // driver-dependent multisample depth resolve. Spatial AA remains the fallback.
    this.screenDepth =
      (contact || reflect || volumes || !!temporal) &&
      this.hdr &&
      this.engine.webGLVersion >= 2 &&
      caps.depthTextureExtension &&
      this.engine.getCaps().maxTexturesImageUnits >= 6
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
      const previous = this.passes.at(-1)
      if (previous) this.skipCoveredClear(p, previous)
      this.camera.attachPostProcess(p, this.passes.length)
      this.passes.push(p)
      return p
    }
    // Babylon names the INPUT texture after each pass. Keep the full-size
    // first input alive while the next three passes work at quarter size.
    // The player can select bloom independently of world detail.
    const ratio = bloomRatio * sceneScale
    const remasterDefines = (g.base >= 1 ? '#define NIGHTSHIFT_REMASTER\n' : '') +
      (g.base >= 2 ? '#define NIGHTSHIFT_HIGH\n' : '') + (g.base === 3 ? '#define NIGHTSHIFT_ULTRA\n' : '')
    if (bloom) {
      const city = pass('Scene', 'lioraExtract', sceneScale, ['pixel', 'streetHalo'], [], remasterDefines || null)
      city.onApply = (e) => {
        e.setFloat2('pixel', 1 / city.width, 1 / city.height)
        e.setFloat('streetHalo', Number(this.film && this.streetEnabled && !this.photo))
      }
      const h = pass('Halo X', 'lioraBlur', ratio, ['pixel'])
      const v = pass('Halo Y', 'lioraBlur', ratio, ['pixel'])
      h.onApply = (e) => e.setFloat2('pixel', (this.film && this.streetEnabled && !this.photo ? 1.30 : 1.18) / h.width, 0)
      v.onApply = (e) => e.setFloat2('pixel', 0, (this.film && this.streetEnabled && !this.photo ? 1.14 : .95) / v.height)
    }
    const lens = pass(
      'Lens',
      'lioraLens',
      bloom ? ratio : sceneScale,
      [
        'optics',
        'nightOptics',
        'filmAir',
        'rainLens', 'atmosphere', 'lightVolume', 'volumeCount', 'airDensity',
        'pixel',
        'rearRatio',
        ...(this.screenDepth
          ? ['streetProjection', 'streetDepth', 'groundUp', ...motionUniforms, 'shutterTime']
          : []),
        ...(photo ? ['corrections', 'stock', 'focus'] : []),
      ],
      [
        ...(bloom ? ['street', 'backView'] : ['backView']),
        ...(photo || this.screenDepth ? ['sceneDepth'] : []),
        ...(g.base>=1 && !photo ? ['gradeLUT'] : []),
      ],
      remasterDefines +
      (bloom ? '#define BLOOM\n' : '') +
        (this.screenDepth
          ? '#define STREET_DEPTH\n' +
            (grade === 3 ? '#define STREET_ULTRA\n' : '') +
            (volumes ? '#define STREET_VOLUME\n' : '') +
            (reflect ? '#define STREET_REFLECTION\n' : '') +
            (contact ? '#define STREET_OCCLUSION\n' : '') +
            (contact && grade >= 2 ? '#define STREET_GTAO\n' : '')
          : '') +
        (photo ? '#define PHOTO' : '') || null,
    )
    const first = this.passes[0]
    // TAA, the lens and photo focus read the same first-pass depth attachment.
    if ((photo || this.screenDepth) && this.engine.webGLVersion >= 2) {
      first.onSizeChangedObservable.add(() => {
        const target = first.inputTexture
        this.motion.reset()
        this.history?.reset()
        if (!target.depthStencilTexture)
          target.createDepthStencilTexture(0, false, false, 1, Constants.TEXTUREFORMAT_DEPTH24, 'Photo depth')
      })
    }
    lens.onApply = (e) => {
      if (bloom) e.setTextureFromPostProcess('street', first)
      e.setFloat2('pixel', 1 / first.width, 1 / first.height)
      if (this.screenDepth) {
        const depth = first.inputTexture?.depthStencilTexture
        if (depth) e._bindTexture('sceneDepth', depth)
        else e.setTextureFromPostProcess('sceneDepth', first)
        const proj = this.camera.getProjectionMatrix().m,
          view = this.camera.getViewMatrix().m
        e.setFloat4('streetProjection', proj[0], proj[5], proj[8], proj[9])
        e.setFloat4(
          'streetDepth',
          this.camera.minZ,
          this.camera.maxZ,
          Number(!!depth && this.streetEnabled),
          0,
        )
        e.setFloat3('groundUp', view[4], view[5], view[6])
        this.motion.bind(e)
        const exposure = this.motion.valid && depth && this.streetEnabled && !photo
          ? Math.min(1, .0115 / Math.max(.001, this.frameSeconds)) : 0
        e.setFloat('shutterTime', exposure)
      }
      if(g.base>=1 && !photo){
        if(this.film && this.streetEnabled){
          this.lut ??= stockTexture(this.camera.getScene(),this.stock)
          e.setTexture('gradeLUT',this.lut)
        } else e.setTextureFromPostProcess('gradeLUT',first)
        e.setFloat4('atmosphere',this.rain,this.fog,this.tunnel,+this.glare)
        e.setFloat2('rainLens',this.clock,this.lensWet)
      }
      if(volumes && this.screenDepth){
        const count=this.lamps.gatherVolumes(this.camera.position,this.camera.getViewMatrix().m,this.lights,this.grade===3?10:6)
        e.setFloatArray4('lightVolume',this.lights)
        e.setInt('volumeCount',count)
        e.setFloat2('airDensity',Math.min(1.2,this.rain*.69+this.fog*.94),this.tunnel)
      }
      e.setFloat2('nightOptics', Number(this.film), this.shutter)
      e.setFloat2('filmAir', Number(this.streetEnabled), this.warmth)
      const grade = photo?.grade
      e.setFloat4('optics', this.halo * (grade?.bloom ?? 1), this.gain, photo ? 0 : this.impact, +this.glass)
      if (photo && grade) {
        const depth = first.inputTexture.depthStencilTexture
        if (depth) e._bindTexture('sceneDepth', depth)
        else e.setTextureFromPostProcess('sceneDepth', first)
        e.setFloat4('corrections', grade.exposure, grade.contrast, grade.saturation, grade.warmth)
        e.setFloat4('stock', grade.fade, grade.vignette, 0, 0)
        e.setFloat4(
          'focus',
          this.camera.minZ,
          this.camera.maxZ,
          photo.focalPlane,
          depth ? photo.depth * first.height * 0.016 : 0,
        )
      }
      e.setFloat('rearRatio', this.rearRatio)
      // Even an inactive GLSL branch's sampler must not be left pointing
      // at the currently bound framebuffer (notably after bloom switches).
      if (this.rearRatio) e.setTexture('backView', this.rear)
      else e.setTextureFromPostProcess('backView', first)
    }
    if (temporal) {
      const resolve = pass('Temporal resolve','lioraHistory',sceneScale,
        ['opticsZ','pixel','weight','rearRatio',...motionUniforms],['sceneDepth','history'])
      const display = pass('Temporal present','lioraPresent',1,['stepUV','sharp'])
      this.history = new TemporalResolve(this.engine,this.camera,this.motion,first,resolve,display,sceneScale)
    } else if (fxaa) {
      const aa = new FxaaPostProcess('AA', 1, null, Constants.TEXTURE_BILINEAR_SAMPLINGMODE, this.engine)
      this.skipCoveredClear(aa, lens)
      this.camera.attachPostProcess(aa, this.passes.length)
      this.passes.push(aa)
    }
    this.sampleScene()
  }
  update(
    dt: number,
    garage: boolean,
    tunnel: number,
    impact: number,
    rearRatio: number,
    glass: boolean,
    shutter = 0,
    fog = 0,
    warmth = 0,
    rain = 0,
    exterior = false,
    time = 0,
  ) {
    this.clock=time
    if(!exterior || garage || this.photo)this.lensWet=0
    else this.lensWet+=(rain-this.lensWet)*damping(rain>this.lensWet?2.3:.52,dt)
    this.rain=rain
    this.fog=fog
    this.tunnel=tunnel
    this.shutter = shutterValid(dt) ? shutter : 0
    this.frameSeconds = dt
    this.streetEnabled = !garage
    this.warmth = warmth
    const film = !garage && this.film && !this.photo
    const goal = film ? streetExposure(tunnel, fog, warmth) : garage ? 1.04 : 1.04 + .11*tunnel
    if (!this.gainReady) this.gain = goal
    else this.gain += (goal-this.gain)*damping(goal>this.gain?1.6:2.8,dt)
    this.gainReady = true
    this.halo = film ? (this.hdr ? .116 : .143) : (garage ? .059 : .084) * (this.hdr ? 1 : 1.25)
    this.impact = impact
    this.rearRatio = rearRatio
    this.glass = glass
  }
  beginFrame(cars: readonly CarView[], cameraMode: number) {
    if (!this.screenDepth) return
    const enabled = this.streetEnabled && !this.photo && cameraMode >= 0 && shutterValid(this.frameSeconds)
    this.motion.jx = this.motion.jy = 0
    if (enabled && (this.history || this.shutter > .002)) this.motion.prepare(this.camera,cars,cameraMode)
    else this.motion.reset()
    this.history?.begin(enabled,this.rearRatio)
  }
  endFrame() { this.history?.end() }
  cut() {
    this.motion.reset()
    this.history?.reset()
    this.gainReady = false
  }
  dispose() {
    this.lut?.dispose()
    this.lut = undefined
    this.history?.dispose()
    this.history = undefined
    for (const p of this.passes) p.dispose(this.camera)
    this.passes = []
    this.cut()
    this.grade = -1
  }
}
