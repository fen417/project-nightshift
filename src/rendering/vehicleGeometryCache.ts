import { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Geometry } from '@babylonjs/core/Meshes/geometry'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Scene } from '@babylonjs/core/scene'
import type { Batch } from './geometry'

// Only immutable vertex/index buffers are shared. Every car keeps its own
// Mesh, transforms, material uniforms, visibility, network identity and
// reflection membership. No hidden source mesh and no retained GPU geometry
// after the final real owner is disposed. A bounded weak lookup avoids stale
// keys after a workshop edit or repeat session.
const lookup = new WeakMap<Scene, Map<string, WeakRef<Geometry>>>()
const limit = 768

export function immutableVehicleMesh(
  scene: Scene,
  key: string,
  name: string,
  material: Material,
  build: () => Batch,
) {
  // Older WebGL2 browsers can render the original geometry without WeakRef.
  if (typeof WeakRef === 'undefined') return build().mesh(name, scene, material)
  let cache = lookup.get(scene)
  if (!cache) {
    cache = new Map()
    lookup.set(scene, cache)
  }
  const geometry = cache.get(key)?.deref()
  if (geometry && !geometry.isDisposed()) {
    // applyToMesh installs a distinct owner while reusing all GPU/CPU buffers.
    const mesh = new Mesh(name, scene)
    geometry.applyToMesh(mesh)
    mesh.material = material
    mesh.isPickable = mesh.hasVertexAlpha = false
    cache.delete(key)
    cache.set(key, new WeakRef(geometry))
    return mesh
  }
  const mesh = build().mesh(name, scene, material)
  if (mesh.geometry) {
    cache.delete(key)
    cache.set(key, new WeakRef(mesh.geometry))
    if (cache.size > limit) cache.delete(cache.keys().next().value!)
  }
  return mesh
}
