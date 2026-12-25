import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'

// The existing city shader is drawable immediately. Enable the optical pass only once
// BOTH images are resident: fetching a texture must never turn the city black.
// Medium, High and Ultra share the small packed assets and do not re-fetch
// them when moving between those named tiers. Low always disposes/unbinds.
export class FacadeResources {
  private scan?: Texture
  private rooms?: Texture
  private generation = 0
  private unavailable = false

  configure(scene: Scene, material: ShaderMaterial, on: boolean) {
    if (!on) {
      this.generation++
      material.setDefine('FACADE_CAPTURE', false)
      material.removeTexture('facadeScan')
      material.removeTexture('facadeRooms')
      this.scan?.dispose()
      this.rooms?.dispose()
      this.scan = this.rooms = undefined
      return
    }
    if (this.scan || this.unavailable || scene.getEngine().getCaps().maxTexturesImageUnits < 6) return
    const generation = ++this.generation
    const ready = () => {
      if (this.generation !== generation || scene.isDisposed || !this.scan?.isReady() || !this.rooms?.isReady()) return
      material.setTexture('facadeScan', this.scan).setTexture('facadeRooms', this.rooms).setDefine('FACADE_CAPTURE', true)
    }
    const failed = () => {
      if (scene.isDisposed || this.generation !== generation) return
      this.unavailable = true
      this.configure(scene, material, false)
    }
    const load = (url: string, name: string) => {
      const t = new Texture(url, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE, ready, failed)
      t.name = name
      t.gammaSpace = false // shader works in the existing display-referred city pipeline
      t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE
      t.anisotropicFilteringLevel = Math.min(8, scene.getEngine().getCaps().maxAnisotropy || 1)
      return t
    }
    this.scan = load(new URL('../../../assets/materials/facade-scan.webp', import.meta.url).href, 'Liora · scanned wall relief')
    this.rooms = load(new URL('../../../assets/materials/rooms.webp', import.meta.url).href, 'Liora · room radiance')
    this.rooms.wrapV = Texture.CLAMP_ADDRESSMODE
    ready() // warm browser image cache
  }
}
