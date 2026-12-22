import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import '@babylonjs/core/Meshes/Builders/boxBuilder'
import '@babylonjs/core/Meshes/instancedMesh'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer'
import { DetailStream, type DetailRecipe } from '../src/rendering/detailStream'
import { registerCoast, registerQuayLot } from '../src/rendering/scenery/coastalRemaster'
import { gondolaFinish } from '../src/rendering/scenery/pierGondola'
import { Batch } from '../src/rendering/geometry'
import { roads } from '../shared/roads'
import { registerLittoralStops } from '../src/rendering/scenery/coastalConnectors'
import { clearance, lot } from '../src/rendering/streetscape'

function coastSet() {
  const recipes: DetailRecipe[] = []
  // A missing dependency on lighting/physics/scene would fail even during registration.
  const ctx = { detail: (recipe: DetailRecipe) => recipes.push(recipe) }
  registerCoast(ctx)
  for (const ri of [4, 8])
    for (let i = 0; i < roads[ri].length; i += 24)
      for (const side of [-1, 1]) {
        const kind = lot(new Batch(), ri, i, side)
        registerQuayLot(ctx, ri, i, side, kind)
      }
  return recipes
}
test('coastal site overlays match actual quay lots; every emitted vertex stays within its stream envelope', () => {
  const recipes = coastSet()
  assert.equal(new Set(recipes.map((r) => r.id)).size, recipes.length)
  assert.ok(recipes.some((r) => r.id.startsWith('onyx-gantry-')))
  assert.ok(recipes.some((r) => r.id.startsWith('onyx-pods-')))
  for (const recipe of recipes) {
    const solid = new Batch(),
      glow = new Batch()
    recipe.build(solid, glow)
    const tris = (solid.idx.length + glow.idx.length) / 3
    assert.ok(tris > 0 && tris < 4000, recipe.id + ' bounded upload')
    for (const mesh of [solid, glow]) {
      assert.equal(mesh.pos.length, mesh.norm.length)
      assert.equal(mesh.pos.length / 3, mesh.uv.length / 2)
      assert.equal(mesh.pos.length / 3, mesh.col.length / 4)
      assert.ok(
        mesh.idx.every((i) => Number.isInteger(i) && i >= 0 && i < mesh.pos.length / 3),
        recipe.id,
      )
      assert.ok(mesh.pos.every(Number.isFinite) && mesh.norm.every(Number.isFinite), recipe.id)
      for (let i = 0; i < mesh.pos.length; i += 3) {
        assert.ok(
          Math.hypot(mesh.pos[i] - recipe.x, mesh.pos[i + 2] - recipe.z) <= recipe.radius + 0.01,
          recipe.id,
        )
      }
    }
  }
})
test('Low never materializes coastal batches, even at pier, ship, hotel and lighthouse anchors', () => {
  const recipes = coastSet()
  const stream = new DetailStream(() => {
    throw new Error('Low allocated coastal artwork')
  })
  for (const recipe of recipes) stream.register(recipe)
  for (const r of recipes) stream.update(r.x, r.z, 0, 1000)
  assert.equal(stream.stats().resident, 0)
})
test('near gondola updates the existing shared mesh and restores original data without leaking geometry', () => {
  const eng = new NullEngine(),
    scene = new Scene(eng)
  try {
    const m = new Mesh('capsule', scene),
      data = VertexData.CreateBox({ size: 1 })
    // Match the city material channels populated by Batch.mesh, avoiding
    // context restoration differences between the test mesh and the real car.
    data.colors = new Float32Array((data.positions!.length / 3) * 4).fill(1)
    data.applyToMesh(m)
    const cabin = m.createInstance('other gondola'),
      finish = gondolaFinish(m)
    const start = Array.from(m.getVerticesData(VertexBuffer.PositionKind)!),
      initialGeometries = scene.geometries.length
    const originalVertices = m.getTotalVertices()
    for (let i = 0; i < 3; i++) {
      finish(true)
      assert.ok(cabin.getTotalVertices() > originalVertices)
      assert.equal(cabin.getTotalVertices(), m.getTotalVertices())
      assert.equal(scene.geometries.length, initialGeometries)
      finish(false)
      assert.equal(cabin.getTotalVertices(), originalVertices)
      assert.deepEqual(Array.from(m.getVerticesData(VertexBuffer.PositionKind)!), start)
      assert.equal(scene.meshes.length, 2)
    }
  } finally {
    scene.dispose()
    eng.dispose()
  }
})
test('all three identified coastal connector gaps have real off-pavement detail', () => {
  const stops: DetailRecipe[] = []
  registerLittoralStops({
    detail: (r) => {
      stops.push(r)
    },
  })
  for (const [ri, from, to] of [
    [14, 0, 340],
    [14, 2028, 2586],
    [12, 226, 516],
  ]) {
    for (let s = from; s <= to; s += 2) {
      const p = roads[ri].at(s)
      assert.ok(
        stops.some(
          (r) =>
            r.id.startsWith('coast-link-' + ri + '-') &&
            Math.hypot(p.x - r.x, p.z - r.z) - r.radius < Math.min(240, r.reach),
        ),
        ri + ' @ ' + s,
      )
    }
  }
  for (const r of stops) {
    const b = new Batch()
    r.build(b, new Batch())
    for (let i = 0; i < b.pos.length; i += 3) {
      assert.ok(clearance({ x: b.pos[i], z: b.pos[i + 2], yaw: 0 }) > 7.5, r.id + ' vehicle clearance')
    }
  }
})
