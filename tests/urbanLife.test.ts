import test from 'node:test'
import assert from 'node:assert/strict'
import { Front } from '../src/rendering/frontage'
import { Batch } from '../src/rendering/geometry'
import { cityLife } from '../src/rendering/scenery/urbanLife'
import { cityLifeVertex } from '../src/rendering/scenery/urbanLifeMotion'
import type { CityPlot } from '../src/rendering/scenery/urbanDetail'
import { visible } from '../src/rendering/scenery/kit'
import { vert } from '../src/rendering/shaders'

const lot: CityPlot = {
  road: 0,
  station: 24,
  side: 1,
  p: { x: 102, z: -144, yaw: 1.4 },
  kind: 'hotel',
  width: 21,
  height: 41,
}
function draw(kind: string, tier: 1 | 2 | 3) {
  const b = new Batch()
  cityLife(new Front(b, lot.p, 1), { ...lot, kind }, tier)
  return b
}
test('city life is not constructed on Medium; streamed lift, sign and guarded fan have distinct animation encodings', () => {
  for (const k of ['hotel', 'parkade', 'studio', 'loft', 'terminal', 'bazaar'])
    assert.equal(draw(k, 1).pos.length, 0)
  assert.ok(vert.includes(cityLifeVertex), 'shader source includes material dispatch')
  for (const [k, tier, range] of [
    ['hotel', 2, 'lift'],
    ['terminal', 2, 'sign'],
    ['loft', 3, 'fan'],
  ] as const) {
    const b = visible(draw(k, tier))
    let tagged = 0
    for (let v = 0; v < b.pos.length / 3; v++) {
      if (b.col[v * 4 + 3] !== 102) continue
      const u = b.uv[v * 2],
        h = b.uv[v * 2 + 1]
      tagged++
      if (range === 'lift') {
        assert.ok(h === 16384 || h === 16386)
        assert.ok(u >= 0 && u < 6)
      }
      if (range === 'sign') assert.ok(h === 8192 || h === 8193 || h === 8194)
      if (range === 'fan') assert.ok(h < -8192)
    }
    assert.ok(tagged > 0)
  }
})
test('a parked shell is on the existing elevated garage slab and contains no animated or gameplay actors', () => {
  const b = draw('parkade', 2)
  assert.ok(b.idx.length > 100)
  const ys = b.pos.filter((_, i) => i % 3 === 1)
  const deck = 1 + 0.32 + 3.41 + 0.47 / 2
  assert.ok(Math.abs(Math.min(...ys) - deck) < 0.025)
  assert.ok(Math.max(...ys) < deck + 2.1)
  assert.ok(b.col.every((x, i) => i % 4 !== 3 || x !== 70))
})
