import assert from 'node:assert/strict'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Plane } from '@babylonjs/core/Maths/math.plane'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Scene } from '@babylonjs/core/scene'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Batch, packedMesh, packedNormals, packedPalette } from '../src/rendering/geometry'
import { BlockCells } from '../src/rendering/blockCells'
import { landmarks } from '../src/rendering/landmarks'
import { orbitMotionBase } from '../src/rendering/scenery/orbitMotion'
import { dryAsphalt, namedGraphics } from '../src/graphicsProfile'
import { Weather } from '../shared/weather'
import { RidgeVisibility } from '../src/rendering/ridgeVisibility'
import { Facades, StreetVisibility } from '../src/rendering/occlusion'
import { landscapeCells, pineInstances, splitLandscape } from '../src/rendering/landscapeCells'
import { chaseCabin } from '../src/rendering/chaseCabin'
import { models } from '../shared/catalog'
import { StreetProgramWarmup, surfaceWarmupMs } from '../src/rendering/renderBudget'
import { StreetBatches } from '../src/rendering/scenery/streetBatches'
import { StreetPropIndex } from '../shared/police/contact'
import type { Breakable } from '../shared/police/sites'

const low = namedGraphics(0), clear = new Weather(0)
assert(dryAsphalt(low, clear))
assert(dryAsphalt({ ...low, fxaa: false, speedFov: false, tyreSpray: false }, clear))
for (const mode of [1, 2, 3, 4, 5]) assert(!dryAsphalt(low, new Weather(mode)))
assert(!dryAsphalt(low, { ...clear, mode: 5 }), 'a dry interval must not relink dynamic weather')
assert(!dryAsphalt(low, { ...clear, wet: .01 }))
assert(!dryAsphalt(low, { ...clear, rain: .01 }))
assert(!dryAsphalt({ ...low, base: 1 }, clear))
assert(!dryAsphalt({ ...low, asphalt: 1 }, clear))
assert(!dryAsphalt({ ...low, mirrors: 1 }, clear))
assert(surfaceWarmupMs(low, false, true) > surfaceWarmupMs(low, false))
assert.equal(surfaceWarmupMs(low, true, true), 4000)

const warm = new StreetProgramWarmup(0, 0)
warm.observe(1500, 8)
assert.equal(warm.until, 56_000)
warm.observe(39_533, 13)
assert.equal(warm.until, 64_000)
warm.observe(44_000, 15)
assert.equal(warm.until, 64_000)
warm.observe(66_000, 15)
assert.equal(warm.until, 64_000, 'completed programs do not extend the deadline indefinitely')
const stalled = new StreetProgramWarmup(0, 8)
stalled.observe(23_000, 8)
assert.equal(stalled.until, 48_000, 'no grace for a stalled link')
const slowFirstLink = new StreetProgramWarmup(0, 0)
assert(slowFirstLink.until > 37_386, 'a cold driver can link several programs before reporting any progress')
slowFirstLink.observe(37_386, 8)
assert.equal(slowFirstLink.until, 56_000)
slowFirstLink.observe(37_717, 12)
assert.equal(slowFirstLink.until, 64_000)
assert.equal(new StreetProgramWarmup(0, 0, false).until, 24_000, 'retain the Medium resume budget')
const late = new StreetProgramWarmup(0, 0)
assert(late.until > 25_123)
late.observe(25_123, 5)
assert.equal(late.until, 64_000, 'two initial links in a single poll')
// Observed order when the lens finishes after the car and city programs.
const cold = new StreetProgramWarmup(0, 0)
cold.observe(21_478, 1)
assert.equal(cold.until, 56_000)
cold.observe(27_185, 5)
assert.equal(cold.until, 64_000, 'the final two links can both be late')
cold.observe(49_207, 13)
cold.observe(52_672, 15)
assert.equal(cold.until, 64_000)
const single = new StreetProgramWarmup(0, 0)
single.observe(1_000, 2)
single.observe(37_000, 2)
assert.equal(single.until, 56_000, 'polling the same program must not add grace')

// A 320 m square with a single full-width ridge. Exercise both directions
// of both axes, the crest, the edge of the map and a saddle only one sample wide.
const size = 21
for (const alongX of [false, true]) {
  const data = new Float64Array(size * size)
  const at = (j: number) => (alongX ? size * 10 + j : size * j + 10)
  for (let i = 0; i < size; i++) data[at(i)] = 24
  const ridge = new RidgeVisibility(data, 0, 960, size)
  for (const dir of [-1, 1]) {
    const point = (d: number, h: number, s: number) => {
      const q = 160 + dir * d
      return alongX ? new Vector3(q, h, 960 + s) : new Vector3(s, h, 960 + q)
    }
    const eye = point(-126, 3, 66)
    const lo = point(120 - dir * 8, 0, 46),
      hi = point(120 + dir * 8, 18, 82)
    const hidden = (p: Vector3, b = hi) => ridge.blocked(p.x, p.y, p.z, lo, b)
    assert(hidden(eye))
    assert(!hidden(eye, point(120 + dir * 8, 52, 82)), 'visible crown above crest')
    assert(!hidden(point(-126, 39, 66)), 'high camera')
    assert(!hidden(point(-126, -3, 66)), 'underground camera')
    assert(!hidden(point(-126, 3, -16)), 'no surface outside lattice')
    assert(!hidden(eye, point(120 + dir * 8, 18, NaN)), 'unknown bounds')
    const visibility = new StreetVisibility(new Facades(), ridge)
    visibility.enabled = true
    visibility.prepare(eye, 2)
    assert(visibility.behindRidge(lo, lo, hi))
    visibility.prepare(eye, 5)
    assert(!visibility.behindRidge(lo, lo, hi), 'wide near plane must bypass the memo')
    data[at(5)] = 0
    assert(!hidden(eye), 'the far edge sees through a saddle')
    data[at(5)] = 24
  }
}

const engine = new NullEngine()
const scene = new Scene(engine)
try {
  const mat = new ShaderMaterial('test', scene, 'test')
  const left = [new Plane(-1, 0, 0, 90)],
    right = [new Plane(1, 0, 0, -90)]
  // Interleave a wall, the fade band, a hidden house, a distant shell,
  // moving wheel geometry, a leaf, a fractional lamp, sub-metre trim,
  // and a static glass facade outside the selection.
  const rotor = landmarks(new Batch())
  assert.deepEqual(
    new Set(rotor.col.filter((_, i) => i % 4 === 3)),
    new Set([0, 1, 2, 3].map(i => orbitMotionBase + i)),
    'only dedicated motion tags may appear on Orbit cabins and rim',
  )
  const block = new Batch()
  for (let i = 0; i < 16; i++) {
    for (const [x, tag, w = 3] of [[25,0], [117,0], [180,1], [200,32], [250,orbitMotionBase+2], [26,9], [28,2.0625], [29,2,.4], [251,20]])
      block.quad([x, 0, i], [x+w, 0, i], [x+w, w, i], [x, w, i], 0xffffff, tag)
  }
  const district = packedMesh({
    pos: new Float32Array(block.pos), uv: new Float32Array(block.uv),
    norm: packedNormals(block.norm), col: packedPalette(block.col), idx: new Uint16Array(block.idx),
  }, 'block', scene, mat)
  const groups = BlockCells.build(district)!, staging = BlockCells.stagingBuffer()
  assert(groups)
  const upload = engine.updateDynamicIndexBuffer
  let sent: number[] = [], uploads = 0
  engine.updateDynamicIndexBuffer = (_, indices) => { sent = Array.from(indices); uploads++ }
  try {
    const select = (...types: number[]) => block.idx.filter((_, i) => types.includes(Math.floor(i / 6) % 9))
    const check = (planes: Plane[], colour: number[], depth: number[]) => {
      assert.equal(groups.update(district, planes, Vector3.Zero(), 142, staging), depth.length)
      assert.equal(district.subMeshes[0].indexCount, colour.length)
      assert.deepEqual(sent, colour.concat(depth))
      assert.deepEqual(Array.from(district.getIndices()!), block.idx, 'retain authoritative lamp indices')
    }
    check(left, select(0,4,5,6,7), select(0))
    check(left, select(0,4,5,6,7), select(0))
    assert.equal(uploads, 1, 'reuse the selection when visibility is unchanged')
    check(right, select(1,3,4), select(3))
    check([], select(0,1,3,4,5,6,7), select(0,3))
    groups.restore(district)
    assert.deepEqual(sent, block.idx)
    assert.equal(district.subMeshes[0].indexCount, block.idx.length)
    check(right, select(1,3,4), select(3))
  } finally {
    engine.updateDynamicIndexBuffer = upload
    district.dispose()
  }
  const b = new Batch()
  for (let i = 0; i < 24; i++) {
    const x = i % 2 ? 154 : 25
    b.quad([x, 0, i], [x + 3, 0, i], [x + 3, 2, i], [x, 2, i], 0xffffff)
  }
  const near = b.mesh('near', scene, mat)
  splitLandscape(near, b)
  const cells = landscapeCells.get(near)!
  for (const planes of [left, right, left]) {
    assert(cells.visible(planes))
    assert.equal(near.subMeshes[0].indexCount, 72)
    const expected = b.idx.filter((_, i) => Math.floor(i / 6) % 2 === Number(planes === right))
    assert.deepEqual(Array.from(near.getIndices()!).slice(0, 72), expected)
  }
  assert(!cells.visible([new Plane(-1, 0, 0, 1)]))
  cells.restore()
  assert.equal(near.subMeshes[0].indexCount, 144)
  assert.deepEqual(Array.from(near.getIndices()!), b.idx)
  const tree = new Batch()
  tree.quad([-0.285, 0, 0], [0.285, 0, 0], [0.285, 1, 0], [-0.285, 1, 0], 0xffffff, 41)
  const far = tree.mesh('far', scene, mat)
  const m = (x: number) => [10, 0, 0, 0, 0, 10, 0, 0, 0, 0, 10, 0, x, 0, 0, 1]
  pineInstances(far, new Float32Array([...m(23), ...m(148), ...m(42)]))
  const grove = landscapeCells.get(far)!
  const fullBounds = far.getBoundingInfo().boundingBox
  const fullMin = fullBounds.minimum.clone()
  const fullMax = fullBounds.maximum.clone()
  const treeBuffer = () => far.getVertexBuffer('world0')!.getBuffer()
  assert(grove.visible(right))
  assert.equal(far.thinInstanceCount, 1)
  assert.equal(far.thinInstanceGetWorldMatrices()[0].m[12], 148)
  const rightBuffer = treeBuffer()
  assert(rightBuffer)
  assert(grove.visible(right))
  assert.equal(treeBuffer(), rightBuffer)
  assert(grove.visible(left))
  assert.equal(far.thinInstanceCount, 2)
  assert.notEqual(treeBuffer(), rightBuffer)
  assert.deepEqual(far.thinInstanceGetWorldMatrices().map((m) => m.m[12]), [23, 42])
  assert(far.getBoundingInfo().boundingBox.minimum.equals(fullMin))
  assert(far.getBoundingInfo().boundingBox.maximum.equals(fullMax))
  assert(!grove.visible([new Plane(-1, 0, 0, 1)]))
  assert(far.thinInstanceCount > 0, 'never submit the untransformed prototype')
  grove.restore()
  assert.equal(far.thinInstanceCount, 3)
  assert.deepEqual(far.thinInstanceGetWorldMatrices().map((m) => m.m[12]), [23, 148, 42])
  assert(grove.visible([new Plane(1, 0, 0, -150.99)]), 'retain wind envelope')
  // Cross the initial instance capacity, hide the last prop, then change
  // the first one. A count-only change must not overwrite an in-flight VBO.
  const objects: Breakable[] = Array.from({ length: 12 }, (_, i) => ({
    kind: 'crate',
    point: { x: i + 1, z: 10, yaw: 0 },
    broken: -1,
    dir: 1,
  }))
  const source = { objects, streetIndex: new StreetPropIndex(objects, undefined, true), now: 0 }
  const street = new StreetBatches(new TransformNode('test street', scene), mat, source)
  const props = scene.getMeshByName('Roadside / crate')
  assert(props instanceof Mesh)
  const show = () => street.update({ x: 0, z: 0 }, source)
  const buffer = () => props.getVertexBuffer('world0')!.getBuffer()
  show()
  const initial = buffer()
  assert(initial)
  assert.equal(props.thinInstanceCount, 12)
  objects[11].closed = true
  show()
  assert.equal(props.thinInstanceCount, 11)
  assert.equal(buffer(), initial)
  objects[11].closed = false
  show()
  assert.equal(props.thinInstanceCount, 12)
  assert.equal(buffer(), initial)
  objects[0].closed = true
  show()
  assert.notEqual(buffer(), initial)
  assert.equal(props.thinInstanceCount, 11)
  const compacted = buffer()
  show()
  assert.equal(buffer(), compacted)
  for (const object of objects) object.closed = true
  show()
  assert(!props.isEnabled())
  objects[0].closed = false
  show()
  assert(props.isEnabled())
  assert.equal(props.thinInstanceCount, 1)
  assert.equal(props.thinInstanceGetWorldMatrices()[0].m[12], 1)
  for (const { shape } of models) {
    const cabin = chaseCabin(shape)
    assert(cabin.pos.every(Number.isFinite))
    assert(cabin.idx.length > 0 && cabin.idx.length / 3 < 700, shape)
  }
} finally {
  scene.dispose()
  engine.dispose()
}
console.log('Terrain visibility, landscape buffers, street props and chase cabins OK')
