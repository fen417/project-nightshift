import { Effect } from '@babylonjs/core/Materials/effect'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Engine } from '@babylonjs/core/Engines/engine'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { RenderTargetWrapper } from '@babylonjs/core/Engines/renderTargetWrapper'
import type { PostProcess } from '@babylonjs/core/PostProcesses/postProcess'
import { velocityShader, type FrameMotion } from './frameMotion'

// Store linear eye depth beside the resolved colour. History belongs to the
// display grid, not the jittered source grid. Reject uncovered surfaces before
// the neighbourhood clamp to keep silhouettes and moving lamps clean.
Effect.ShadersStore.lioraHistoryFragmentShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler,sceneDepth,history;
uniform vec4 opticsZ;
uniform vec2 pixel;
uniform float weight,rearRatio;
${velocityShader}
vec3 yc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),(c.r-c.b)*.5,c.g*.5-(c.r+c.b)*.25);}
vec3 rgb(vec3 a){return vec3(a.x+a.y-a.z,a.x+a.z,a.x-a.y-a.z);}
void main(){
 vec2 uv=vUV+jitter;
 vec3 cur=texture2D(textureSampler,uv).rgb;
 float raw=texture2D(sceneDepth,uv).r;
 float z=opticsZ.x*opticsZ.y/max(.00001,opticsZ.y-raw*(opticsZ.y-opticsZ.x));
 gl_FragColor=vec4(cur,z);
 if(z<.42)return;
 if(rearRatio>.1){
   vec2 mirror=abs((vUV-vec2(.737,.794))*vec2(8.66,8.66/rearRatio));
   if(mirror.x<1.14&&mirror.y<.43){
     // The rear-view overlay is already drawn in display space.
     gl_FragColor.rgb=texture2D(textureSampler,vUV).rgb;
     return;
   }
 }
 // Spatial fallback at uncovered pixels and at rest. Filter across the
 // smaller luminance gradient, never a horizontal smear across thin text.
 vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
 vec3 c=yc(cur);
 vec3 a=yc(texture2D(textureSampler,uv-x).rgb), b=yc(texture2D(textureSampler,uv+x).rgb);
 vec3 d=yc(texture2D(textureSampler,uv-y).rgb), f=yc(texture2D(textureSampler,uv+y).rgb);
 vec3 lo=min(c,min(min(a,b),min(d,f))),hi=max(c,max(max(a,b),max(d,f)));
 float contrast=hi.x-lo.x;
 vec3 pair=abs(a.x-b.x)<abs(d.x-f.x)?(a+b)*.5:(d+f)*.5;
 float edge=smoothstep(.038,.21,contrast);
 c=mix(c,pair,.24*edge);
 cur=max(vec3(0.),rgb(c));
 gl_FragColor.rgb=cur;
 if(weight<=0.)return;
 vec4 h=historyPosition(vec3((vUV*2.-1.)/opticsZ.zw,1.)*z);
 if(h.w<=0.)return;
 vec2 past=h.xy/h.w*.5+.5;
 if(any(greaterThan(abs(past-.5),.5-pixel)))return;
 vec4 old=texture2D(history,past);
 float depthError=abs(old.a-h.w)/max(1.,h.w);
 if(depthError>.095)return;
 vec3 mid=(hi+lo)*.5, radius=(hi-lo)*.5+vec3(.009,.004,.004);
 vec3 delta=yc(old.rgb)-mid;
 vec3 unit=abs(delta/radius);
 vec3 clipped=mid+delta/max(1.,max(unit.x,max(unit.y,unit.z)));
 float motion=length((vUV-past)/pixel);
 float reactive=smoothstep(.055,.30,abs(yc(old.rgb).x-c.x)-.26*contrast);
 float trust=weight*(1.-smoothstep(.012,.095,depthError))*(1.-.68*reactive);
 trust*=mix(1.,.59,smoothstep(.8,19.,motion));
 gl_FragColor=vec4(max(vec3(0.),mix(cur,rgb(clipped),trust)),z);
}`

// This pass presents the history target, keeping sharpening out of feedback.
Effect.ShadersStore.lioraPresentFragmentShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 stepUV;
uniform float sharp;
void main(){
 vec3 c=texture2D(textureSampler,vUV).rgb;
 vec2 x=vec2(stepUV.x,0.),y=vec2(0.,stepUV.y);
 vec3 mean=.25*(texture2D(textureSampler,vUV+x).rgb+texture2D(textureSampler,vUV-x).rgb+
                texture2D(textureSampler,vUV+y).rgb+texture2D(textureSampler,vUV-y).rgb);
 gl_FragColor=vec4(c+clamp((c-mean)*sharp,vec3(-.022),vec3(.022)),1.);
}`

// Centred 8-sample Halton sequence (bases 2 and 3).
const pattern = [
  0.0546875,
  -1 / 6,
  -0.1953125,
  1 / 6,
  0.3046875,
  -7 / 18,
  -0.3203125,
  -1 / 18,
  0.1796875,
  5 / 18,
  -0.0703125,
  -5 / 18,
  0.4296875,
  1 / 18,
  -0.3828125,
  7 / 18,
] // zero mean
export class TemporalResolve {
  private targets: RenderTargetWrapper[] = []
  private index = 0
  private phase = 0
  private ready = false
  private active = false
  private jittered = false
  private ox = 0
  private oy = 0
  private rear = 0
  constructor(
    private engine: Engine,
    private camera: FreeCamera,
    private motion: FrameMotion,
    private scene: PostProcess,
    private resolve: PostProcess,
    private present: PostProcess,
    private scale: number,
  ) {
    resolve.onApply = (e) => {
      const near = camera.minZ,
        far = camera.maxZ,
        p = camera.getProjectionMatrix().m
      const depth = scene.inputTexture?.depthStencilTexture
      const history = this.targets[1 - this.index]?.texture
      if (depth) e._bindTexture('sceneDepth', depth)
      else e.setTextureFromPostProcess('sceneDepth', scene)
      if (history) e._bindTexture('history', history)
      else e.setTextureFromPostProcess('history', resolve)
      motion.bind(e)
      e.setFloat4('opticsZ', near, far, p[0], p[5])
      e.setFloat2('pixel', 1 / resolve.width, 1 / resolve.height)
      e.setFloat('rearRatio', this.rear)
      e.setFloat('weight', this.ready && this.active && motion.valid && depth && history?.isReady ? 0.86 : 0)
    }
    present.onApply = (e) => {
      e.setFloat2('stepUV', 1 / present.width, 1 / present.height)
      e.setFloat('sharp', this.active ? (scale < 1 ? 0.34 : 0.17) : 0)
    }
    resolve.onAfterRenderObservable.add(() => {
      this.ready = this.active && !!scene.inputTexture?.depthStencilTexture
      this.index = 1 - this.index
    })
  }
  begin(enabled: boolean, rearRatio: number) {
    const width = this.engine.getRenderWidth(true),
      height = this.engine.getRenderHeight(true)
    if (this.targets[0]?.width !== width || this.targets[0].height !== height) {
      this.dispose()
      for (let i = 0; i < 2; i++)
        this.targets.push(
          this.engine.createRenderTargetTexture(
            { width, height },
            {
              generateMipMaps: false,
              generateDepthBuffer: false,
              generateStencilBuffer: false,
              samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
              type: Constants.TEXTURETYPE_HALF_FLOAT,
              label: 'Street history ' + i,
            },
          ),
        )
    }
    this.present.inputTexture = this.targets[this.index]
    this.active =
      enabled &&
      this.resolve.isReady() &&
      this.present.isReady() &&
      !!this.scene.inputTexture?.depthStencilTexture
    this.rear = rearRatio
    if (!this.active || !this.motion.valid) this.reset()
    if (!this.active) return
    const i = 2 * (this.phase++ % 8)
    const proj = this.camera.getProjectionMatrix()
    this.ox = proj.m[8]
    this.oy = proj.m[9]
    // Full jitter at crawl speed makes high-contrast depth boundaries
    // toggle between surfaces. Let actual camera travel supply samples
    // there. Fade the jitter in smoothly once the car picks up speed.
    const t = Math.max(0, Math.min(1, (this.motion.travel - 0.05) / 0.54))
    const amplitude = t * t * (3 - 2 * t) * (this.scale < 1 ? 0.78 : 0.58)
    if (!amplitude) return
    this.motion.jx = (amplitude * pattern[i]) / Math.max(1, Math.floor(width * this.scale))
    this.motion.jy = (amplitude * pattern[i + 1]) / Math.max(1, Math.floor(height * this.scale))
    proj.setRowFromFloats(
      2,
      this.ox + 2 * this.motion.jx,
      this.oy + 2 * this.motion.jy,
      proj.m[10],
      proj.m[11],
    )
    this.camera.freezeProjectionMatrix(proj)
    this.jittered = true
  }
  end() {
    if (!this.jittered) return
    const proj = this.camera.getProjectionMatrix()
    proj.setRowFromFloats(2, this.ox, this.oy, proj.m[10], proj.m[11])
    this.camera.unfreezeProjectionMatrix()
    this.jittered = false
  }
  reset() {
    this.ready = false
    this.phase = 0
  }
  dispose() {
    this.end()
    this.reset()
    this.present.restoreDefaultInputTexture()
    for (const t of this.targets) t.dispose()
    this.targets.length = 0
    this.index = 0
  }
}
