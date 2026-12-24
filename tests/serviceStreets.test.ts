import test from 'node:test'
import assert from 'node:assert/strict'
import { Batch } from '../src/rendering/geometry'
import { Front } from '../src/rendering/frontage'
import { urbanServiceDetail, lumenServiceDetail, shelterEnd } from '../src/rendering/scenery/serviceStreets'
import { lumenBlocks } from '../shared/lumen'
import { lumenParcels } from '../shared/lumenParcels'
import { retailBays } from '../src/rendering/scenery/lumenRetailDesign'

const p = { x: 0, z: 0, yaw: 0 }
test('street trim is deterministic, selective and inside the frontage service band', () => {
  const colors = new Set<string>()
  for (const kind of ['frontage', 'loft', 'studio', 'bazaar', 'parkade']) {
    for (const road of [0, 5, 6]) {
      for (const side of [-1, 1]) {
        for (const station of [48, 72, 96]) {
          const lot = { p, road, side, station, width: 20, height: 30, kind }
          for (const tier of [1, 2, 3] as const) {
            const build = () => {
              const b = new Batch()
              urbanServiceDetail(new Front(b, p, 0), lot, tier)
              return b
            }
            const a = build(),
              b = build()
            assert.deepEqual(a.pos, b.pos)
            assert.deepEqual(a.col, b.col)
            assert.ok(a.idx.length < 1200, kind)
            if (tier === 1 && kind === 'frontage' && road === 0) colors.add(a.col.join(','))
            for (let i = 0; i < a.pos.length; i += 3) {
              assert.ok(Math.abs(a.pos[i]) < 10.1)
              assert.ok(a.pos[i + 2] > -2.75, kind)
              assert.ok(a.pos[i + 1] >= 0 && a.pos[i + 1] < 9)
            }
          }
        }
      }
    }
  }
  assert.ok(colors.size >= 4, 'multiple deterministic canvas families')
})
test('Lumen service portals and modern retail accents add compact geometry and leave the main sidewalk open', () => {
  let service = 0,
    portal = 0
  for (const bay of lumenParcels(lumenBlocks).flatMap(retailBays)) {
    for (const tier of [1, 2, 3] as const) {
      const b = new Batch()
      lumenServiceDetail(new Front(b, p, 0), bay, tier)
      if (b.idx.length) {
        if (bay.service) service++
        else portal++
      }
      assert.ok(b.idx.length < 1400)
      for (let i = 0; i < b.pos.length; i += 3) {
        assert.ok(Math.abs(b.pos[i]) <= bay.w / 2)
        assert.ok(b.pos[i + 2] > -0.8)
      }
    }
  }
  assert.ok(service > 30 && portal > 30)
  const b = new Batch()
  shelterEnd(new Front(b, p, 0), 13)
  assert.ok(b.idx.length > 80 && b.idx.length < 600)
})
