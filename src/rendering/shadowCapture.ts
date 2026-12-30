import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Vector4 } from '@babylonjs/core/Maths/math.vector'

// Project static casters once, including tall roofs outside the ground tile.
export const shadowSlopeX = 0.53, shadowSlopeZ = -0.33
export function streetFootprint(positions: ArrayLike<number>, colors: ArrayLike<number>) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
  for (let p = 0, a = 3; p < positions.length; p += 3, a += 4) {
    if (!castsStreetShadow(colors[a])) continue
    const y = positions[p + 1]
    const x = positions[p] - y * shadowSlopeX, z = positions[p + 2] - y * shadowSlopeZ
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minZ = Math.min(minZ, z)
    maxZ = Math.max(maxZ, z)
  }
  return { minX, minZ, maxX, maxZ }
}

/** The street caster shader clips discarded vertices outside its volume.
 * Preserve every mixed triangle exactly; skip only triangles for which all
 * three vertices are clipped to the same homogeneous point. */
export function castsStreetShadow(tag: number) {
  const k = tag - 32 * Math.floor(tag / 32)
  return k < 1.5 || (k > 10.5 && k < 14.5) || (k > 21.5 && k < 24.5)
}
export function compactStreetCaster(positions: ArrayLike<number>, colors: ArrayLike<number>, indices: ArrayLike<number>) {
  const vertices = positions.length / 3
  if (!Number.isInteger(vertices) || colors.length !== 4 * vertices || indices.length % 3) return
  const keep = new Uint8Array(vertices)
  for (let i = 0; i < vertices; i++) {
    const tag = colors[i*4+3]
    if (!Number.isFinite(tag)) return
    keep[i] = +castsStreetShadow(tag)
  }
  let count = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i+1], c = indices[i+2]
    if (a < 0 || a >= vertices || b < 0 || b >= vertices || c < 0 || c >= vertices) return
    if (keep[a] || keep[b] || keep[c]) count += 3
  }
  // No duplicate GPU allocation for a negligible saving.
  if (count >= indices.length * .75) return
  const map = new Int32Array(vertices).fill(-1)
  const selected: number[] = []
  let n = 0
  for (let i = 0; i < indices.length; i += 3) {
    if (!keep[indices[i]] && !keep[indices[i+1]] && !keep[indices[i+2]]) continue
    for (let j = i; j < i+3; j++) {
      const k = indices[j]
      if (map[k] === -1) { map[k] = n++; selected.push(k) }
    }
  }
  const pos = new Float32Array(n*3), col = new Float32Array(n*4)
  const idx = n < 65536 ? new Uint16Array(count) : new Uint32Array(count)
  for (let k = 0; k < n; k++) {
    const i = selected[k]
    pos[k*3]=positions[i*3];pos[k*3+1]=positions[i*3+1];pos[k*3+2]=positions[i*3+2]
    // Only the alpha component is used by the caster program.
    col[k*4+3] = colors[i*4+3]
  }
  let cursor = 0
  for (let i = 0; i < indices.length; i += 3) {
    if (!keep[indices[i]] && !keep[indices[i+1]] && !keep[indices[i+2]]) continue
    for (let j = i; j < i+3; j++) idx[cursor++] = map[indices[j]]
  }
  return {positions: pos, colors: col, indices: idx, bytes:pos.byteLength+col.byteLength+idx.byteLength}
}

/** Exact, collision-free comparison: no tolerance on texel origin, caster
 * world matrices, geometry or visibility. Unrecognised/animated resources
 * cannot opt into reuse. Arrays are reused rather than allocated per frame. */
export class CaptureSignature {
  private refs: unknown[] = []
  private values: number[] = []
  private nextRefs: unknown[] = []
  private nextValues: number[] = []
  begin() { this.nextRefs.length = this.nextValues.length = 0 }
  ref(value: unknown) { this.nextRefs.push(value) }
  value(value: number) { this.nextValues.push(value) }
  end(volatile = false) {
    const changed = volatile || this.refs.length !== this.nextRefs.length ||
      this.values.length !== this.nextValues.length ||
      this.refs.some((v,i) => v !== this.nextRefs[i]) ||
      this.values.some((v,i) => v !== this.nextValues[i])
    const refs = this.refs, values = this.values
    this.refs = this.nextRefs; this.nextRefs = refs
    this.values = this.nextValues; this.nextValues = values
    return changed
  }
}

export class HeightCaptureSignature {
  private readonly signature = new CaptureSignature()
  changed(origin: Vector4, casters: readonly AbstractMesh[], mount?: Vector4) {
    const s = this.signature
    s.begin()
    s.value(origin.x); s.value(origin.y); s.value(origin.z); s.value(origin.w)
    if (mount) { s.value(mount.x); s.value(mount.y); s.value(mount.z); s.value(mount.w) }
    let volatile = false
    for (const mesh of casters) {
      s.ref(mesh)
      s.value(+mesh.isEnabled()); s.value(+mesh.isVisible)
      if (!(mesh instanceof Mesh) ||
        !['block','height caster','panels','coachwork'].includes(mesh.name) ||
        mesh.hasInstances || mesh.hasThinInstances || mesh.skeleton || mesh.morphTargetManager) {
        volatile = true
        continue
      }
      const position = mesh.getVertexBuffer('position'), color = mesh.getVertexBuffer('color')
      if (!position || position.isUpdatable() || color?.isUpdatable()) volatile = true
      s.ref(mesh.geometry); s.ref(position); s.ref(color); s.ref(mesh.geometry?.getIndexBuffer())
      s.value(mesh.getTotalIndices())
      s.value(mesh.metadata?.shadowRevision ?? 0)
      // The height shader uses the true world matrix, not only the source car
      // pose: suspension and render interpolation matter.
      const matrix = mesh.computeWorldMatrix(!mesh.isWorldMatrixFrozen).m
      for (let i = 0; i < matrix.length; i++) s.value(matrix[i])
    }
    return s.end(volatile)
  }
}
