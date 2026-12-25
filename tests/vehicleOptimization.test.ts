import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Material } from '@babylonjs/core/Materials/material'
import { Batch } from '../src/rendering/geometry'
import { immutableVehicleMesh } from '../src/rendering/vehicleGeometryCache'
import { allowRoadCabin, cabin, roadCabin } from '../src/rendering/interior'
import { models, stock } from '../shared/catalog'
import { readFile } from 'node:fs/promises'
import { decodeShell } from '../src/rendering/glb'
import { refineCoachwork } from '../src/rendering/coachworkFinish'
import { refineVehicleOptics } from '../src/rendering/vehicleOptics'
import { trafficShell } from '../src/rendering/trafficShell'
import { refinedVehicleAsset } from '../src/rendering/refinedVehicleAsset'

test('immutable duplicate geometry has independent owners, material, transform and lifetime', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  try {
    let count = 0
    const recipe = () => {
      count++
      const b = new Batch()
      b.box([0, 0, 0], 1, 1, 1, 0xffffff)
      return b
    }
    const red = new Material('red', scene),
      blue = new Material('blue', scene)
    const a = immutableVehicleMesh(scene, 'recipe', 'rim', red, recipe)
    const b = immutableVehicleMesh(scene, 'recipe', 'rim', blue, recipe)
    const geo = a.geometry!
    assert.equal(geo, b.geometry)
    assert.equal(count, 1)
    assert.notEqual(a, b)
    assert.equal(a.material, red)
    assert.equal(b.material, blue)
    const before = b.getIndices()!.slice()
    a.position.x = 9
    a.setEnabled(false)
    assert.equal(b.position.x, 0)
    assert.equal(b.isEnabled(), true)
    assert.deepEqual(b.getIndices(), before)
    a.dispose()
    assert.equal(geo.isDisposed(), false)
    assert.equal(b.getTotalIndices(), 36)
    b.dispose()
    assert.equal(geo.isDisposed(), true)
    const c = immutableVehicleMesh(scene, 'recipe', 'rim', red, recipe)
    assert.notEqual(c.geometry, geo)
    assert.equal(count, 2)
    c.dispose()
  } finally {
    scene.dispose()
    engine.dispose()
  }
})

test('chase cabin selection protects close-up/projection and has hysteresis', () => {
  const fov = (65 * Math.PI) / 180
  assert.equal(allowRoadCabin(false, 20, 720, fov, false), false)
  assert.equal(allowRoadCabin(true, 4, 720, fov, false), false)
  assert.equal(allowRoadCabin(true, 7.1, 720, fov, false), true)
  assert.equal(allowRoadCabin(true, 7.1, 1440, fov, false), false)
  assert.equal(allowRoadCabin(true, 6.4, 720, fov, false), false)
  assert.equal(allowRoadCabin(true, 6.4, 720, fov, true), true)
  assert.equal(allowRoadCabin(true, NaN, 720, fov, true), false)
})

test('road LOD retains all ten authored cabin colors/labels and full cockpit remains unchanged', () => {
  const fullTriangles = [62392, 69096, 65302, 68344, 67912, 55532, 56172, 79448, 73160, 77988]
  for (let id = 0; id < models.length; id++) {
    const shape = models[id].shape
    const a = cabin(stock(id)).inside,
      b = roadCabin(stock(id)),
      c = cabin(stock(id)).inside
    assert.equal(a.idx.length / 3, fullTriangles[id], shape + ' original triangle budget')
    assert.ok(b.idx.length <= a.idx.length * 0.82, shape + ' road cabin reduction')
    assert.deepEqual(b.legends, a.legends, shape + ' control legends')
    assert.deepEqual(c.pos, a.pos, shape + ' full cabin positions after LOD')
    assert.deepEqual(c.col, a.col, shape + ' full cabin occlusion after LOD')
    const n = b.pos.length / 3
    assert.equal(b.norm.length, n * 3)
    assert.equal(b.col.length, n * 4)
    assert.equal(b.uv.length, n * 2)
    assert.ok(b.pos.every(Number.isFinite) && b.col.every(Number.isFinite) && b.norm.every(Number.isFinite))
    assert.ok(b.idx.every((i) => i >= 0 && i < n))
    for (let i = 0; i < b.norm.length; i += 3) {
      assert.ok(Math.abs(1 - Math.hypot(b.norm[i], b.norm[i + 1], b.norm[i + 2])) < 1e-5, shape + ' normal')
    }

    const bounds = (values: number[]) => {
      const min = [Infinity, Infinity, Infinity],
        max = [-Infinity, -Infinity, -Infinity]
      for (let i = 0; i < values.length; i++) {
        min[i % 3] = Math.min(min[i % 3], values[i])
        max[i % 3] = Math.max(max[i % 3], values[i])
      }
      return [...min, ...max]
    }
    const x = bounds(a.pos),
      y = bounds(b.pos)
    for (let i = 0; i < 6; i++) assert.ok(Math.abs(x[i] - y[i]) < 0.025, shape + ' cabin envelope')
  }
})

test('strong recent immutable refined source reuses pure geometry, original GLB remains untouched', async () => {
  const shape = 'yarix'
  const bytes = await readFile(new URL('../assets/models/yarix.glb', import.meta.url))
  const raw = await decodeShell(Uint8Array.from(bytes).buffer, shape)
  const before = raw.map((x) => [x.positions.slice(), x.normals.slice(), x.indices.slice()])
  const expected = refineVehicleOptics(refineCoachwork(raw, shape), shape)
  const result = refinedVehicleAsset(raw, shape)
  assert.equal(result, expected)
  assert.equal(refinedVehicleAsset(raw, shape), result)
  for (let i = 0; i < raw.length; i++) {
    assert.deepEqual(raw[i].positions, before[i][0])
    assert.deepEqual(raw[i].normals, before[i][1])
    assert.deepEqual(raw[i].indices, before[i][2])
  }
})

test('no WeakRef browser uses original mesh constructor and remains independent', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  const original = globalThis.WeakRef
  try {
    const mat = new Material('test', scene)
    Reflect.set(globalThis, 'WeakRef', undefined)
    const make = () => {
      const b = new Batch()
      b.box([0, 0, 0], 1, 1, 1, 0xffffff)
      return b
    }
    const a = immutableVehicleMesh(scene, 'same', 'rim', mat, make),
      b = immutableVehicleMesh(scene, 'same', 'rim', mat, make)
    assert.notEqual(a.geometry, b.geometry)
    assert.deepEqual(a.getIndices(), b.getIndices())
    a.dispose()
    b.dispose()
  } finally {
    Reflect.set(globalThis, 'WeakRef', original)
    scene.dispose()
    engine.dispose()
  }
})

test('shape-only plume, simple seat shell and plate placement stay identical under independent tuning', () => {
  for (let id = 0; id < models.length; id++) {
    const a = stock(id),
      b = stock(id)
    b.paint = '#ff2200'
    b.accent = '#17a7de'
    b.body = 1
    b.hood = 2
    b.roof = 1
    b.wing = 2
    b.front = 2
    b.rear = 2
    b.skirts = 2
    b.rims = 12
    b.tint = 2
    b.service = 'taxi'
    b.compound = 1
    b.vinyl = 3
    b.neon = 2
    b.mods.tires = 3
    b.mods.brakes = 3
    const x = trafficShell(a),
      y = trafficShell(b)
    for (const part of ['inside', 'effects', 'labels'] as const)
      for (const field of ['pos', 'norm', 'col', 'uv', 'idx'] as const)
        assert.deepEqual(x[part][field], y[part][field], models[id].shape + ' ' + part + ' ' + field)
  }
})
