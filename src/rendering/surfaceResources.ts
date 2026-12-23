import { Constants } from '@babylonjs/core/Engines/constants'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import type { Scene } from '@babylonjs/core/scene'
import type { StreetLights } from './streetLights'
import type { GraphicsRecipe } from '../graphicsProfile'
import { directions, type BakeJob, type SurfaceMaps } from './surfaceBake'

/** One in-flight bake at most. Texture slots always point to a valid sampler,
 * including when workers are blocked or a context has insufficient capability. */
export class SurfaceResources {
  private worker?: Worker
  private key = ''
  private gravel?: RawTexture
  private lighting?: RawTexture
  private get caps() {
    return this.scene.getEngine().getCaps()
  }
  constructor(
    private scene: Scene,
    private road: ShaderMaterial,
    private city: ShaderMaterial,
    private lights: StreetLights,
    private fallback: BaseTexture,
  ) {
    scene.onDisposeObservable.addOnce(() => this.cancel())
  }
  get pending() {
    return !!this.worker
  }
  useFallback() {
    if (this.worker) this.cancel()
  }
  private cancel() {
    this.worker?.terminate()
    this.worker = undefined
    this.road.setTexture('aggregateTex', this.fallback).setFloat('hasAggregate', 0)
    for (const m of [this.city, this.road]) m.setTexture('probeTex', this.fallback).setFloat('probeCells', 0)
    this.gravel?.dispose()
    this.lighting?.dispose()
    this.gravel = this.lighting = undefined
  }
  set(g: GraphicsRecipe) {
    const size = [0, 256, 512, 1024][g.asphalt]
    const cells = [0, 48, 96, 192][g.environment]
    const key = size + '/' + cells
    if (key === this.key) return
    this.key = key
    this.cancel()
    if (
      !(size || cells) ||
      Math.max(size, directions * cells) > this.caps.maxTextureSize ||
      typeof Worker === 'undefined'
    )
      return
    try {
      const w = (this.worker = new Worker(new URL('./surface.worker.ts', import.meta.url), {
        type: 'module',
      }))
      w.onerror = () => {
        if (this.worker === w) this.cancel()
      }
      w.onmessage = ({ data }: MessageEvent<SurfaceMaps>) => {
        if (this.worker !== w || this.scene.isDisposed) return
        w.terminate()
        this.worker = undefined
        if (data.aggregate) {
          const t = (this.gravel = RawTexture.CreateRGBATexture(
            data.aggregate,
            size,
            size,
            this.scene,
            true,
            false,
            Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
          ))
          t.wrapU = t.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE
          t.name = 'Liora · crushed stone'
          t.anisotropicFilteringLevel = Math.max(
            1,
            Math.min(this.caps.maxAnisotropy || 1, [1, 4, 8, 16][g.asphalt]),
          )
          this.road.setTexture('aggregateTex', t).setFloat('hasAggregate', 1)
        }
        if (data.probes) {
          const t = (this.lighting = RawTexture.CreateRGBATexture(
            data.probes,
            cells,
            cells * directions,
            this.scene,
            false,
            false,
            Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
          ))
          t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
          t.name = 'Liora · incident light'
          for (const m of [this.city, this.road]) m.setTexture('probeTex', t).setFloat('probeCells', cells)
        }
      }
      const job: BakeJob = { size, cells, lamps: cells ? this.lights.snapshot() : new Float32Array() }
      w.postMessage(job, [job.lamps.buffer])
    } catch {
      this.cancel()
    }
  }
}
