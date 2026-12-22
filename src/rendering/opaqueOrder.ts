import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh'

// Babylon's generic distance sort sees an origin of (0,0,0) on the baked
// batches. Bucket their actual world bounds and draw the expensive background
// through remaining holes only. Never reorder blended neon or rain.
export class OpaqueOrder {
  private x = Infinity
  private z = Infinity
  private epoch = 0
  private cache = new WeakMap<AbstractMesh, { at: number; rank: number }>()
  move(x: number, z: number) {
    if ((x - this.x) ** 2 + (z - this.z) ** 2 < 36) return
    this.x = x
    this.z = z
    this.epoch++
  }
  private rank(mesh: AbstractMesh) {
    if (mesh.name === 'sky') return 1e9
    if (mesh.name === 'skyline' || mesh.name === 'Рельеф' || mesh.name.startsWith('Liora · outer hills'))
      return 1e8
    if (mesh.name === 'terrain') return 1e7
    if (!mesh.isWorldMatrixFrozen) return 0
    let cache = this.cache.get(mesh)
    if (!cache) {
      cache = { at: -1, rank: 0 }
      this.cache.set(mesh, cache)
    }
    if (cache.at !== this.epoch) {
      const b = mesh.getBoundingInfo().boundingBox
      const dx = Math.max(b.minimumWorld.x - this.x, 0, this.x - b.maximumWorld.x)
      const dz = Math.max(b.minimumWorld.z - this.z, 0, this.z - b.maximumWorld.z)
      // Defer the proxy walls to full-resolution walls at the same distance.
      const priority = mesh.name === 'tarmac' ? 1 : mesh.name === 'Liora · distant block' ? 3 : 2
      cache.rank = Math.floor(Math.sqrt(dx * dx + dz * dz) / 42) * 4 + priority
      cache.at = this.epoch
    }
    return cache.rank
  }
  compare = (a: SubMesh, b: SubMesh) =>
    this.rank(a.getMesh()) - this.rank(b.getMesh()) || a.getMesh().uniqueId - b.getMesh().uniqueId
}
