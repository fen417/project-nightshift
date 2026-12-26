import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import { roofLeft, roofBottom, roofSize } from '../../shared/shelter'

// Three terrain-relative slices. The second column holds the first angular
// moment (including its length), so two opposing walls give diffuse fill.
export const bounceLighting = `
#ifdef BOUNCE_FIELD
uniform sampler2D bounceAtlas;
uniform float bounceReady;
vec3 bounceIrradiance(vec3 p,vec3 normal){
 vec2 uv=(p.xz-vec2(${roofLeft}.,${roofBottom}.))/${roofSize}.;
 if(bounceReady<=0. || any(lessThan(uv,vec2(.002))) || any(greaterThan(uv,vec2(.998))))return vec3(0.);
 vec2 st=uv*vec2(.5,1./3.);
 vec4 base=texture2D(bounceAtlas,st);
 float h=p.y-(base.a*144.-16.);
 if(h>24. || h< -3.)return vec3(0.);
 const vec2 row=vec2(0.,1./3.),col=vec2(.5,0.);
 // Tarmac and the lower body usually need only the bottom probe pair.
 vec3 energy=base.rgb, moment=texture2D(bounceAtlas,st+col).rgb;
 if(h>.8){
   vec3 middle=texture2D(bounceAtlas,st+row).rgb;
   vec3 middleMoment=texture2D(bounceAtlas,st+col+row).rgb;
   float f=smoothstep(.8,5.,h);
   energy=mix(energy,middle,f);
   moment=mix(moment,middleMoment,f);
   if(h>5.){
     f=smoothstep(5.,12.,h);
     energy=mix(middle,texture2D(bounceAtlas,st+2.*row).rgb,f);
     moment=mix(middleMoment,texture2D(bounceAtlas,st+col+2.*row).rgb,f);
   }
 }
 moment=moment*2.-1.;
 float weight=max(.12,.52+.48*dot(normal,moment));
 return energy*energy*(2.15*bounceReady*weight*smoothstep(-3.,-.3,h)*(1.-smoothstep(12.,24.,h)));
}
#endif
`

export class BounceLight {
  private materials = new Set<ShaderMaterial>()
  private request?: AbortController
  private field?: RawTexture
  private enabled = false
  constructor(private scene: Scene, private fallback: BaseTexture, ...world: ShaderMaterial[]) {
    for (const m of world) this.register(m)
    scene.onDisposeObservable.addOnce(() => this.request?.abort())
  }
  register(m: ShaderMaterial) {
    this.materials.add(m)
    m.onDisposeObservable.addOnce(() => this.materials.delete(m))
    if (this.enabled) this.bind(m)
  }
  private bind(m: ShaderMaterial) {
    m.setDefine('BOUNCE_FIELD',this.enabled).setFloat('bounceReady', Number(!!this.field))
    if (this.enabled) m.setTexture('bounceAtlas',this.field ?? this.fallback)
    else m.removeTexture('bounceAtlas')
  }
  configure(active: boolean) {
    const version = document.querySelector('meta[name="application-version"]')?.getAttribute('content')
    const url = import.meta.env.PROD && version ? 'surfaces/' + encodeURIComponent(version) + '/bounce.nsg' : ''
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
      if (request.signal.aborted || this.scene.isDisposed || buffer.byteLength !== 1024*1536*4) return
      const t = RawTexture.CreateRGBATexture(new Uint8Array(buffer),1024,1536,this.scene,false,false,
        Constants.TEXTURE_BILINEAR_SAMPLINGMODE)
      t.name = 'Liora · directional bounce'
      t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
      t.gammaSpace = false
      if (!t.isReady()) { t.dispose(); return }
      this.field = t
      for (const m of this.materials) m.setTexture('bounceAtlas',t).setFloat('bounceReady',1)
    } catch {
      // Optional lighting must never prevent loading an event or switching profiles.
    }
  }
}
