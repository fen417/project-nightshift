import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Chunk } from './detailPack'
export function preciseMesh(c: Chunk, tag: number, name: string, scene: Scene, material: Material) {
  const data = new VertexData(),
    mesh = new Mesh(name, scene)
  // Do not keep an entire evicted CPU tile alive via Babylon's restoration copies.
  data.positions = c.pos.slice()
  data.uvs = c.uv.slice()
  data.indices = c.idx.slice()
  const col = c.col.slice()
  for (let i = 3; i < col.length; i += 4) col[i] += tag
  data.colors = col
  data.applyToMesh(mesh)
  mesh.setVerticesBuffer(
    new VertexBuffer(scene.getEngine(), c.norm.slice(), VertexBuffer.NormalKind, {
      stride: 4,
      size: 3,
      type: VertexBuffer.BYTE,
      normalized: true,
    }),
  )
  mesh.material = material
  mesh.isPickable = false
  mesh.hasVertexAlpha = false
  return mesh
}
