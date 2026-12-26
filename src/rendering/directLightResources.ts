import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import type { StreetLights } from './streetLights'
import { directLightCells } from './directLightBake'
import { withGantryLights } from './gantryLights'
import { roofSize as span, roofLeft as left, roofBottom as bottom } from '../../shared/shelter'

/** Optional asynchronous field. No material becomes dependent on it before
 * resident; quality changes cancel stale work and release the old atlas.
 * Existing city/road shaders remain valid if workers or samplers are limited. */
export class DirectLightResources {
  private cells = 0
  private tier = 0
  private field?: RawTexture
  private worker?: Worker
  private timer?: ReturnType<typeof setTimeout>
  constructor(private scene: Scene, private street: ShaderMaterial[], private lights: StreetLights, private fallback: BaseTexture, private gantries: () => Iterable<string>) {
    scene.onDisposeObservable.addOnce(() => this.stop())
  }
  get pending() { return !!this.worker }
  private stop() {
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
    this.worker?.terminate()
    this.worker = undefined
  }
  private release() {
    this.stop()
    for (const m of this.street) {
      m.setDefine('DIRECT_LIGHT_FIELD', false).removeTexture('directLightField')
      m.setFloat('directFieldReady', 0)
    }
    this.field?.dispose()
    this.field = undefined
  }
  configure(tier: number) {
    const caps = this.scene.getEngine().getCaps()
    const cells = caps.maxTexturesImageUnits >= 8
      ? Math.min(directLightCells[tier] || 0, Math.floor(caps.maxTextureSize / 2)) : 0
    tier = cells ? tier : 0
    if (cells === this.cells && tier === this.tier) return
    this.cells = cells
    this.tier = tier
    this.release()
    if (!cells || typeof Worker === 'undefined') return
    // Compile the final shader on the *first* frame while its optional
    // field uses the existing atlas as a safe, unused sampler. GPU arrival
    // changes only the binding and a uniform, not an effect's define key.
    for (const m of this.street) m.setTexture('directLightField', this.fallback)
      .setFloat('directFieldReady', 0).setDefine('DIRECT_LIGHT_FIELD', true)
    try {
      const directions: number[] = []
      const lamps = withGantryLights(this.lights.directSources(tier>=2 ? directions : undefined), this.gantries(), tier)
      const axes = Float32Array.from(directions)
      const w = (this.worker = new Worker(new URL('./directLight.worker.ts', import.meta.url), { type: 'module' }))
      this.timer = setTimeout(() => { if (this.worker === w) this.stop() }, 3000)
      w.onerror = () => { if (this.worker === w) this.stop() }
      w.onmessage = ({ data }: MessageEvent<Uint8Array>) => {
        if (this.worker !== w || this.scene.isDisposed) return
        this.stop()
        if (data.length !== cells * cells * 8) return
        const t = (this.field = RawTexture.CreateRGBATexture(data, cells, cells * 2, this.scene,
          false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE))
        t.name = 'Liora · world direct irradiance'
        t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
        if (!t.isReady()) { t.dispose(); this.field = undefined; return }
        for (const m of this.street) m.setTexture('directLightField', t).setFloat('directFieldReady', 1)
      }
      w.postMessage({ cells, lamps, axes, span, left, bottom }, [lamps.buffer, axes.buffer])
    } catch {
      this.stop()
    }
  }
}
