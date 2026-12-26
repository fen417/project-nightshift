import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Chunk } from './detailPack'
export function preciseMesh(c: Chunk, reach: number, name: string, scene: Scene, material: Material) {
  const data = new VertexData(),
    mesh = new Mesh(name, scene)
  // Do not keep an entire evicted CPU tile alive via Babylon's restoration copies.
  data.positions = c.pos.slice()
  data.uvs = c.uv.slice()
  data.indices = c.idx.slice()
  // Preserve world positions and metre UVs. Keep the radius out of
  // the material tag. SNORM8 carries the exact integer radius minus 151.
  const normals = c.norm.slice()
  if (reach < 24 || reach > 278) throw Error('district radius outside packed range')
  let moving = false
  for (let i = 3; i < normals.length; i += 4) {
    normals[i] = reach - 151
    if (c.col[i] === 230 || c.col[i] === 231) moving = true
  }
  mesh.metadata = { moving }
  data.applyToMesh(mesh)
  mesh.setVerticesBuffer(
    new VertexBuffer(scene.getEngine(), c.col.slice(), VertexBuffer.ColorKind, {
      stride: 4,
      size: 4,
      type: VertexBuffer.UNSIGNED_BYTE,
    }),
  )
  mesh.setVerticesBuffer(
    new VertexBuffer(scene.getEngine(), normals, VertexBuffer.NormalKind, {
      stride: 4,
      size: 4,
      type: VertexBuffer.BYTE,
      normalized: true,
    }),
  )
  mesh.material = material
  mesh.isPickable = false
  mesh.hasVertexAlpha = false
  return mesh
}
