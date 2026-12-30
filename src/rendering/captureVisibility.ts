import { Frustum } from '@babylonjs/core/Maths/math.frustum'
import type { Plane } from '@babylonjs/core/Maths/math.plane'
import type { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Camera } from '@babylonjs/core/Cameras/camera'
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'

type Point = Pick<Vector3, 'x' | 'y' | 'z'>

/**
 * A conservative AABB check: reject only a box entirely outside a clip plane,
 * including margin for matrix roundoff at the frustum edge. An intersecting
 * receiver, even a tiny one, must keep its current-frame capture.
 */
export function intersectsCapture(planes: readonly Plane[], lo: Point, hi: Point, margin = .25) {
  for (const plane of planes) {
    const n = plane.normal
    const support = n.x * (n.x >= 0 ? hi.x : lo.x) +
      n.y * (n.y >= 0 ? hi.y : lo.y) + n.z * (n.z >= 0 ? hi.z : lo.z) + plane.d
    if (support < -margin) return false
  }
  return true
}

export function receiverWithin(eye: Point, lo: Point, hi: Point, range: number) {
  const x = Math.max(lo.x - eye.x, 0, eye.x - hi.x),
    y = Math.max(lo.y - eye.y, 0, eye.y - hi.y),
    z = Math.max(lo.z - eye.z, 0, eye.z - hi.z)
  const radius = range + .25
  // NaN or otherwise uncertain bounds must not suppress a capture.
  return !(x*x + y*y + z*z > radius*radius)
}

export class CaptureVisibility {
  private planes?: Plane[]
  refresh(camera: Camera) {
    // The scene transform still describes the previous render; use the new
    // camera's view and projection, including a just-applied cut or resize.
    camera.getViewMatrix()
    camera.getProjectionMatrix()
    const transform = camera.getTransformationMatrix(),
      halfZ = camera.getEngine().isNDCHalfZRange
    if (!this.planes) this.planes = Frustum.GetPlanes(transform, halfZ)
    else Frustum.GetPlanesToRef(transform, this.planes, halfZ)
  }
  box(lo: Point, hi: Point) {
    return !this.planes || intersectsCapture(this.planes, lo, hi)
  }
  vehicle(p: Point) {
    // A full chassis, suspension, aero kit, police equipment and the
    // rearmost spray quad fit inside this sphere even at maximum scale.
    if (this.planes) for (const plane of this.planes) {
      const n = plane.normal
      if (p.x*n.x + p.y*n.y + p.z*n.z + plane.d < -8) return false
    }
    return true
  }
  road(scene: Scene, material: Material, eye: Point) {
    const candidates = scene.getActiveMeshCandidates()
    for (let i = 0; i < candidates.length; i++) {
      const m = candidates.data[i]
      if (m.material !== material || !m.isVisible || !m.isEnabled()) continue
      // All authored road receiver batches are frozen. New, animated or
      // always-selected receivers conservatively keep the capture.
      if (!m.isWorldMatrixFrozen || m.alwaysSelectAsActiveMesh || m.hasInstances || m.hasThinInstances)
        return true
      const b = m.getBoundingInfo().boundingBox
      // The asphalt fragment shader multiplies the reflected sample by
      // 1-smoothstep(39,112,d), identically zero beyond 112 metres.
      if (receiverWithin(eye, b.minimumWorld, b.maximumWorld, 112) &&
        this.box(b.minimumWorld, b.maximumWorld)) return true
    }
    return false
  }
}

/** Remove only unused work, not image data. A newly visible receiver always
 * gets a fresh pass in that same frame, never an old capture after a camera
 * turn, scene change or re-entry. Preserve the normal configured cadence. */
export function scheduleCapture(scene: Scene, target: RenderTargetTexture, needed: boolean) {
  const targets = scene.customRenderTargets, at = targets.indexOf(target)
  if (needed && at < 0) {
    target.resetRefreshCounter()
    targets.push(target)
  } else if (!needed && at >= 0) targets.splice(at, 1)
}
