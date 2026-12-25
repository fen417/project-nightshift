// Shorten only the GPU submission; Babylon still owns the original capacity
// typed array for context restoration and geometry readers. The existing
// global submesh remains stable (Geometry.updateIndices with a shorter length
// would recreate it). A partial prefix is contiguous and uses original order.
import type { Mesh } from '@babylonjs/core/Meshes/mesh'

export function uploadLiveIndices(mesh: Mesh, indices: Uint16Array, count: number) {
  const buffer = mesh.geometry?.getIndexBuffer()
  if (count > 0) {
    // Mesh is updatable, nonshared geometry. If a backend copied the original
    // CPU array, fall back to the full existing update contract rather than
    // lose import/context-restore correctness.
    if (buffer && mesh.getIndices() === indices) {
      mesh.getEngine().updateDynamicIndexBuffer(buffer, indices.subarray(0, count), 0)
    } else {
      const stored = mesh.getIndices()
      if (stored && stored !== indices) {
        for (let i = 0; i < count; i++) stored[i] = indices[i]
      }
      mesh.updateIndices(indices, 0, true)
    }
  }
  mesh.subMeshes[0].indexCount = count
}

export function writeQuadIndices(indices: Uint16Array, slot: number, offset: number) {
  const k = slot * 4
  indices[offset] = k
  indices[offset + 1] = k + 1
  indices[offset + 2] = k + 2
  indices[offset + 3] = k
  indices[offset + 4] = k + 2
  indices[offset + 5] = k + 3
}

/** Return only physical ring slots whose vertex shader can possibly show
 * something, without reordering transparent draw order. A small conservative
 * float-clock margin keeps expiry-boundary fragments in the original shader. */
export function liveTrailSlots(out: Uint16Array, rgba: Float32Array, count: number, time: number) {
  const t = Math.fround(time)
  const span = Math.min(out.length, count)
  let n = 0
  for (let i = 0; i < span; i++) {
    const k = i * 16
    // Four vertices share their birth/life. Do not remove future slots; replay
    // clocks can seek backwards and the same shader still rejects those.
    if (Math.fround(t - rgba[k]) < rgba[k + 2] + .001) out[n++] = i
  }
  return n
}
