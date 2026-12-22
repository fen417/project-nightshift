import type { Scene } from '@babylonjs/core/scene'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'

/** Babylon's default candidate provider is scene.meshes. setEnabled(false) alone
 * still walks every static batch each frame. Keep the authored street/terrain
 * batches out of that pass; dynamic meshes, instances, garage and HUD effects
 * retain the engine's own frustum/material/ancestor checks. */
export class CityMeshCandidates {
  private fixed = new WeakSet<AbstractMesh>()
  private slots = new Map<AbstractMesh, number>()
  private current = { data: [] as AbstractMesh[], length: 0 }
  private insert = (m: AbstractMesh) => {
    if (this.slots.has(m) || m.isDisposed()) return
    this.slots.set(m, this.current.length++)
    this.current.data.push(m)
  }
  private remove = (m: AbstractMesh) => {
    const i = this.slots.get(m)
    if (i === undefined) return
    const arr = this.current.data,
      last = arr.pop()!
    this.slots.delete(m)
    if (i < arr.length) {
      arr[i] = last
      this.slots.set(last, i)
    }
    this.current.length = arr.length
  }
  register(m: AbstractMesh) {
    this.fixed.add(m)
    this.remove(m)
  }
  visible(m: AbstractMesh, on: boolean) {
    if (on) this.insert(m)
    else this.remove(m)
    m.setEnabled(on)
  }
  constructor(scene: Scene) {
    for (const mesh of scene.meshes) this.insert(mesh)
    // Babylon notifies new meshes asynchronously. register() executes immediately
    // for static batches, isDisposed() filters old events from a rapid restart.
    const added = scene.onNewMeshAddedObservable.add((m) => {
      if (!this.fixed.has(m)) this.insert(m)
    })
    const removed = scene.onMeshRemovedObservable.add(this.remove)
    const old = scene.getActiveMeshCandidates
    const provider = () => this.current
    scene.getActiveMeshCandidates = provider
    scene.onDisposeObservable.addOnce(() => {
      scene.onNewMeshAddedObservable.remove(added)
      scene.onMeshRemovedObservable.remove(removed)
      if (scene.getActiveMeshCandidates === provider) scene.getActiveMeshCandidates = old
      this.slots.clear()
      this.current.data.length = 0
      this.current.length = 0
    })
  }
  get count() {
    return this.current.length
  }
}
