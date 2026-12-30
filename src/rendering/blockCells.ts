import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Plane } from '@babylonjs/core/Maths/math.plane'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { DataBuffer } from '@babylonjs/core/Buffers/dataBuffer'
import { FromHalfFloat } from '@babylonjs/core/Misc/halfFloat'
import { intersectsCapture } from './captureVisibility'

// Static street batches use at most two triangles per four vertices.
// Reuse one staging area across the whole city, including the depth range.
const maxIndices = (65536 * 6) / 4
const cellSize = 16

type Cell = {
  min: Vector3
  max: Vector3
  visible: boolean
  permanent: boolean
  moving: boolean
  opaque: boolean
  hasSolid: boolean
}
type Span = { start: number; end: number; cell: Cell; solid: boolean }

// A 128 m street batch can straddle both sides of the camera. Retain one
// colour draw in authored order, with a smaller depth-only range after it.
// Babylon's full CPU index array stays authoritative for lamp hits and resets.
export class BlockCells {
  private cells: Cell[] = []
  private spans: Span[] = []
  private lastBuffer?: DataBuffer
  private count = 0
  private depth = 0
  private constructor(readonly revision: number) {}

  static stagingBuffer() {
    return new Uint16Array(maxIndices * 2)
  }

  static build(mesh: Mesh) {
    const indices = mesh.getIndices()
    if (
      !(indices instanceof Uint16Array) ||
      indices.length < 768 ||
      indices.length > maxIndices ||
      indices.length % 3
    )
      return
    if (!mesh.getWorldMatrix().isIdentity() || mesh.hasInstances || mesh.hasThinInstances) return
    const p = mesh.getVerticesData('position')
    const colors = mesh.getVertexBuffer('color')?.getData()
    if (!p || !(colors instanceof Uint16Array) || colors.length !== mesh.getTotalVertices() * 4) return
    const group = new BlockCells(mesh.metadata?.shadowRevision ?? 0)
    const cells = new Map<number, Cell>()
    // Some boxes omit their base. Read the actual triangles in the batch.
    // The midpoint only selects a cell, its bounds include every vertex.
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2]
      const f = colors[a * 4 + 3],
        tag = FromHalfFloat(f)
      if (colors[b * 4 + 3] !== f || colors[c * 4 + 3] !== f) return
      const x0 = Math.min(p[a * 3], p[b * 3], p[c * 3]),
        x1 = Math.max(p[a * 3], p[b * 3], p[c * 3])
      const z0 = Math.min(p[a * 3 + 2], p[b * 3 + 2], p[c * 3 + 2]),
        z1 = Math.max(p[a * 3 + 2], p[b * 3 + 2], p[c * 3 + 2])
      const y0 = Math.min(p[a * 3 + 1], p[b * 3 + 1], p[c * 3 + 1]),
        y1 = Math.max(p[a * 3 + 1], p[b * 3 + 1], p[c * 3 + 1])
      // Mirror the exceptions before the streetRange test in streetLight.
      // Leave rotating props, lifts and special encoded surfaces untouched.
      const permanent = tag >= 24.5 || (tag > 6 && tag < 7.5)
      const moving = (tag > 17.5 && tag < 21.5) || (tag >= 55.5 && tag < 56.5) || tag >= 101.5
      const x = Math.floor((x0 + x1) / (2 * cellSize)),
        z = Math.floor((z0 + z1) / (2 * cellSize))
      const key = moving ? Infinity : (x * 4096 + z) * 2 + Number(permanent)
      let cell = cells.get(key)
      if (!cell) {
        cell = {
          min: new Vector3(x0, y0, z0),
          max: new Vector3(x1, y1, z1),
          visible: true,
          permanent,
          moving,
          opaque: false,
          hasSolid: false,
        }
        group.cells.push(cell)
        cells.set(key, cell)
      } else {
        cell.min.minimizeInPlaceFromFloats(x0, y0, z0)
        cell.max.maximizeInPlaceFromFloats(x1, y1, z1)
      }
      // Tiny trim is still drawn in colour. It rarely covers anything
      // expensive enough to justify a second vertex transform.
      const k = tag % 32
      const solid =
        !moving &&
        tag < 64 &&
        (k <= 2 || (k >= 10 && k <= 16) || k === 22 || k === 23) &&
        Number.isInteger(k) &&
        Math.max(x1 - x0, z1 - z0, y1 - y0) >= 2
      cell.hasSolid ||= solid
      const last = group.spans[group.spans.length - 1]
      if (last?.cell === cell && last.solid === solid) last.end += 3
      else group.spans.push({ start: i, end: i + 3, cell, solid })
    }
    return group
  }

  update(mesh: Mesh, planes: readonly Plane[], eye: Vector3, range: number, scratch: Uint16Array) {
    const buffer = mesh.geometry?.getIndexBuffer()
    const indices = mesh.getIndices()
    if (!buffer || !(indices instanceof Uint16Array)) return
    let changed = this.lastBuffer !== buffer
    const reach = range + 0.5,
      solidRange2 = (range * 0.75) ** 2
    for (const c of this.cells) {
      const { min, max } = c
      const dx = Math.max(min.x - eye.x, 0, eye.x - max.x)
      const dz = Math.max(min.z - eye.z, 0, eye.z - max.z)
      const visible =
        c.moving ||
        ((c.permanent || dx * dx + dz * dz <= reach * reach) && intersectsCapture(planes, min, max, 0.5))
      // Street fade starts at .76 of the range. A single corner in the
      // dissolve band excludes the entire cell from the opaque pass.
      const farX = Math.max(eye.x - min.x, max.x - eye.x),
        farZ = Math.max(eye.z - min.z, max.z - eye.z)
      const opaque = visible && c.hasSolid && (c.permanent || farX * farX + farZ * farZ < solidRange2)
      if (c.visible !== visible || c.opaque !== opaque) {
        c.visible = visible
        c.opaque = opaque
        changed = true
      }
    }
    if (changed) {
      let n = 0
      for (const span of this.spans)
        if (span.cell.visible) for (let j = span.start; j < span.end; j++) scratch[n++] = indices[j]
      this.count = n
      for (const span of this.spans)
        if (span.cell.opaque && span.solid)
          for (let j = span.start; j < span.end; j++) scratch[n++] = indices[j]
      this.depth = n - this.count
      if (n) mesh.getEngine().updateDynamicIndexBuffer(buffer, scratch.subarray(0, n), 0)
      this.lastBuffer = buffer
    }
    mesh.subMeshes[0].indexCount = this.count
    return this.depth
  }

  restore(mesh: Mesh) {
    if (!this.lastBuffer) return
    const buffer = mesh.geometry?.getIndexBuffer(),
      indices = mesh.getIndices()
    if (buffer && indices && mesh.subMeshes.length === 1) {
      mesh.getEngine().updateDynamicIndexBuffer(buffer, indices, 0)
      mesh.subMeshes[0].indexCount = indices.length
    }
    this.lastBuffer = undefined
  }
}
