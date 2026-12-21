import test from 'node:test'
import assert from 'node:assert/strict'
import { connections, distance, ground, roads } from '../shared/roads'
import { facilities } from '../shared/curbs'
import { Batch } from '../src/rendering/geometry'
import { planSignals } from '../src/rendering/signals'
import { clearance, lot } from '../src/rendering/streetscape'
import { landmarks, trainPose, viaduct } from '../src/rendering/landmarks'
import { GroundLight } from '../src/rendering/groundLight'
import { dressing, parking } from '../src/rendering/pavement'
import { fascia } from '../src/rendering/cityAtlas'

test('every incoming lane has a visible signal with a post clear of all road surfaces', () => {
  const signals = planSignals()
  assert.equal(signals.length, 54)
  assert.ok(connections.length <= 24, 'signalMask needs more than two float mantissas')
  for (const s of signals) {
    assert.ok(clearance(s.post) > 0.43)
    const q = roads[s.road].nearest(s.head)
    assert.ok(q.d < roads[s.road].halfWidth - 0.5)
    assert.ok(q.lane * s.dir > 0)
    assert.ok(distance(s.post, s.head) < 15)
  }
})

function checkStreetMesh(batch: Batch, label: string) {
  const used = new Set<string>()
  for (let i = 0; i < batch.pos.length; i += 3) {
    const x = batch.pos[i],
      y = batch.pos[i + 1],
      z = batch.pos[i + 2]
    assert.ok(Number.isFinite(x + y + z), label)
    const height = y - ground(x, z)
    if (height < -0.23 || height > 4.56) continue
    const key = x + ' ' + z
    if (used.has(key)) continue
    used.add(key)
    // Entrance pavement touches an edge. Allow for chord sampling on bends.
    const gap = clearance({ x, z, yaw: 0 })
    assert.ok(gap > -0.05, label + ' at ' + key + ' inside road by ' + (-gap).toFixed(3) + ' m')
  }
}
test('geometry along all ten streets stays off the driving surface, including slopes and junctions', () => {
  const found = new Set<number>()
  const light = new GroundLight()
  let count = 0
  for (const [ri, r] of roads.entries())
    for (let i = 0; i < r.length; i += 8)
      for (const side of [-1, 1]) {
        const b = new Batch()
        if (i % 24 === 0) {
          const kind = lot(b, ri, i, side)
          if (kind === 'venue') {
            const id = facilities.findIndex((f) => f.ri === ri && f.s === i && f.side === side)
            const tile = fascia(id)
            assert.ok(id >= 0 && !found.has(id))
            found.add(id)
            let panels = 0
            for (let j = 0; j < b.col.length / 4; j += 4) {
              if (b.col[j * 4 + 3] !== 3) continue
              const col = Math.floor(b.uv[j * 2] * 4),
                row = Math.floor((1 - b.uv[j * 2 + 1]) * 16)
              if (row * 4 + col === tile) panels++
            }
            assert.equal(panels, 5, 'front + two double-sided signs at ' + facilities[id].name)
          }
          if (kind) count++
        }
        if (i % 16 === 0) dressing(b, ri, i, side, light)
        if (b.idx.length) checkStreetMesh(b, 'street ' + ri + ' m ' + i + ' side ' + side)
      }
  assert.equal(found.size, facilities.length)
  assert.ok(count > 360)
  const extra = new Batch()
  parking(extra, light)
  landmarks(extra)
  for (let chunk = 0; chunk < roads[2].length; chunk += 128) viaduct(extra, chunk, light)
  checkStreetMesh(extra, 'landmarks')
})
test('the train remains on the viaduct through both reversals', () => {
  for (let t = 0; t < 88; t += 0.16) {
    const cars = Array.from({ length: 4 }, (_, i) => trainPose(t, i))
    for (const [i, car] of cars.entries()) {
      const q = roads[2].nearest(car)
      assert.ok(q.d < 0.05 && q.s > 28 && q.s < roads[2].length - 32)
      if (i) assert.ok(Math.abs(distance(cars[i - 1], car) - 15.4) < 0.17)
    }
  }
})
test('light bake keeps channels separate and caps overlapping pools', () => {
  const map = new GroundLight()
  const p = { x: 0, z: 0, yaw: 0 }
  const ix = (512 * 1024 + 256) * 4
  const pixel = () => Array.from(map.pixels.slice(ix, ix + 4))
  assert.deepEqual(pixel(), [0, 0, 0, 0])
  map.spot(p, 12, 14, 0xff0000, 0.6, 0.5)
  map.spot(p, 12, 14, 0xff1100, 0.6)
  const [red, green, blue, shade] = pixel()
  assert.ok(red === 255 && green > 0 && blue === 0 && shade > 100)
  assert.equal(map.pixels[ix + 4096 * 16], 0)
})
