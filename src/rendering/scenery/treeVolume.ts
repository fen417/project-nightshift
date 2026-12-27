import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { treeVolume, type CrownData } from './canopyGeometry'
export { branchBark, canopyPatch, leafCluster, shrubVolume, treeVolume } from './canopyGeometry'
import { Batch, packedMesh } from '../geometry'
import { canopyKey, type CanopySite } from './canopySites'

type Mesh = ReturnType<Batch['mesh']>
type Cell = { x: number; z: number; sites: CanopySite[]; key: string }
const cellSide = 56
export function canopyCells(sites: readonly CanopySite[]) {
  const unique = new Map<string, CanopySite>()
  for (const s of sites) {
    const key = canopyKey(s),
      prior = unique.get(key)
    if (!prior) unique.set(key, s)
    else if (prior.solid && !s.solid)
      unique.set(key, {
        ...s,
        height: Math.max(prior.height, s.height),
        width: Math.max(prior.width, s.width),
      })
  }
  const cells = new Map<string, Cell>()
  for (const s of unique.values()) {
    const x = Math.floor(s.foot[0] / cellSide),
      z = Math.floor(s.foot[2] / cellSide),
      key = x + ':' + z
    let cell = cells.get(key)
    if (!cell) cells.set(key, (cell = { x, z, sites: [], key }))
    cell.sites.push(s)
  }
  return { cells, sites: unique.size }
}
/** Near roadside only, separate from the static district candidate count.
 * Medium/Low never build a geometry or perform the nearby grid query.
 * One new bounded sector per frame; original trees are always visible,
 * including while the optional layer compiles or a sector is absent. */
export class TreeVolume {
  private tier = 0
  private index?: ReturnType<typeof canopyCells>
  private resident = new Map<string, Mesh>()
  private queued: Cell[] = []
  private worker?: Worker
  private disabled = false
  private building?: Cell
  private ready?: { key: string; data: CrownData }
  private local?: { key: string; batch: Batch; built: number }
  private built = 0
  private x = Infinity
  private z = Infinity
  private maxResident = 0
  constructor(
    private sites: readonly CanopySite[],
    private scene: Scene,
    private city: ShaderMaterial,
    private add: (m: Mesh) => void,
    private remove: (m: Mesh) => void,
  ) {}
  get active() {
    return this.tier >= 2
  }
  configure(tier: number) {
    const next = tier >= 3 ? 3 : tier >= 2 ? 2 : 0
    if (next === this.tier) return
    this.reset()
    this.tier = next
    if (next) this.index ??= canopyCells(this.sites)
    else this.index = undefined
  }
  private prepare(cell: Cell) {
    if (this.building || this.disabled) return
    const engine = this.scene.getEngine()
    if (typeof Worker === 'undefined' || !('webGLVersion' in engine) || Number(engine.webGLVersion) < 2) {
      this.disabled = true
      return
    }
    try {
      if (!this.worker) {
        const worker = (this.worker = new Worker(new URL('./canopy.worker.ts', import.meta.url), {
          type: 'module',
        }))
        worker.onmessage = ({ data }: MessageEvent<CrownData>) => {
          if (worker !== this.worker || !this.building) return
          this.ready = { key: this.building.key, data }
          this.building = undefined
        }
        const fail = () => {
          if (worker === this.worker) this.fallback()
        }
        worker.onerror = worker.onmessageerror = fail
      }
      this.building = cell
      this.worker.postMessage({ sites: cell.sites, tier: this.tier })
    } catch {
      this.fallback()
    }
  }
  private fallback() {
    this.worker?.terminate()
    this.worker = this.building = undefined
    this.disabled = true
  }
  update(x: number, z: number) {
    if (!this.tier || !this.index) return
    if (Math.hypot(x - this.x, z - this.z) > 8) {
      this.x = x
      this.z = z
      const reach = this.tier === 3 ? 112 : 76,
        limit = this.tier === 3 ? 14 : 8
      const wanted: Cell[] = []
      const dist = (c: Cell) =>
        Math.hypot(
          Math.max(0, Math.abs((c.x + 0.5) * cellSide - x) - cellSide * 0.5),
          Math.max(0, Math.abs((c.z + 0.5) * cellSide - z) - cellSide * 0.5),
        )
      for (let ix = Math.floor((x - reach) / cellSide); ix <= Math.floor((x + reach) / cellSide); ix++)
        for (let iz = Math.floor((z - reach) / cellSide); iz <= Math.floor((z + reach) / cellSide); iz++) {
          const cell = this.index.cells.get(ix + ':' + iz)
          if (cell && dist(cell) <= reach) wanted.push(cell)
        }
      wanted.sort((a, b) => dist(a) - dist(b) || a.key.localeCompare(b.key))
      wanted.length = Math.min(wanted.length, limit)
      const keys = new Set(wanted.map((c) => c.key))
      for (const [key, mesh] of this.resident)
        if (!keys.has(key)) {
          this.remove(mesh)
          mesh.dispose(false, false)
          this.resident.delete(key)
        }
      this.queued = wanted.filter((c) => !this.resident.has(c.key))
    }
    // Allow one job and one upload per frame. A late result after a
    // teleport is discarded before it can allocate a GPU buffer.
    if (this.ready && !this.queued.some((c) => c.key === this.ready!.key)) this.ready = undefined
    if (!this.queued.length) {
      this.local = undefined
      return
    }
    if (!this.ready && !this.disabled) {
      this.prepare(this.queued[0])
      if (!this.disabled) return
    }
    const next = this.ready
      ? this.queued.splice(
          this.queued.findIndex((c) => c.key === this.ready!.key),
          1,
        )[0]
      : this.queued[0]
    let mesh: Mesh | undefined
    const name = 'Roadside leaf volume'
    try {
      if (this.ready) {
        const { data } = this.ready
        this.ready = undefined
        if (this.queued.length) this.prepare(this.queued[0])
        mesh = packedMesh(data, name, this.scene, this.city)
        this.built++
      } else {
        // WebGL 1, file previews or worker errors: amortise the exact same
        // trees, retaining the base foliage while the sector is prepared.
        if (this.local?.key !== next.key) this.local = { key: next.key, batch: new Batch(), built: 0 }
        const state = this.local,
          stop = performance.now() + 1
        while (state.built < next.sites.length) {
          treeVolume(state.batch, next.sites[state.built++], this.tier)
          if (performance.now() >= stop) return
        }
        this.local = undefined
        this.queued.shift()
        mesh = state.batch.mesh(name, this.scene, this.city, 'static')
      }
      mesh.freezeWorldMatrix()
      this.add(mesh)
      this.resident.set(next.key, mesh)
      this.maxResident = Math.max(this.maxResident, this.resident.size)
    } catch (err) {
      if (mesh && !mesh.isDisposed()) {
        this.remove(mesh)
        mesh.dispose(false, false)
      }
      if (this.local?.key === next.key) {
        this.queued.shift()
        this.local = undefined
      }
      console.warn('Optional tree detail unavailable', err)
    }
  }
  reset() {
    this.worker?.terminate()
    this.worker = this.building = this.ready = this.local = undefined
    this.disabled = false
    this.built = 0
    for (const mesh of this.resident.values()) {
      this.remove(mesh)
      if (!mesh.isDisposed()) mesh.dispose(false, false)
    }
    this.resident.clear()
    this.queued = []
    this.x = this.z = Infinity
    this.maxResident = 0
  }
  stats() {
    return {
      treeVolumeTier: this.tier,
      treeVolumeSites: this.index?.sites ?? 0,
      treeVolumeWorkerUploads: this.built,
      treeVolumeCells: this.resident.size,
      treeVolumePeak: this.maxResident,
    }
  }
}
