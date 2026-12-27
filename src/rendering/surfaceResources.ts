import { Constants } from '@babylonjs/core/Engines/constants'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import type { Scene } from '@babylonjs/core/scene'
import type { StreetLights } from './streetLights'
import type { GraphicsRecipe } from '../graphicsProfile'
import { worldProbeWalls } from './skylineBake'
import { bakedSurfaceURL } from './surfacePack'
import { directions, skylinePages, type BakeJob, type SurfaceMaps } from './surfaceBake'

/** One in-flight bake at most. Texture slots always point to a valid sampler,
 * including when workers are blocked or a context has insufficient capability. */
export class SurfaceResources {
  private worker?: Worker
  private key = ''
  private gravel?: RawTexture
  private lighting?: RawTexture
  private skyline?: RawTexture
  private carReceivers = new Set<ShaderMaterial>()
  private cells = 0
  private bindCoat(m: ShaderMaterial) {
    m.setTexture('probeTex', this.skyline && this.lighting ? this.lighting : this.fallback)
    m.setTexture('horizonTex', this.skyline ?? this.fallback)
    m.setFloat('probeCells', this.skyline && this.lighting ? this.cells : 0)
  }
  coat(m: ShaderMaterial) {
    this.carReceivers.add(m)
    this.bindCoat(m)
    m.onDisposeObservable.addOnce(() => this.carReceivers.delete(m))
  }
  private wallCache?: ReturnType<typeof worldProbeWalls>
  private probeSource = 'none'
  get source() { return this.probeSource }
  private walls() {
    // Source wall batches are frozen for the life of this city. Keep one
    // compact copy (not Babylon's expanded mesh arrays); a transferred job
    // gets a copy so switching graphics cannot detach the cache.
    const v = this.wallCache ??= worldProbeWalls(this.scene)
    return { walls: v.walls.slice(), facades: v.facades.slice() }
  }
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
  private cancel() {
    this.worker?.terminate()
    this.worker = undefined
    this.probeSource = 'none'
    this.city.setTexture('horizonTex', this.fallback).setFloat('glazingSkyline', 0)
    this.road.setTexture('aggregateTex', this.fallback).setFloat('hasAggregate', 0)
    for (const m of [this.city, this.road]) m.setTexture('probeTex', this.fallback).setFloat('probeCells', 0)
    this.gravel?.dispose()
    this.lighting?.dispose()
    this.skyline?.dispose()
    this.skyline = undefined
    this.gravel = this.lighting = undefined
    for (const m of this.carReceivers) this.bindCoat(m)
  }
  set(g: GraphicsRecipe) {
    const size = [0, 256, 512, 1024][g.asphalt]
    const coat = g.coatProbes && this.caps.maxTexturesImageUnits >= 6
    const requested = Math.max([0, 48, 96, 192][g.environment], coat ? 96 : 0)
    // Pack two pages in the existing skyline sampler, downsample gracefully
    // on limited hardware rather than exceeding the supported texture height.
    const cells = coat ? Math.min(requested, Math.floor(this.caps.maxTextureSize / (directions * skylinePages))) : requested
    // The remastered emitter palette also changes the environment probes,
    // even for a custom recipe without asphalt. Refresh on a palette change.
    // One two-page sampler; respect smaller GPU limits with the original
    // procedural single-page fallback. Low does not request either scan.
    const remaster = g.base >= 1, ultra = g.base === 3,
      photo = remaster && size > 0 && size * 2 <= this.caps.maxTextureSize
    const key = size + '/' + cells + '/' + +coat + '/' + +remaster + '/' + +ultra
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
      w.onmessage = ({ data }: MessageEvent<SurfaceMaps & { probeSource?: string; photographed?: boolean }>) => {
        if (this.worker !== w || this.scene.isDisposed) return
        w.terminate()
        this.worker = undefined
        this.probeSource = data.probeSource ?? 'worker'
        if (data.aggregate) {
          const t = (this.gravel = RawTexture.CreateRGBATexture(
            data.aggregate,
            data.photographed ? size * 2 : size,
            size,
            this.scene,
            true,
            false,
            Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
          ))
          t.wrapU = t.wrapV = data.photographed ? Constants.TEXTURE_CLAMP_ADDRESSMODE : Constants.TEXTURE_WRAP_ADDRESSMODE
          t.name = data.photographed ? 'Liora · two scanned asphalts' : 'Liora · crushed stone'
          t.anisotropicFilteringLevel = Math.max(
            1,
            Math.min(this.caps.maxAnisotropy || 1, [1, 4, 8, 16][g.asphalt]),
          )
          this.road.setTexture('aggregateTex', t).setFloat('hasAggregate', data.photographed ? 2 : 1)
        }
        if (data.skyline) {
          const h = (this.skyline = RawTexture.CreateRGBATexture(
            data.skyline,
            cells,
            cells * directions * skylinePages,
            this.scene,
            false,
            false,
            Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
          ))
          h.anisotropicFilteringLevel = 1
          h.name = 'Street Kings · reflection skyline'
          // Reuse the vehicle horizon pages for glazing. No additional bake.
          if (g.base >= 2 && this.caps.maxTexturesImageUnits >= 16)
            this.city.setTexture('horizonTex', h).setFloat('glazingSkyline', 1)
          h.wrapU = h.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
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
          t.anisotropicFilteringLevel = 1
          t.name = 'Liora · incident light'
          this.cells = cells
          for (const m of this.carReceivers) this.bindCoat(m)
          for (const m of [this.city, this.road]) m.setTexture('probeTex', t).setFloat('probeCells', cells)
        }
      }
      const job: BakeJob = { size, cells, lamps: cells ? this.lights.snapshot() : new Float32Array() }
      if (coat) Object.assign(job, this.walls())
      const transfer = [job.lamps.buffer]
      if (job.walls) transfer.push(job.walls.buffer)
      if (job.facades) transfer.push(job.facades.buffer)
      const baked = import.meta.env?.PROD && cells
        ? bakedSurfaceURL(cells, document.querySelector('meta[name="application-version"]')?.getAttribute('content') ?? undefined, document.baseURI)
        : undefined
      w.postMessage({ ...job, photo, baked: baked && new URL(baked).origin === location.origin ? baked : undefined }, transfer)
    } catch {
      this.cancel()
    }
  }
}
