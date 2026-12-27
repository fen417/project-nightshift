import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import type { VehicleAsset } from './glb'

type Part = VehicleAsset[number]
type Buffers = Pick<Part, 'positions' | 'normals' | 'indices' | 'contact'>
const cache = new WeakMap<Float32Array, Map<number, Buffers>>()
export const raceMeshReady = MeshoptSimplifier.ready.catch(() => undefined)

// Preserve the original shell's boundaries and split normals. Only the
// static opponent skin is optimized: all authored tuning, livery projection,
// lamps, registration plates and the driver's own car keep their source data.
export function raceMesh(g: Part, high: boolean): Buffers {
  if (
    !MeshoptSimplifier.supported ||
    g.indices.length < 180 ||
    g.name.includes('__') ||
    'uvs' in g ||
    /(?:decal|vinyl|plate|tint|glass|lamp|light|optic|lens)/i.test(g.name)
  )
    return g
  const error = high ? 0.001 : 0.004
  let variants = cache.get(g.positions)
  if (!variants) cache.set(g.positions, (variants = new Map()))
  const prior = variants.get(error)
  if (prior) return prior
  try {
    const [indices] = MeshoptSimplifier.simplifyWithAttributes(
      Uint32Array.from(g.indices),
      g.positions,
      3,
      g.normals,
      3,
      [0.2, 0.2, 0.2],
      null,
      Math.floor((g.indices.length * 0.18) / 3) * 3,
      error,
      ['LockBorder', 'ErrorAbsolute', 'PreserveFolds'],
    )
    if (indices.length >= g.indices.length || !indices.length) {
      variants.set(error, {
        positions: g.positions,
        normals: g.normals,
        indices: g.indices,
        contact: g.contact,
      })
      return g
    }
    const [remap, count] = MeshoptSimplifier.compactMesh(indices)
    const positions = new Float32Array(count * 3),
      normals = new Float32Array(count * 3)
    const contact = g.contact && new Uint8Array(count)
    for (let i = 0; i < remap.length; i++) {
      const j = remap[i]
      if (j >= count) continue
      if (contact && g.contact) contact[j] = g.contact[i]
      positions.set(g.positions.subarray(i * 3, i * 3 + 3), j * 3)
      normals.set(g.normals.subarray(i * 3, i * 3 + 3), j * 3)
    }
    const result = {
      positions,
      normals,
      contact,
      indices: count <= 65535 ? Uint16Array.from(indices) : indices,
    }
    variants.set(error, result)
    return result
  } catch {
    return g
  }
}
