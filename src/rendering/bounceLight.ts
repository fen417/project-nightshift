import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import { roofLeft, roofBottom, lightSpan } from '../../shared/shelter'

// Three terrain-relative slices. The second column holds the first angular
// moment (including its length), so two opposing walls give diffuse fill.
export const bounceLighting = `
#ifdef DISTRICT_FIELD
uniform sampler2D districtAtlas;
uniform float districtReady;
vec4 districtTap(vec2 uv,float bin){
 vec2 tile=vec2(mod(bin,6.),floor(mod(bin,24.)/6.));
 return fieldTap(districtAtlas,(uv+tile)/vec2(6.,4.));
}
vec3 districtReflection(vec3 point,vec3 ray,float rough){
 if(districtReady<.5 || ray.y<-.27)return vec3(0.);
 vec2 uv=(point.xz-vec2(${roofLeft}.,${roofBottom}.))/${lightSpan}.;
 if(any(lessThan(uv,vec2(.002))) || any(greaterThan(uv,vec2(.998))))return vec3(0.);
 float a=atan(ray.z,ray.x+.00001)*(24./6.2831853)+24.;
 float b=floor(a);
 vec4 tap=mix(districtTap(uv,b),districtTap(uv,b+1.),fract(a));
 float peak=max(.015,max(tap.r,max(tap.g,tap.b)));
 float elevation=tap.a/peak;
 float width=.024+.18*rough+.06*elevation;
 float delta=(ray.y-elevation)/width;
 float lobe=1./(1.+delta*delta);
 float core=1.-smoothstep(.24,1.18,abs(delta));
 return tap.rgb*tap.rgb*(.083+.92*lobe+.57*core)*smoothstep(-.27,.01,ray.y)/(1.+2.7*rough*rough);
}
#endif
#ifdef BOUNCE_FIELD
uniform sampler2D bounceAtlas;
uniform float bounceReady;
vec3 bounceIrradiance(vec3 p,vec3 normal){
 vec2 uv=(p.xz-vec2(${roofLeft}.,${roofBottom}.))/${lightSpan}.;
 if(bounceReady<=0. || any(lessThan(uv,vec2(.002))) || any(greaterThan(uv,vec2(.998))))return vec3(0.);
 vec2 st=uv*vec2(.5,1./3.);
 vec4 base=fieldTap(bounceAtlas,st);
 float h=p.y-(base.a*144.-16.);
 if(h>24. || h< -3.)return vec3(0.);
 const vec2 row=vec2(0.,1./3.),col=vec2(.5,0.);
 // Tarmac and the lower body usually need only the bottom probe pair.
 vec3 energy=base.rgb, moment=fieldTap(bounceAtlas,st+col).rgb;
 if(h>.8){
   vec3 middle=fieldTap(bounceAtlas,st+row).rgb;
   vec3 middleMoment=fieldTap(bounceAtlas,st+col+row).rgb;
   float f=smoothstep(.8,5.,h);
   energy=mix(energy,middle,f);
   moment=mix(moment,middleMoment,f);
   if(h>5.){
     f=smoothstep(5.,12.,h);
     energy=mix(middle,fieldTap(bounceAtlas,st+2.*row).rgb,f);
     moment=mix(middleMoment,fieldTap(bounceAtlas,st+col+2.*row).rgb,f);
   }
 }
 moment=moment*2.-1.;
 float weight=max(.12,.52+.48*dot(normal,moment));
 return energy*energy*(2.15*bounceReady*weight*smoothstep(-3.,-.3,h)*(1.-smoothstep(12.,24.,h)));
}
#endif
`

type Field = {file:string; width:number; height:number; sampler:string; ready:string; define:string}
export const bounceField: Field = {file:'bounce.nsg',width:1024,height:1536,sampler:'bounceAtlas',ready:'bounceReady',define:'BOUNCE_FIELD'}
export const reflectionField: Field = {file:'reflect.nsg',width:1536,height:1024,sampler:'districtAtlas',ready:'districtReady',define:'DISTRICT_FIELD'}

export class StreetField {
  private materials = new Set<ShaderMaterial>()
  private request?: AbortController
  private field?: RawTexture
  private enabled = false
  constructor(private scene: Scene, private fallback: BaseTexture, private spec: Field, ...world: ShaderMaterial[]) {
    for (const m of world) this.register(m)
    scene.onDisposeObservable.addOnce(() => this.request?.abort())
  }
  register(m: ShaderMaterial) {
    this.materials.add(m)
    m.onDisposeObservable.addOnce(() => this.materials.delete(m))
    if (this.enabled) this.bind(m)
  }
  private bind(m: ShaderMaterial) {
    m.setDefine(this.spec.define,this.enabled).setFloat(this.spec.ready, Number(!!this.field))
    if (this.enabled) m.setTexture(this.spec.sampler,this.field ?? this.fallback)
    else m.removeTexture(this.spec.sampler)
  }
  configure(active: boolean) {
    const version = document.querySelector('meta[name="application-version"]')?.getAttribute('content')
    const url = import.meta.env.PROD && version ? 'surfaces/' + encodeURIComponent(version) + '/' + this.spec.file : ''
    const enable = active && !!url && typeof DecompressionStream !== 'undefined'
    if (this.enabled === enable) return
    this.enabled = enable
    this.request?.abort()
    const old = this.field
    this.field = undefined
    for (const m of this.materials) this.bind(m)
    old?.dispose()
    if (enable) void this.load(url, this.request = new AbortController())
  }
  private async load(url: string, request: AbortController) {
    try {
      const res = await fetch(new URL(url,document.baseURI),{signal:request.signal,mode:'same-origin',redirect:'error'})
      if (!res.ok || !res.body) return
      const buffer = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      if (request.signal.aborted || this.scene.isDisposed || buffer.byteLength !== this.spec.width*this.spec.height*4) return
      const t = RawTexture.CreateRGBATexture(new Uint8Array(buffer),this.spec.width,this.spec.height,this.scene,false,false,
        Constants.TEXTURE_BILINEAR_SAMPLINGMODE)
      t.name = this.spec.file
      t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
      t.gammaSpace = false
      t.anisotropicFilteringLevel = 1
      if (!t.isReady()) { t.dispose(); return }
      this.field = t
      for (const m of this.materials) m.setTexture(this.spec.sampler,t).setFloat(this.spec.ready,1)
    } catch {
      // Optional lighting must never prevent loading an event or switching profiles.
    }
  }
}
