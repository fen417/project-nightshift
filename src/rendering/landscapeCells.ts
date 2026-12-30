import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Plane } from '@babylonjs/core/Maths/math.plane'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import type { Batch } from './geometry'
import type { StreetVisibility } from './occlusion'
import { intersectsCapture } from './captureVisibility'
import { uploadLiveIndices } from './liveIndices'

type Cell = { min: Vector3; max: Vector3; bit: number }
type Span = { start: number; end: number; bit: number }

// Preserve the original stream radius, tree species, quad order and one
// draw per parent. Only rewrite a contiguous prefix when visibility changes.
class LandscapeCells {
  private cells = new Map<number, Cell>()
  private spans: Span[] = []
  private mask = 0
  constructor(private submit: (spans: Span[], mask: number) => void) {}
  add(x: number, z: number, start: number, end: number) {
    const key = Math.floor(x / 96) * 1024 + Math.floor(z / 96)
    let cell = this.cells.get(key)
    if (!cell) {
      const bit = 1 << this.cells.size
      cell = {
        min: new Vector3(Infinity, Infinity, Infinity),
        max: new Vector3(-Infinity, -Infinity, -Infinity),
        bit,
      }
      this.cells.set(key, cell)
      this.mask |= bit
    }
    const prev = this.spans[this.spans.length - 1]
    if (prev?.bit === cell.bit) prev.end = end
    else this.spans.push({ start, end, bit: cell.bit })
    return cell
  }
  attach(mesh: Mesh) {
    if (this.cells.size < 2 || this.cells.size > 30) return false
    landscapeCells.set(mesh, this)
    return true
  }
  visible(planes: Plane[], pvs?: StreetVisibility) {
    let mask = 0
    for (const cell of this.cells.values()) {
      if (intersectsCapture(planes, cell.min, cell.max, 0.35) && !pvs?.behindRidge(cell, cell.min, cell.max))
        mask |= cell.bit
    }
    if (!mask) return false // zero thin instances would render the prototype
    this.apply(mask)
    return true
  }
  restore() {
    this.apply((1 << this.cells.size) - 1)
  }
  private apply(mask: number) {
    if (this.mask === mask) return
    this.submit(this.spans, mask)
    this.mask = mask
  }
}

export const landscapeCells = new WeakMap<AbstractMesh, LandscapeCells>()

function compact(
  source: Float32Array | Uint16Array,
  out: Float32Array | Uint16Array,
  spans: Span[],
  mask: number,
) {
  let n = 0
  for (const span of spans) {
    if (!(span.bit & mask)) continue
    for (let i = span.start; i < span.end; i++) out[n++] = source[i]
  }
  return n
}

/** Only immutable, unshared quad batches. Moving props and destructible
 * objects retain their own index buffers and never enter this path. */
export function splitLandscape(mesh: Mesh, b: Batch) {
  const original = mesh.getIndices()
  if (!(original instanceof Uint16Array) || original.length < 96 || original.length * 2 !== b.pos.length)
    return
  const live = original.slice()
  const group = new LandscapeCells((spans, mask) =>
    uploadLiveIndices(mesh, live, compact(original, live, spans, mask)),
  )
  for (let i = 0; i < b.pos.length; i += 12) {
    const { min, max } = group.add(
      (b.pos[i] + b.pos[i + 6]) * 0.5,
      (b.pos[i + 2] + b.pos[i + 8]) * 0.5,
      i / 2,
      i / 2 + 6,
    )
    for (let j = i; j < i + 12; j += 3) {
      min.minimizeInPlaceFromFloats(b.pos[j], b.pos[j + 1], b.pos[j + 2])
      max.maximizeInPlaceFromFloats(b.pos[j], b.pos[j + 1], b.pos[j + 2])
    }
  }
  if (group.attach(mesh)) mesh.setIndices(live, null, true)
}

export function pineInstances(mesh: Mesh, matrices: Float32Array) {
  const live = matrices.slice()
  const group = new LandscapeCells((spans, mask) => {
    const count = compact(matrices, live, spans, mask) / 16
    // The mirror can still be drawing the old list. A new matrix buffer
    // avoids waiting for that draw before submitting the next camera.
    mesh.thinInstanceSetBuffer('matrix', live, 16, true)
    mesh.thinInstanceCount = count
  })
  for (let i = 0; i < matrices.length; i += 16) {
    const x = matrices[i + 12],
      y = matrices[i + 13],
      z = matrices[i + 14],
      h = matrices[i + 5]
    // Two orthogonal 0.57 x 1 billboards, rooted at y. Wind and float
    // roundoff are included in the shared 35 cm visibility margin.
    const r = 0.285 * h
    const { min, max } = group.add(x, z, i, i + 16)
    min.minimizeInPlaceFromFloats(x - r, y, z - r)
    max.maximizeInPlaceFromFloats(x + r, y + h, z + r)
  }
  mesh.thinInstanceSetBuffer('matrix', live, 16, true)
  mesh.thinInstanceRefreshBoundingInfo()
  // Keep bounds for the full immutable grove even when an eye uses just
  // one cell. A reduced box could wrongly reject the other camera.
  if (group.attach(mesh)) mesh.doNotSyncBoundingInfo = true
}
