import { MeshoptDecoder } from 'meshoptimizer/decoder'

interface Group {
  name: string
  positions: Float32Array
  normals: Float32Array
  contact?: Uint8Array
  indices: Uint16Array | Uint32Array
}
export type VehicleAsset = Group[]
interface Header {
  asset: { version: string; extras: { profile: string; format: number } }
  nodes: { mesh: number; name: string; scale: number[] }[]
  meshes: {
    name: string
    primitives: { indices: number; attributes: { POSITION: number; NORMAL: number; _CONTACT?: number } }[]
  }[]
  accessors: {
    bufferView: number
    count: number
    componentType: number
    byteOffset: number
    normalized?: boolean
    type: string
  }[]
  bufferViews: {
    extensions: {
      EXT_meshopt_compression: {
        byteOffset: number
        byteLength: number
        byteStride: number
        count: number
        mode: string
      }
    }
  }[]
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Unexpected vehicle GLB layout')
}
// Only the assets produced by scripts/models.mjs use this layout. There is no
// external buffer, scene graph traversal, runtime texture or material loading.
export async function decodeShell(bytes: ArrayBuffer, shape: string): Promise<VehicleAsset> {
  const head = new DataView(bytes)
  check(
    head.getUint32(0, true) === 0x46546c67 &&
      head.getUint32(4, true) === 2 &&
      head.getUint32(8, true) === bytes.byteLength,
  )
  const jsonLength = head.getUint32(12, true)
  check(jsonLength > 0 && jsonLength < 160000 && head.getUint32(16, true) === 0x4e4f534a)
  const json: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)))
  check(json.asset.extras.profile === shape && json.asset.extras.format === 1 && json.nodes.length <= 128)
  const bin = 28 + jsonLength
  check(
    head.getUint32(bin - 4, true) === 0x004e4942 && bin + head.getUint32(bin - 8, true) === bytes.byteLength,
  )
  await MeshoptDecoder.ready
  function decode(ix: number, mode: string, stride: number) {
    const acc = json.accessors[ix],
      ext = json.bufferViews[acc.bufferView].extensions.EXT_meshopt_compression
    check(
      ext.mode === mode &&
        ext.count === acc.count &&
        ext.count > 0 &&
        ext.count < 300000 &&
        ext.byteStride === stride,
    )
    const target = new Uint8Array(stride * ext.count)
    const src = new Uint8Array(bytes, bin + ext.byteOffset, ext.byteLength)
    MeshoptDecoder.decodeGltfBuffer(target, ext.count, stride, src, mode)
    return target
  }
  return json.nodes.map((node) => {
    const mesh = json.meshes[node.mesh]
    const p = mesh.primitives[0]
    const a = json.accessors[p.attributes.POSITION],
      b = json.accessors[p.attributes.NORMAL]
    check(
      a.componentType === 5122 &&
        b.componentType === 5120 &&
        a.count === b.count &&
        b.byteOffset === 8 &&
        a.byteOffset === 0 &&
        a.bufferView === b.bufferView,
    )
    check(node.scale.every((k) => k === 3) && mesh.name === node.name)
    const shade = p.attributes._CONTACT
    const stride = shade === undefined ? 12 : 16
    let contact: Uint8Array | undefined
    if (shade !== undefined) {
      const c = json.accessors[shade]
      check(
        c.componentType === 5121 &&
          c.type === 'SCALAR' &&
          c.normalized &&
          c.bufferView === a.bufferView &&
          c.count === a.count &&
          c.byteOffset === 12,
      )
    }
    const buffer = decode(p.attributes.POSITION, 'ATTRIBUTES', stride)
    if (shade !== undefined) contact = new Uint8Array(a.count)
    const coords = new Int16Array(buffer.buffer),
      normal = new Int8Array(buffer.buffer)
    const positions = new Float32Array(a.count * 3),
      normals = new Float32Array(a.count * 3)
    for (let i = 0; i < a.count; i++) {
      if (contact) contact[i] = buffer[i * stride + 12]
      for (let j = 0; j < 3; j++) {
        positions[i * 3 + j] = (coords[i * (stride / 2) + j] * 3) / 32767
        normals[i * 3 + j] = normal[i * stride + 8 + j] / 127
      }
    }
    const indices = new Uint16Array(decode(p.indices, 'TRIANGLES', 2).buffer)
    check(indices.length % 3 === 0 && indices.every((v) => v < a.count))
    return { name: node.name, positions, normals, indices, contact }
  })
}
