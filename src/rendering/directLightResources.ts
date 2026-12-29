import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import type { ThinEngine } from '@babylonjs/core/Engines/thinEngine'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import type { StreetLights } from './streetLights'
import { bakeDirectLight, directLightCells } from './directLightBake'
import { fixtureCells } from './fixtureGrid'
import { withGantryLights } from './gantryLights'
import { lightSpan as span, roofLeft as left, roofBottom as bottom } from '../../shared/shelter'

/** Optional asynchronous field. No material becomes dependent on it before
 * resident; quality changes cancel stale work and release the old atlas.
 * Existing city/road shaders remain valid if workers or samplers are limited. */
export class DirectLightResources {
  private cells = 0
  private tier = 0
  private field?: RawTexture
  private grid?: RawTexture
  private slots = new Map<number, number[]>()
  private owners: number[] = []
  private sources?: Float32Array
  private axes?: Float32Array
  private fieldData?: Uint8Array
  private gridData?: Float32Array
  private worker?: Worker
  private timer?: ReturnType<typeof setTimeout>
  constructor(
    private scene: Scene,
    private street: ShaderMaterial[],
    private lights: StreetLights,
    private fallback: BaseTexture,
    private gantries: () => Iterable<string>,
  ) {
    scene.onDisposeObservable.addOnce(() => this.stop())
  }
  get pending() {
    const worker = this.worker
    // Start the bounded fallback budget when the scene can actually
    // wait for lighting. Synchronous city setup and driver compilation can
    // otherwise expire it before an already-finished worker gets a turn.
    if (worker && this.timer === undefined) {
      this.timer = setTimeout(() => {
        if (worker === this.worker) this.stop()
      }, 6000)
    }
    return !!worker
  }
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
      m.setDefine('FIXTURE_GRID', false).removeTexture('fixtureGrid')
      m.setFloat('fixtureGridReady', 0)
    }
    this.grid?.dispose()
    this.grid = undefined
    this.field?.dispose()
    this.field = undefined
    this.sources = this.axes = this.fieldData = this.gridData = undefined
    this.slots.clear()
    this.owners.length = 0
  }

  // Recompute just the local irradiance of the affected street. Other
  // lamps sharing these texels still contribute, including gantry lights.
  sync(ids: Iterable<number>) {
    const src = this.sources, axes = this.axes, cells = this.cells
    const field = this.field?.getInternalTexture(), grid = this.grid?.getInternalTexture()
    if (!field || !this.fieldData || !src) return
    const engine = field.getEngine() as ThinEngine
    const pitch = span / cells, off = this.lights.off
    for (const id of ids) for (const slot of this.slots.get(id) ?? []) {
      if (grid && this.gridData) {
        const k = fixtureCells * fixtureCells + (slot + 1) * 3 + 2
        const record = this.gridData.subarray(k * 4, k * 4 + 4)
        record[3] = off.has(id) ? 0 : src[slot * 6 + 5] < 0 ? 1 : 0.86
        engine.updateTextureData(grid, record, k % fixtureCells, Math.floor(k / fixtureCells), 1, 1)
      }
      const cx = src[slot * 6], cz = src[slot * 6 + 2]
      const extent = Math.ceil((32 + src[slot * 6 + 3]) / pitch) + 1
      const side = extent * 2
      const x = Math.max(0, Math.min(cells - side, Math.floor((cx - left) / pitch) - extent))
      const z = Math.max(0, Math.min(cells - side, Math.floor((cz - bottom) / pitch) - extent))
      const ox = left + x * pitch, oz = bottom + z * pitch
      const lamps: number[] = [], directions: number[] = []
      for (let k = 0; k < src.length; k += 6) {
        const r = 32 + src[k + 3]
        if (src[k] < ox - r || src[k] > ox + side * pitch + r ||
            src[k + 2] < oz - r || src[k + 2] > oz + side * pitch + r || off.has(this.owners[k / 6])) continue
        lamps.push(src[k], src[k+1], src[k+2], src[k+3], src[k+4], src[k+5])
        if (axes?.length) directions.push(axes[k / 3], axes[k / 3 + 1])
      }
      const patch = bakeDirectLight({ lamps: Float32Array.from(lamps), axes: Float32Array.from(directions),
        cells: side, left: ox, bottom: oz, span: side * pitch })
      for (let layer = 0; layer < 2; layer++) {
        const y = z + layer * cells, size = 4 * side * side
        const block = patch.subarray(size * layer, size * (layer + 1))
        for (let row = 0; row < side; row++)
          this.fieldData.set(block.subarray(row * side * 4, (row + 1) * side * 4), ((y + row) * cells + x) * 4)
        engine.updateTextureData(field, block, x, y, side, side)
      }
    }
  }
  configure(tier: number) {
    const engine = this.scene.getEngine()
    const caps = engine.getCaps()
    const cells =
      caps.maxTexturesImageUnits >= 8
        ? Math.min(directLightCells[tier] || 0, Math.floor(caps.maxTextureSize / 2))
        : 0
    tier = cells ? tier : 0
    if (cells === this.cells && tier === this.tier) return
    this.cells = cells
    this.tier = tier
    this.release()
    if (!cells || typeof Worker === 'undefined') return
    const grid =
      tier >= 2 &&
      caps.textureFloat &&
      caps.maxTexturesImageUnits >= 16 &&
      caps.maxTextureSize >= 2048 &&
      'webGLVersion' in engine &&
      Number(engine.webGLVersion) >= 2
    if (grid)
      for (const m of this.street)
        m.setTexture('fixtureGrid', this.fallback)
          .setFloat('fixtureGridReady', 0)
          .setDefine('FIXTURE_GRID', true)
    // Compile the final shader on the *first* frame while its optional
    // field uses the existing atlas as a safe, unused sampler. GPU arrival
    // changes only the binding and a uniform, not an effect's define key.
    for (const m of this.street)
      m.setTexture('directLightField', this.fallback)
        .setFloat('directFieldReady', 0)
        .setDefine('DIRECT_LIGHT_FIELD', true)
    try {
      const directions: number[] = []
      const lamps = withGantryLights(
        this.lights.directSources(tier >= 2 ? directions : undefined, this.slots),
        this.gantries(),
        tier,
        tier >= 2 ? directions : undefined,
      )
      const axes = Float32Array.from(directions)
      for (const [id, slots] of this.slots) for (const slot of slots) this.owners[slot] = id
      this.sources = lamps.slice()
      this.axes = axes.slice()
      const w = (this.worker = new Worker(new URL('./directLight.worker.ts', import.meta.url), {
        type: 'module',
      }))
      w.onerror = w.onmessageerror = () => {
        if (this.worker === w) this.stop()
      }
      w.onmessage = ({
        data: { tex: data, grid: map },
      }: MessageEvent<{ tex: Uint8Array; grid?: Float32Array }>) => {
        if (this.worker !== w || this.scene.isDisposed) return
        this.stop()
        if (data.length !== cells * cells * 8) return
        const t = (this.field = RawTexture.CreateRGBATexture(
          data,
          cells,
          cells * 2,
          this.scene,
          false,
          false,
          Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
        ))
        t.anisotropicFilteringLevel = 1
        t.name = 'Liora · world direct irradiance'
        t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
        if (!t.isReady()) {
          t.dispose()
          this.field = undefined
          return
        }
        for (const m of this.street) m.setTexture('directLightField', t).setFloat('directFieldReady', 1)
        this.fieldData = data
        if (!grid || !map) this.sync(this.lights.off)
        if (grid && map) {
          const height = map.length / (4 * fixtureCells)
          if (!Number.isInteger(height) || height <= fixtureCells || height > caps.maxTextureSize)
            return this.sync(this.lights.off)
          const lights = RawTexture.CreateRGBATexture(
            map,
            fixtureCells,
            height,
            this.scene,
            false,
            false,
            Constants.TEXTURE_NEAREST_SAMPLINGMODE,
            Constants.TEXTURETYPE_FLOAT,
          )
          lights.name = 'Liora · static luminaires'
          lights.anisotropicFilteringLevel = 1
          if (!lights.isReady()) {
            lights.dispose()
            return this.sync(this.lights.off)
          }
          this.grid = lights
          this.gridData = map
          this.sync(this.lights.off)
          for (const m of this.street) m.setTexture('fixtureGrid', lights).setFloat('fixtureGridReady', 1)
        }
      }
      w.postMessage({ cells, grid, lamps, axes, span, left, bottom }, [lamps.buffer, axes.buffer])
    } catch {
      this.stop()
    }
  }
}
