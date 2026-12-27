import { compressedStreet } from '../streetTextures'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'

const levels = [0, 1024, 2048, 4096] as const
const plates = [
  '',
  new URL('../../../assets/materials/architecture-medium.webp', import.meta.url).href,
  new URL('../../../assets/materials/architecture-high.webp', import.meta.url).href,
  new URL('../../../assets/materials/architecture-ultra.webp', import.meta.url).href,
]
const compressed = [
  '', '',
  new URL('../../../assets/materials/architecture-high.ktx2', import.meta.url).href,
  new URL('../../../assets/materials/architecture-ultra.ktx2', import.meta.url).href,
]
const rooms = new URL('../../../assets/materials/rooms-next.webp', import.meta.url).href
const smallRooms = new URL('../../../assets/materials/rooms-next-small.webp', import.meta.url).href

/** One multi-material atlas, one existing photographic room sampler.
 * Named tiers choose their actual texture resolution; Low never allocates or
 * fetches these images. On a tier switch keep the ready old atlas visible until
 * the replacement is resident, then dispose it. Never download all three. */
export class FacadeResources {
  private neutral?: RawTexture
  private scan?: Texture
  private pending?: Texture
  private rooms?: Texture
  private readyTier = 0
  private pendingTier = 0
  private requestedTier = 0
  private failed = new Set<number>()
  private skipCompression = false
  private roomsFailed = false

  private clear(material: ShaderMaterial) {
    material.setDefine('FACADE_CAPTURE', false).setDefine('FACADE_GRAD', false)
    material.removeTexture('facadeScan')
    material.removeTexture('facadeRooms')
    this.neutral?.dispose()
    this.neutral = undefined
    this.scan?.dispose()
    this.pending?.dispose()
    this.rooms?.dispose()
    this.scan = this.pending = this.rooms = undefined
    this.readyTier = this.pendingTier = this.requestedTier = 0
  }
  private commit(scene:Scene, material:ShaderMaterial){
    if(scene.isDisposed || !this.requestedTier || !this.rooms?.isReady())return
    if(this.pending && this.pendingTier===this.requestedTier && this.pending.isReady()){
      const old=this.scan
      this.scan=this.pending
      this.readyTier=this.pendingTier
      this.pending=undefined
      this.pendingTier=0
      material.setTexture('facadeScan',this.scan)
      old?.dispose()
    }
    if(!this.scan?.isReady())return
    material.setTexture('facadeRooms',this.rooms)
    this.neutral?.dispose()
    this.neutral = undefined
  }

  configure(scene: Scene, material: ShaderMaterial, tier: number) {
    const caps=scene.getEngine().getCaps()
    let quality=Math.max(0,Math.min(3,tier|0))
    while(quality && (levels[quality]>caps.maxTextureSize || this.failed.has(quality)))quality--
    if(!quality || this.roomsFailed || caps.maxTexturesImageUnits<6 || caps.maxTextureSize<1024) {
      this.clear(material)
      return
    }
    // Start linking the final variants before WebP/KTX2 decoding. Until
    // both maps arrive use a flat normal and neutral albedo. Changing tier
    // retains the previous pair, and definitive failures clear the feature.
    if (!this.scan && !this.neutral) {
      const t = this.neutral = RawTexture.CreateRGBATexture(
        new Uint8Array([128,128,128,255]), 1, 1, scene, false, false, Texture.NEAREST_SAMPLINGMODE,
      )
      t.name = 'Liora · facade warmup'
      t.anisotropicFilteringLevel = 1
      material.setTexture('facadeScan',t).setTexture('facadeRooms',t)
      const engine = scene.getEngine()
      material.setDefine('FACADE_GRAD','webGLVersion' in engine && Number(engine.webGLVersion)>1)
        .setDefine('FACADE_CAPTURE',true)
    }
    this.requestedTier=quality
    if(this.pending && this.pendingTier!==quality){
      this.pending.dispose()
      this.pending=undefined
      this.pendingTier=0
    }
    const load=(url:string,name:string,onLoad:()=>void,onError:()=>void)=>{
      const t=new Texture(url,scene,false,true,Texture.TRILINEAR_SAMPLINGMODE,onLoad,onError)
      t.name=name
      t.gammaSpace=false // display RGB stored as bytes; normal XY/roughness are raw linear data
      t.wrapU=t.wrapV=Texture.WRAP_ADDRESSMODE
      t.anisotropicFilteringLevel=Math.min(8,caps.maxAnisotropy||1)
      return t
    }
    if(!this.rooms){
      // Callbacks run on a microtask so even a warm cached texture is stored
      // before its identity is compared with the currently requested image.
      let t:Texture
      t=load(caps.maxTextureSize>=2048?rooms:smallRooms,'Liora · four photographic room captures',
        ()=>queueMicrotask(()=>{if(this.rooms===t)this.commit(scene,material)}),
        ()=>queueMicrotask(()=>{
          if(scene.isDisposed||this.rooms!==t)return
          this.roomsFailed=true
          this.clear(material)
        }))
      this.rooms=t
      t.wrapV=Texture.CLAMP_ADDRESSMODE
    }
    if(this.readyTier!==quality && this.pendingTier!==quality){
      let t:Texture
      const packed = quality>=2 && !this.skipCompression && compressedStreet(scene)
      t=load(packed ? compressed[quality] : plates[quality], 'Liora · CC0 material atlas '+levels[quality],
        ()=>queueMicrotask(()=>{if(this.pending===t)this.commit(scene,material)}),
        ()=>queueMicrotask(()=>{
          if(scene.isDisposed||this.pending!==t)return
          if (packed) this.skipCompression=true
          else this.failed.add(quality)
          this.pending.dispose()
          this.pending=undefined
          this.pendingTier=0
          // A missing/malformed large image can fall back to a lower atlas.
          // The drawable original shader remains if every tier fails.
          this.configure(scene,material,packed ? quality : quality-1)
        }))
      this.pending=t
      this.pendingTier=quality
      t.wrapU=t.wrapV=Texture.CLAMP_ADDRESSMODE
    }
    this.commit(scene,material)
  }
}
