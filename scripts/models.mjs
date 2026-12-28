import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import assert from 'node:assert/strict'
const shapes = ['coupe', 'hatch', 'fastback', 'sedan', 'suv', 'gt', 'sport', 'yarix', 'volf', 'verto', 'kaddy']
const requested = process.argv.slice(2)
const pick = requested.length ? requested : shapes
assert.ok(
  pick.every((s) => shapes.includes(s)),
  'Use shape keys from shared/catalog.ts',
)
const path = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
const blender = process.env.BLENDER_BIN || (existsSync(path) ? path : 'blender')
const folder = mkdtempSync(join(tmpdir(), 'nightshift-models-'))
const target = resolve('assets', 'models')
mkdirSync(target, { recursive: true })
const log = execFileSync(
  blender,
  [
    '--background',
    '--factory-startup',
    '--python-exit-code',
    '1',
    '--python',
    resolve('tools', 'vehicles', 'export.py'),
    '--',
    folder,
    ...pick,
  ],
  { encoding: 'utf8', windowsHide: true },
)
console.log(
  log
    .split('\n')
    .filter((x) => x.startsWith('NIGHTSHIFT'))
    .join('\n'),
)
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
for (const shape of pick) pack(shape)

function pad(n) {
  return (4 - (n % 4)) % 4
}
function header(...numbers) {
  const b = Buffer.alloc(numbers.length * 4)
  numbers.forEach((v, i) => b.writeUInt32LE(v, i * 4))
  return b
}
// Poles and thin bevels can collapse when their coordinates round to the
// same grid line. Cull exactly zero-area faces before ordering the index buffer.
function surfaceIndices(indices, points) {
  let count = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i],
      b = 3 * indices[i + 1],
      c = 3 * indices[i + 2]
    const x = points[b] - points[a],
      y = points[b + 1] - points[a + 1],
      z = points[b + 2] - points[a + 2]
    const u = points[c] - points[a],
      v = points[c + 1] - points[a + 1],
      w = points[c + 2] - points[a + 2]
    if (x * v === y * u && z * v === y * w && x * w === z * u) continue
    for (let j = 0; j < 3; j++) indices[count++] = indices[i + j]
  }
  assert.ok(count > 0)
  return indices.subarray(0, count)
}

// Key edges by the actual positions sent to the GPU. A vent may add
// internal edges, but no replacement may lose an edge of the stock hem.
function boundary(packed, stride, indices) {
  const point = (i) => packed.toString('hex', i * stride, i * stride + 6)
  const edges = new Map()
  for (let i = 0; i < indices.length; i += 3) {
    const corners = [point(indices[i]), point(indices[i + 1]), point(indices[i + 2])]
    for (let j = 0; j < 3; j++) {
      const a = corners[j], b = corners[(j + 1) % 3]
      const key = a < b ? a + b : b + a
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
  }
  return new Set([...edges].filter(([, count]) => count === 1).map(([key]) => key))
}

// Each material owns an indexed triangle mesh with position + normal. Keep the
// GLB self-contained, using the standard quantization and meshopt extensions.
function pack(shape) {
  const raw = readFileSync(join(folder, shape + '.glb'))
  const jsonEnd = 20 + raw.readUInt32LE(12)
  const gltf = JSON.parse(raw.subarray(20, jsonEnd).toString())
  const bin = raw.subarray(jsonEnd + 8)
  const chunks = []
  let compressed = 0,
    plain = 0,
    triangles = 0
  const meshopt = 'EXT_meshopt_compression'
  gltf.extensionsRequired = gltf.extensionsUsed = [meshopt, 'KHR_mesh_quantization']
  gltf.asset.generator = 'NIGHTSHIFT / Blender and meshoptimizer'
  gltf.asset.extras = { profile: shape, format: 1 }
  for (const node of gltf.nodes) {
    assert.deepEqual(Object.keys(node).sort(), ['mesh', 'name'])
    node.scale = [3, 3, 3]
  }
  // Blender can share one index accessor across meshes with identical topology.
  // Read from the original table while assembling independent packed layouts.
  const source = gltf.accessors
  gltf.accessors = []
  const views = []
  const bonnets = new Map()
  const fitted = ['yarix', 'volf', 'verto', 'kaddy', 'coupe', 'gt', 'sport', 'sedan'].includes(shape)
  const faceCount = gltf.meshes.reduce((sum, m) => sum + source[m.primitives[0].indices].count / 3, 0)
  const retention = Math.max(.72, Math.min(.8, 74000 / faceCount))
  for (const mesh of gltf.meshes) {
    assert.equal(mesh.primitives.length, 1)
    const prim = mesh.primitives[0]
    const pos = { ...source[prim.attributes.POSITION] }
    const normal = { ...source[prim.attributes.NORMAL] }
    const contact = source[prim.attributes._CONTACT]
    const stride = contact ? 16 : 12
    if (contact) {
      assert.equal(contact.count, pos.count)
      assert.equal(contact.componentType, 5126)
      assert.equal(contact.type, 'SCALAR')
    }
    const ix = { ...source[prim.indices] }
    prim.attributes.POSITION = gltf.accessors.push(pos) - 1
    prim.attributes.NORMAL = gltf.accessors.push(normal) - 1
    prim.indices = gltf.accessors.push(ix) - 1
    assert.equal(pos.count, normal.count)
    assert.equal(ix.componentType, 5123)
    const data = (a) => gltf.bufferViews[a.bufferView]
    const offset = (a) => (data(a).byteOffset ?? 0) + (a.byteOffset ?? 0)
    const points = new Int16Array(3 * pos.count)
    // Test unscaled metres before quantization. A die extrapolated past a
    // folded corner can otherwise wrap in Int16 and leave a long spike.
    const limits = shape === 'sedan' ? [1.2, 1.58, 2.5] :
      ['gt', 'coupe', 'sport'].includes(shape) ? [1.2, 1.5, 2.5] : [3, 3, 3]
    for (let i = 0; i < points.length; i++) {
      const value = bin.readFloatLE(offset(pos) + 4 * i)
      if (!(Math.abs(value) <= limits[i % 3]))
        throw new Error(`${shape}/${mesh.name}: vertex ${Math.floor(i / 3)} outside body envelope (${value} m)`)
      points[i] = Math.round((value * 32767) / 3)
    }
    const input = new Uint32Array(ix.count)
    for (let i = 0; i < ix.count; i++) input[i] = bin.readUInt16LE(offset(ix) + 2 * i)
    let indices = surfaceIndices(input, points)
    // Coalesce redundant interior samples before packing. Preserve the exact
    // split boundaries of panel gaps, windows, emitters and option mounts.
    if (indices.length > 360 && !/^(tint|plate|frontplate|lamp|tail|reverse|turnL|turnR|opticglass)$/.test(mesh.name)) {
      const vectors = new Float32Array(normal.count * 3)
      for (let i = 0; i < vectors.length; i++) vectors[i] = bin.readFloatLE(offset(normal) + 4*i)
      // Keep the vertical edge of each arch exact. Short triangles at
      // the junction of the lip and the flank must not collapse sideways.
      let locked = null
      if (mesh.name === 'paint') {
        locked = new Uint8Array(pos.count)
        for (let i = 0; i < pos.count; i++) {
          const x = Math.abs(points[3*i])*3/32767, y = points[3*i+1]*3/32767
          const dz = Math.abs(Math.abs(points[3*i+2])*3/32767 - 1.34)
          if (x > .74 && y < .68 && dz > .35 && dz < .47) locked[i] = 1
        }
      }
      const [reduced] = MeshoptSimplifier.simplifyWithAttributes(
        Uint32Array.from(indices), Float32Array.from(points, n => n * 3 / 32767), 3, vectors, 3,
        [.014, .014, .014], locked, Math.floor(indices.length * retention / 3) * 3, .00034,
        ['LockBorder','ErrorAbsolute','PreserveFolds'])
      indices = surfaceIndices(reduced, points)
    }
    ix.count = indices.length
    const [map, len] = MeshoptEncoder.reorderMesh(indices, true, true)
    const packed = Buffer.alloc(len * stride)
    const max = [-32768, -32768, -32768],
      min = [32767, 32767, 32767]
    for (let v = 0; v < pos.count; v++) {
      if (v >= map.length || map[v] >= len) continue
      const dst = map[v] * stride
      if (contact) {
        const value = bin.readFloatLE(offset(contact) + v * (data(contact).byteStride ?? 4))
        assert.ok(value >= 0 && value <= 1)
        packed.writeUInt8(Math.round(255 * value), dst + 12)
      }
      for (let j = 0; j < 3; j++) {
        const src = (3 * v + j) * 4
        const value = points[3 * v + j]
        const n = Math.round(bin.readFloatLE(offset(normal) + src) * 127)
        max[j] = Math.max(max[j], value)
        min[j] = Math.min(min[j], value)
        packed.writeInt16LE(value, dst + 2 * j)
        packed.writeInt8(n, dst + 8 + j)
      }
    }
    if (fitted && /^(hood\d+__)?hood$/.test(mesh.name))
      bonnets.set(mesh.name, boundary(packed, stride, indices))
    const add = (buffer, count, stride, mode) => {
      const bytes = MeshoptEncoder.encodeGltfBuffer(buffer, count, stride, mode, 0)
      const ext = {
        buffer: 0,
        byteOffset: compressed,
        byteLength: bytes.length,
        byteStride: stride,
        count,
        mode,
      }
      const vertex = mode === 'ATTRIBUTES'
      const view = {
        buffer: 1,
        byteOffset: plain,
        byteLength: count * stride,
        target: vertex ? 34962 : 34963,
        extensions: { [meshopt]: ext },
      }
      if (vertex) view.byteStride = stride
      views.push(view)
      chunks.push(bytes, Buffer.alloc(pad(bytes.length)))
      plain += count * stride + pad(count * stride)
      compressed += bytes.length + pad(bytes.length)
      return views.length - 1
    }
    const bufferView = add(packed, len, stride, 'ATTRIBUTES')
    if (contact) {
      // Keep vertex attributes four-byte aligned. Meshopt compresses the
      // padding, and unshaded models keep their existing 12-byte layout.
      prim.attributes._CONTACT = gltf.accessors.push({
        bufferView, count: len, type: 'SCALAR', componentType: 5121, normalized: true, byteOffset: 12,
      }) - 1
    }
    Object.assign(pos, {
      bufferView,
      count: len,
      componentType: 5122,
      normalized: true,
      min,
      max,
      byteOffset: 0,
    })
    Object.assign(normal, { bufferView, count: len, componentType: 5120, normalized: true, byteOffset: 8 })
    ix.bufferView = add(Buffer.from(Uint16Array.from(indices).buffer), ix.count, 2, 'TRIANGLES')
    ix.byteOffset = 0
    triangles += ix.count / 3
  }
  if (fitted) {
    const factory = bonnets.get('hood')
    assert.ok(factory?.size, 'Missing factory bonnet')
    for (let i = 2; i <= 7; i++) {
      const option = bonnets.get('hood' + i + '__hood')
      for (const edge of factory)
        assert.ok(option?.has(edge), 'Bonnet ' + i + ' lost factory seam ' + edge)
    }
    console.log(shape + ': ' + factory.size + ' identical perimeter edges on all replacement bonnets')
  }
  gltf.bufferViews = views
  gltf.buffers = [
    { byteLength: compressed },
    { byteLength: plain, extensions: { [meshopt]: { fallback: true } } },
  ]
  const rawJson = Buffer.from(JSON.stringify(gltf))
  const json = Buffer.concat([rawJson, Buffer.alloc(pad(rawJson.length), 32)])
  // Match decodeShell's limits before replacing a working, packed asset.
  assert.ok(gltf.nodes.length <= 128, shape + ': more than 128 part groups')
  assert.ok(json.length < 160000, shape + ': vehicle GLB header exceeds the runtime limit')
  const glb = Buffer.concat([
    header(0x46546c67, 2, 28 + json.length + compressed, json.length, 0x4e4f534a),
    json,
    header(compressed, 0x004e4942),
    ...chunks,
  ])
  writeFileSync(join(target, shape + '.glb'), glb)
  console.log(shape, triangles + ' triangles', raw.length + ' -> ' + glb.length + ' bytes')
}
