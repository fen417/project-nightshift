import type { StreetVisibility } from './occlusion'
import { landscapeCells } from './landscapeCells'
import type { Scene } from '@babylonjs/core/scene'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'

/** Babylon's default candidate provider is scene.meshes. setEnabled(false) alone
 * still walks every static batch each frame. Keep the authored street/terrain
 * batches out of that pass; dynamic meshes, instances, garage and HUD effects
 * retain the engine's own frustum/material/ancestor checks. */
export class CityMeshCandidates {
  private fixed = new WeakSet<AbstractMesh>()
  private tracked = new WeakSet<AbstractMesh>()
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
  private watch(m: AbstractMesh) {
    if (this.fixed.has(m) || this.tracked.has(m) || m.isDisposed()) return
    this.tracked.add(m)
    if (m.isEnabled()) this.insert(m)
    // Deactivated traffic has many children. Babylon propagates one change
    // through the hierarchy when a vehicle enters/leaves the active radius.
    m.onEffectiveEnabledStateChangedObservable.add((enabled) => {
      if (!this.fixed.has(m)) enabled ? this.insert(m) : this.remove(m)
    })
  }
  visible(m: AbstractMesh, on: boolean) {
    if (on) this.insert(m)
    else this.remove(m)
    m.setEnabled(on)
  }
  constructor(scene: Scene, pvs: StreetVisibility) {
    for (const mesh of scene.meshes) this.watch(mesh)
    // Babylon notifies new meshes asynchronously. register() executes immediately
    // for static batches, isDisposed() filters old events from a rapid restart.
    const added = scene.onNewMeshAddedObservable.add((m) => {
      this.watch(m)
    })
    const removed = scene.onMeshRemovedObservable.add(this.remove)
    const old = scene.getActiveMeshCandidates
    // Only the active camera's own evaluation may see the reduced list.
    // Capture targets, shadows and eligibility scans keep the original list.
    const main = { data: [] as AbstractMesh[], length: 0 }
    let evaluating = false
    scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
      const camera = scene.activeCamera
      if (!camera || !pvs.enabled) {
        for (const m of this.current.data) landscapeCells.get(m)?.restore()
        main.length = main.data.length = 0
        return
      }
      const eye = camera.globalPosition, p = camera.getProjectionMatrix().m
      const nearRadius = camera.minZ * Math.hypot(1, (1+Math.abs(p[8]))/p[0], (1+Math.abs(p[9]))/p[5])
      pvs.prepare(eye,nearRadius)
      let n = 0
      for (const m of this.current.data) {
        const cells = landscapeCells.get(m)
        if (cells && !cells.visible(scene.frustumPlanes,pvs)) continue
        if (!pvs.reject(m, eye)) main.data[n++] = m
      }
      main.length = main.data.length = n
      pvs.rejected = this.current.length - n
      evaluating = true
    })
    scene.onAfterActiveMeshesEvaluationObservable.add(() => {
      evaluating = false
    })
    const provider = () => (evaluating ? main : this.current)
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
