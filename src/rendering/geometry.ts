import { VertexBuffer } from '@babylonjs/core/Buffers/buffer'
import { SurfaceBatch, plus, packedNormals, packedPalette, type Point } from './surfaceBatch'
export { plus, packedNormals, packedPalette, type Point } from './surfaceBatch'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Pose } from '../../shared/roads'
export const RGB = (hex: string | number) => (typeof hex === 'number' ? hex : parseInt(hex.slice(1), 16))
// Small height offsets keep coplanar road markings stable at intersections.
export { roadLayer } from '../../shared/roads'
export const pt = (p: Pose, y: number, x = 0, z = 0): Point => [
  p.x + x * Math.cos(p.yaw) + z * Math.sin(p.yaw),
  y,
  p.z - x * Math.sin(p.yaw) + z * Math.cos(p.yaw),
]
export class Batch extends SurfaceBatch {
  private closed?: number[]
  constructor(trackSolids = false) {
    super()
    if (trackSolids) this.closed = []
  }
  // The offline fixture bake also accepts explicitly marked solids that
  // are wider than a post. No physics work is done while drawing a block.
  box([x, y, z]: Point, w: number, h: number, d: number, color: number, k = 0, yaw = 0, _solid = false) {
    if (this.closed && w > 0 && h > 0 && d > 0 && (k === 0 || k === 1 || k === 11 || k === 13))
      this.closed.push(this.pos.length / 3)
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    const foot = (a: number, b: number): Point => {
      const xx = (w * a) / 2, zz = (d * b) / 2
      return [x + xx * cos + zz * sin, y - h / 2, z - xx * sin + zz * cos]
    }
    const low = [foot(-1, -1), foot(1, -1), foot(1, 1), foot(-1, 1)]
    const high = low.map((p) => plus(p, [0, h, 0]))
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(low[i], low[j], high[j], high[i], color, k, i % 2 ? d : w, h)
    }
    this.quad(low[0], low[1], low[2], low[3], color, k === 1 ? 0 : k)
    this.quad(high[0], high[1], high[2], high[3], color, k === 1 ? 0 : k)
  }
  // Cross both diagonals to account for the two triangles of a curved
  // panel, even if one collapses to a point. Call after bending a quad batch.
  refreshNormals() {
    const v = this.pos
    for (let i = 0; i < v.length; i += 12) {
      const x = v[i + 6] - v[i],
        y = v[i + 7] - v[i + 1],
        z = v[i + 8] - v[i + 2]
      const l = v[i + 9] - v[i + 3],
        m = v[i + 10] - v[i + 4],
        n = v[i + 11] - v[i + 5]
      const nx = y * n - z * m,
        ny = z * l - x * n,
        nz = x * m - y * l
      const len = Math.hypot(nx, ny, nz)
      if (len < 1e-10) continue
      for (let j = i; j < i + 12; j += 3) {
        this.norm[j] = nx / len
        this.norm[j + 1] = ny / len
        this.norm[j + 2] = nz / len
      }
    }
  }
  // Average adjacent panel normals. Keep hard seams by only welding painted faces.
  smoothPanels() {
    const groups = new Map<string, number[]>()
    for (let i = 0; i < this.pos.length / 3; i++) {
      if (this.col[i * 4 + 3] !== 1) continue
      const key = this.pos
        .slice(i * 3, i * 3 + 3)
        .map((v) => v.toFixed(4))
        .join(',')
      const ids = groups.get(key) ?? []
      ids.push(i * 3)
      groups.set(key, ids)
    }
    const original = this.norm.slice()
    for (const ids of groups.values())
      for (const i of ids) {
        let x = 0,
          y = 0,
          z = 0
        for (const j of ids) {
          const dot =
            original[i] * original[j] + original[i + 1] * original[j + 1] + original[i + 2] * original[j + 2]
          if (Math.abs(dot) < 0.62) continue
          x += original[j] * Math.sign(dot)
          y += original[j + 1] * Math.sign(dot)
          z += original[j + 2] * Math.sign(dot)
        }
        const n = Math.hypot(x, y, z) || 1
        this.norm[i] = x / n
        this.norm[i + 1] = y / n
        this.norm[i + 2] = z / n
      }
  }
  mesh(name: string, scene: Scene, mat: Material, packing?: 'static' | 'precise') {
    const data = new VertexData(),
      mesh = new Mesh(name, scene)
    // Babylon keeps a CPU copy for context restoration. Keep the same
    // precision as WebGL and release the expandable arrays after baking.
    data.positions = new Float32Array(this.pos)
    const engine = scene.getEngine()
    const pack = packing && 'webGLVersion' in engine && Number(engine.webGLVersion) >= 2
    if (!pack) data.normals = new Float32Array(this.norm)
    data.indices = this.pos.length / 3 < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx)
    if (!pack || packing === 'precise') data.colors = new Float32Array(this.col)
    data.uvs = new Float32Array(this.uv)
    data.applyToMesh(mesh)
    if (pack) {
      const normals = packedNormals(this.norm)
      // Only mark exact axial faces of closed solids. The packed normal
      // is lossless there and all four vertices have the same plane test.
      // The bottom has outward winding, sides and lid point inwards.
      if (this.closed) for (const start of this.closed) {
        for (let i = start; i < start+24; i += 4) {
          const j = i*3
          const axis = this.norm[j+1] ? 1 : this.norm[j] ? 0 : 2
          if (Math.abs(this.norm[j+axis]) !== 1) continue
          const a = j+axis
          if (this.pos[a] !== this.pos[a+3] || this.pos[a] !== this.pos[a+6] || this.pos[a] !== this.pos[a+9]) continue
          for (let v = i; v < i+4; v++) normals[v*4+3] = i === start+16 ? -64 : -127
        }
      }
      setPackedAttributes(mesh, normals, this.closed ? 4 : 3, packing === 'static' ? packedPalette(this.col) : undefined)
    }
    mesh.material = mat
    mesh.isPickable = false
    mesh.hasVertexAlpha = false
    return mesh
  }
}

function setPackedAttributes(mesh: Mesh, normals: Int8Array, size: number, colors?: Uint16Array) {
  const engine = mesh.getEngine()
  mesh.setVerticesBuffer(
    new VertexBuffer(engine, normals, VertexBuffer.NormalKind, {
      stride: 4,
      size,
      type: VertexBuffer.BYTE,
      normalized: true,
    }),
  )
  if (colors)
    mesh.setVerticesBuffer(
      new VertexBuffer(engine, colors, VertexBuffer.ColorKind, {
        stride: 4,
        size: 4,
        type: VertexBuffer.HALF_FLOAT,
      }),
    )
}

// A complete worker-owned sector. No slices or per-vertex conversion here:
// after transfer Babylon can own these exact arrays for context restoration.
export function packedMesh(
  b: { pos: Float32Array; uv: Float32Array; norm: Int8Array; col: Uint16Array; idx: Uint16Array | Uint32Array },
  name: string, scene: Scene, mat: Material,
) {
  const mesh = new Mesh(name, scene)
  const data = new VertexData()
  data.positions = b.pos
  data.uvs = b.uv
  data.indices = b.idx
  data.applyToMesh(mesh)
  setPackedAttributes(mesh, b.norm, 3, b.col)
  mesh.material = mat
  mesh.isPickable = mesh.hasVertexAlpha = false
  return mesh
}
