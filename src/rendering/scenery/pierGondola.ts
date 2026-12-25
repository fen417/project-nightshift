import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Batch, type Point } from '../geometry'
import { duct, visible } from './kit'

// One source mesh is instanced for all 24 moving cars. Switching its packed
// buffers retains the independent level cabins and the existing ride motor.
function capsule(fine: boolean) {
  const b = new Batch(),
    shell = 0xb95c59,
    ivory = 0xffd3aa,
    iron = 0x3e4b53
  const p = (j: number, y: number, s: number): Point => {
    const rim = [
      [-1.52, -1.73],
      [1.52, -1.73],
      [1.99, -1.23],
      [1.99, 1.23],
      [1.52, 1.73],
      [-1.52, 1.73],
      [-1.99, 1.23],
      [-1.99, -1.23],
    ]
    const [x, z] = rim[j % 8]
    return [x * s, y, z * s]
  }
  for (let j = 0; j < 8; j++) {
    const face = (y: number, s: number, h: number, v: number, c: number, k = 0) =>
      b.quad(p(j, y, s), p(j + 1, y, s), p(j + 1, h, v), p(j, h, v), c, k)
    face(-3.72, 0.74, -3.52, 0.95, iron)
    face(-3.52, 0.95, -2.83, 1, shell)
    face(-2.83, 1, -2.72, 1.02, ivory, 2)
    face(-2.72, 1.02, -2.61, 1, shell)
    // Glazing on the corner facets and two broad panes, with the boarding
    // side shielded by midrails to reveal the seat backs and cushion.
    if (j !== 2 && j !== 6) face(-2.61, 0.985, -1.46, 0.95, 0x705c68, 20)
    b.beam(p(j, -2.67, 1), p(j, -1.36, 0.966), 0.056, iron)
    face(-1.45, 0.97, -1.29, 1.025, iron)
    face(-1.29, 1.025, -1.15, 1.01, shell)
    face(-1.15, 1.01, -1.005, 0.73, 0xc48d7e)
    b.quad(p(j, -1.005, 0.73), p(j + 1, -1.005, 0.73), [0, -0.99, 0], [0, -0.99, 0], 0xb37e72)
    b.quad(p(j + 1, -3.72, 0.74), p(j, -3.72, 0.74), [0, -3.72, 0], [0, -3.72, 0], iron)
  }
  for (const side of [-1, 1]) {
    b.box([side * 1.02, -2.69, 0], 0.6, 0.21, 2.38, 0x76515d)
    b.box([side * 1.29, -2.36, 0], 0.14, 0.67, 2.35, 0x76515d)
    for (const z of [-1, 1]) {
      b.beam([side * 1.12, -1.01, z * 0.93], [0, -0.022, z * 1.62], 0.112, ivory)
      b.box([side * 1.86, -2.1, z * 0.61], 0.078, 0.93, 0.072, iron)
    }
    b.box([side * 1.88, -1.84, 0], 0.078, 0.09, 2.44, 0xc39a74)
    b.box([0, -1.23, side * 1.66], 2.42, 0.085, 0.09, 0xffb586, 2)
  }
  duct(b, [0, -0.04, -1.77], [0, -0.04, 1.77], 0.18, iron, 8)
  if(fine){
    // Rounded pivot-end caps, boarding latches and roof lightning bond.
    // All hardware rides the same shared animated capsule geometry.
    for(const side of [-1,1]){
      duct(b,[0,-.04,side*1.77],[0,-.04,side*1.9],.27,iron,8)
      b.box([0,-.04,side*1.905],.25,.25,.048,0xb09876)
      b.box([side*1.925,-2.15,.17],.067,.38,.081,iron)
      b.box([side*1.91,-2.17,-.2],.084,.09,.42,0xb6a08a)
      for(const z of [-.86,.86])
        b.beam([side*.41,-1.005,z],[side*.9,-1.09,z],.043,iron)
    }
    b.box([0,-.95,0],.45,.095,1.3,iron)
  }
  return visible(b)
}
export function gondolaFinish(mesh: Mesh) {
  let close = 0
  let base: VertexData | undefined
  return (next: number) => {
    if (next === close) return
    if (next) {
      base ??= VertexData.ExtractFromMesh(mesh, true, true)
      const batch = capsule(next>1),
        data = new VertexData()
      data.positions = new Float32Array(batch.pos)
      data.normals = new Float32Array(batch.norm)
      data.colors = new Float32Array(batch.col)
      data.uvs = new Float32Array(batch.uv)
      data.indices = new Uint16Array(batch.idx)
      data.applyToMesh(mesh)
    } else base!.applyToMesh(mesh)
    close = next
  }
}
