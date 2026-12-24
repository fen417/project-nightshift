import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { dimensions, models, stock } from '../shared/catalog'
import type { Car } from '../shared/physics'
import { Batch } from '../src/rendering/geometry'
import { heroWheelFace, fixedHeroBrake } from '../src/rendering/wheelHero'
import { WheelSet, previewWheelMesh, tireWidth } from '../src/rendering/wheels'

test('near wheel fittings fit the tyre bead and cover all stock / aftermarket and brake variants', () => {
  const signatures = new Set<string>()
  for (let id = 0; id < models.length; id++)
    for (let rim = 0; rim < 3; rim++) {
      const build = stock(id)
      build.rims = rim
      const rimFace = new Batch(),
        lip = 0.15,
        edge = 0.237
      heroWheelFace(rimFace, build, lip, edge, 0.104, 0xbfbfbf)
      const fixed = fixedHeroBrake(build)
      for (const b of [rimFace, fixed]) {
        assert.ok(b.pos.length / 3 < 65535 && b.idx.length / 3 < 2400, models[id].shape)
        assert.equal(b.pos.length, b.norm.length)
        assert.ok(b.pos.every(Number.isFinite) && b.norm.every(Number.isFinite))
        for (let i = 0; i < b.pos.length; i += 3) {
          assert.ok(Math.hypot(b.pos[i + 1], b.pos[i + 2]) <= 0.3, 'stays below the stock tread')
          assert.ok(b.pos[i] <= lip + 0.028, 'stays inside the OEM outer envelope')
        }
      }
      if (rim === 0)
        signatures.add(
          rimFace.pos
            .filter((_, i) => i % 31 === 0)
            .map((v) => v.toFixed(4))
            .join('/'),
        )
    }
  assert.equal(signatures.size, models.length)
})
test('near tire casing has real recessed tread and outward shoulder normals on every car', () => {
  for (let id = 0; id < models.length; id++) {
    for (let rim = 0; rim < 3; rim++) {
      const b = stock(id)
      b.rims = rim
      b.compound = rim
      b.body = rim === 2 ? 1 : 0
      b.mods.tires = rim
      const [wheel] = previewWheelMesh(b)
      assert.ok(wheel.idx.length / 3 < 9000, 'bounded close per-wheel geometry')
      assert.ok(wheel.pos.length / 3 < 65535)
      assert.ok(wheel.pos.every(Number.isFinite) && wheel.norm.every(Number.isFinite))
      const half = tireWidth(b) - 0.04
      let recessed = 0,
        outer = 0,
        shoulder = 0
      for (let i = 0, v = 0; i < wheel.pos.length; i += 3, v++) {
        const [x, y, z] = wheel.pos.slice(i, i + 3),
          [, ny, nz] = wheel.norm.slice(i, i + 3)
        const r = Math.hypot(y, z)
        assert.ok(r <= 0.3400001, 'tread never exceeds the original radius')
        if (wheel.col[v * 4 + 3] !== 19 || r < 0.318) continue
        if (Math.abs(x) < half - 0.000001 && r < 0.337) recessed++
        if (Math.abs(x) <= half + 0.000001 && r > 0.3399) outer++
        if (r > 0.332 && Math.abs(x) > half + 0.000001) {
          assert.ok(ny * y + nz * z > 0, 'rubber shoulder normals point outward')
          shoulder++
        }
      }
      assert.ok(recessed > 300 && outer > 300 && shoulder > 200, models[id].shape)
    }
  }
})
test('shared wheel and brake switch near/high only; Low recovers exact buffers and steer/flat/spin pivots', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  const cam = new FreeCamera('driver', new Vector3(0, 2, -5), scene)
  scene.activeCamera = cam
  const mat = new StandardMaterial('test', scene)
  try {
    for (let id = 0; id < models.length; id++) {
      const b = stock(id),
        model = models[id],
        root = new TransformNode('car', scene)
      const [w, l] = dimensions[model.shape]
      const set = new WheelSet(scene, root, b, mat, w, l)
      const rig = {
        x: 0,
        y: 0,
        z: 0,
        spec: model,
        wheels: [0.01, 0, -0.02, 0.04],
        flats: 1,
        tires: [0, 1, 2, 3].map((i) => ({ steer: i < 2 ? 0.11 : 0, rotation: 1.09 + i })),
      } as unknown as Car
      const meshes = root.getChildMeshes() as Mesh[]
      const rims = meshes.filter((m) => m.name === 'rim'),
        brakes = meshes.filter((m) => m.name === 'brake')
      assert.equal(rims.length, 4)
      assert.equal(brakes.length, 4)
      cam.position.set(0, 2, -5)
      cam.getViewMatrix(true)
      set.update(rig, true, 0)
      const low = Array.from(rims[0].getVerticesData(VertexBuffer.PositionKind)!)
      const baseBrake = Array.from(brakes[0].getVerticesData(VertexBuffer.PositionKind)!)
      const poses = root
        .getChildren()
        .map((n) =>
          JSON.stringify([
            (n as TransformNode).position.asArray(),
            (n as TransformNode).rotation.asArray(),
            (n as TransformNode).scaling.asArray(),
          ]),
        )
      const nGeo = scene.geometries.length
      set.update(rig, true, 3)
      assert.notEqual(rims[0].getTotalVertices(), low.length / 3)
      assert.notEqual(brakes[0].getTotalVertices(), baseBrake.length / 3)
      for (let i = 0; i < 4; i++) {
        assert.equal(rims[i].geometry, rims[0].geometry)
        assert.equal(brakes[i].geometry, brakes[0].geometry)
        assert.equal(rims[i].rotation.x, 1.09 + i)
        assert.equal(brakes[i].rotation.x, 0)
      }
      assert.equal(scene.geometries.length, nGeo)
      assert.deepEqual(
        root
          .getChildren()
          .map((n) =>
            JSON.stringify([
              (n as TransformNode).position.asArray(),
              (n as TransformNode).rotation.asArray(),
              (n as TransformNode).scaling.asArray(),
            ]),
          ),
        poses,
      )
      for (const [grade, d] of [
        [0, 4],
        [3, 4],
        [3, 50],
      ]) {
        cam.position.set(0, 2, -d)
        cam.getViewMatrix(true)
        set.update(rig, true, grade)
        if (grade === 0 || d > 20) {
          assert.deepEqual(Array.from(rims[0].getVerticesData(VertexBuffer.PositionKind)!), low)
          assert.deepEqual(Array.from(brakes[0].getVerticesData(VertexBuffer.PositionKind)!), baseBrake)
        }
      }
      root.dispose()
    }
  } finally {
    scene.dispose()
    engine.dispose()
  }
})
