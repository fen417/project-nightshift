import type { StreetVisibility } from './occlusion'
import { landscapeCells } from './landscapeCells'
import { intersectsCapture } from './captureVisibility'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { Frustum } from '@babylonjs/core/Maths/math.frustum'
import type { Scene } from '@babylonjs/core/scene'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'

/** Keep material eligibility separate from visibility. A rear-facing camera
 * and a reflected driver cannot just reuse the main camera's visible meshes.
 * Babylon calls this after the target has installed its own view matrix. */
export class ReflectionSet {
  rejected = 0
  private eligible = new WeakSet<AbstractMesh>()
  private list: AbstractMesh[] = []
  private planes: ReturnType<typeof Frustum.GetPlanes>
  constructor(
    scene: Scene,
    private target: RenderTargetTexture,
    visibility: StreetVisibility,
    shaderEye: Vector3,
    vehicleMaterials: ReadonlySet<Material>,
    mirror?: Vector4,
  ) {
    this.planes = Frustum.GetPlanes(scene.getTransformMatrix())
    target.getCustomRenderList = () => {
      const candidates = scene.getActiveMeshCandidates()
      Frustum.GetPlanesToRef(scene.getTransformMatrix(), this.planes)
      let n = 0
      for (let i = 0; i < candidates.length; i++) {
        const m = candidates.data[i]
        if (!this.eligible.has(m) || !m.isVisible) continue
        if (!m.alwaysSelectAsActiveMesh) {
          if (m.isWorldMatrixFrozen) {
            if (!m.isInFrustum(this.planes)) continue
          } else if (
            m.material &&
            vehicleMaterials.has(m.material) &&
            !m.hasInstances &&
            !m.isAnInstance &&
            !m.hasThinInstances &&
            !m.getVertexBuffer('position')?.isUpdatable()
          ) {
            // The target runs before main-camera evaluation. Resolve the
            // current sprung chassis first, including steering and wheels.
            m.computeWorldMatrix()
            const box = m.getBoundingInfo().boundingBox
            const p = box.centerWorld,
              r = box.extendSizeWorld
            if (
              !intersectsCapture(this.planes, box.minimumWorld, box.maximumWorld, 0.35) ||
              (mirror &&
                p.x * mirror.x +
                  p.y * mirror.y +
                  p.z * mirror.z +
                  mirror.w +
                  Math.abs(mirror.x) * r.x +
                  Math.abs(mirror.y) * r.y +
                  Math.abs(mirror.z) * r.z <
                  -0.35)
            ) {
              this.rejected++
              continue
            }
          }
        }
        // The rear shader currently uses the driver's eye for LOD, but a
        // different projection. Only reuse eye-based range checks there.
        if (visibility.reject(m, shaderEye, mirror, true)) {
          this.rejected++
          continue
        }
        // A reflection has a different frustum. Never inherit the driver's
        // terrain occlusion or a prefix prepared for a previous pass.
        const cells = landscapeCells.get(m)
        if (cells && !cells.visible(this.planes)) {
          this.rejected++
          continue
        }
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
