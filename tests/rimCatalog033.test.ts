import test from 'node:test'
import assert from 'node:assert/strict'
import { models, stock } from '../shared/catalog'
import { readCar, raceBuild, validRaceBuild } from '../shared/buildCodec'
import { options, variants } from '../shared/customization'
import { Batch } from '../src/rendering/geometry'
import { aftermarketFace, aftermarketRim, rimEdge } from '../src/rendering/rimDesign'
import { previewWheelMesh, tireWidth } from '../src/rendering/wheels'

test('13 append-only wheel variants have distinct real geometry in every LOD', () => {
  assert.deepEqual(options.rims.slice(1, 4), ['Vector', 'Gold', 'Graphite'])
  assert.equal(options.rims.length, 14)
  for (let id = 0; id < models.length; id++) {
    assert.equal(variants(id, 'rims'), 13)
    for (const detail of ['high', 'road', 'proxy'] as const) {
      const signatures = new Set<string>()
      for (let rim = 3; rim < 13; rim++) {
        const b = stock(id)
        b.rims = rim
        const edge = rimEdge(b)
        const lip = tireWidth(b) + 0.021
        const m = new Batch()
        aftermarketFace(m, b, lip, edge, detail)
        assert.ok(m.pos.length > 100)
        assert.ok(m.pos.every(Number.isFinite) && m.norm.every(Number.isFinite))
        assert.ok(m.col.every(Number.isFinite))
        assert.ok(m.idx.every((i) => i >= 0 && i < m.pos.length / 3))
        const depth = []
        for (let i = 0; i < m.pos.length; i += 3) {
          assert.ok(Math.hypot(m.pos[i + 1], m.pos[i + 2]) <= edge + 0.00001, 'within the bead')
          assert.ok(m.pos[i] <= lip + 0.00801, 'within the original outer lip')
          depth.push(m.pos[i])
        }
        assert.ok(Math.max(...depth) - Math.min(...depth) > 0.0065, id + ' ' + rim + ' ' + detail)
        signatures.add(m.pos.map((x) => x.toFixed(4)).join('/'))
      }
      assert.equal(signatures.size, 10)
    }
    for (let rim = 0; rim < 13; rim++) {
      for (let compound = 0; compound < 3; compound++) {
        const b = stock(id)
        b.rims = rim
        b.compound = compound
        b.mods.brakes = 3
        b.mods.tires = 3
        b.body = 1
        const [close, nearBrake] = previewWheelMesh(b)
        const [road, roadBrake] = previewWheelMesh(b, false)
        for (const [label, mesh] of Object.entries({ close, nearBrake, road, roadBrake })) {
          assert.ok(
            mesh.pos.every(Number.isFinite) &&
              mesh.norm.every(Number.isFinite) &&
              mesh.col.every(Number.isFinite),
            label + ' ' + id + '/' + rim,
          )
          assert.ok(mesh.pos.length / 3 < 65535)
          for (let i = 0; i < mesh.pos.length; i += 3) {
            assert.ok(Math.hypot(mesh.pos[i + 1], mesh.pos[i + 2]) <= 0.340001, 'tread radius')
            assert.ok(mesh.pos[i] <= tireWidth(b) + 0.05, 'within original outer envelope')
          }
        }
        assert.ok(close.idx.length / 3 < 9000)
        assert.ok(road.idx.length / 3 < 5000)
        if (aftermarketRim(rim)) {
          for (let i = 0; i < nearBrake.pos.length; i += 3)
            assert.ok(Math.hypot(nearBrake.pos[i + 1], nearBrake.pos[i + 2]) < rimEdge(b) - 0.002)
        }
      }
    }
  }
})

test('all appended IDs survive local-profile and authoritative race serialization', () => {
  for (let id = 0; id < models.length; id++)
    for (let rims = 0; rims < 13; rims++) {
      const b = stock(id)
      b.rims = rims
      assert.equal(readCar(JSON.parse(JSON.stringify(b)))?.rims, rims)
      const canonical = raceBuild(b, id)!
      assert.equal(canonical.rims, rims)
      assert.ok(validRaceBuild(canonical, id))
      assert.ok(!validRaceBuild({ ...canonical, rims: 13 }, id))
    }
})
