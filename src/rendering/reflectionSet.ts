import { Frustum } from '@babylonjs/core/Maths/math.frustum'
import type { Scene } from '@babylonjs/core/scene'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'

/** Keep material eligibility separate from visibility. A rear-facing camera
 * and a reflected driver cannot just reuse the main camera's visible meshes.
 * Babylon calls this after the target has installed its own view matrix. */
export class ReflectionSet {
  private eligible = new WeakSet<AbstractMesh>()
  private list: AbstractMesh[] = []
  private planes: ReturnType<typeof Frustum.GetPlanes>
  constructor(
    scene: Scene,
    private target: RenderTargetTexture,
  ) {
    this.planes = Frustum.GetPlanes(scene.getTransformMatrix())
    target.getCustomRenderList = () => {
      const candidates = scene.getActiveMeshCandidates()
      Frustum.GetPlanesToRef(scene.getTransformMatrix(), this.planes)
      let n = 0
      for (let i = 0; i < candidates.length; i++) {
        const m = candidates.data[i]
        if (!this.eligible.has(m) || !m.isVisible) continue
        // Animated transforms and regular instances are resolved by the
        // target; never cull them against their previous-frame bounding box.
        if (m.isWorldMatrixFrozen && !m.alwaysSelectAsActiveMesh && !m.isInFrustum(this.planes)) continue
        this.list[n++] = m
      }
      this.list.length = n
      return this.list
    }
  }
  reset() {
    this.list.length = 0
    this.eligible = new WeakSet(this.target.renderList ?? [])
  }
  include(m: AbstractMesh) {
    if (this.eligible.has(m)) return
    this.eligible.add(m)
    this.target.renderList?.push(m)
  }
  exclude(m: AbstractMesh) {
    this.eligible.delete(m)
    const full = this.target.renderList
    if (full) {
      const i = full.indexOf(m)
      if (i >= 0) full.splice(i, 1)
    }
    const j = this.list.indexOf(m)
    if (j >= 0) this.list.splice(j, 1)
  }
}
