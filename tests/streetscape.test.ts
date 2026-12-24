import test from 'node:test'
import assert from 'node:assert/strict'
import { lumenNodes } from '../shared/lumen'
import { signalized } from '../shared/roadGraph'
import { green } from '../shared/traffic'
import { areaOf, crossing, connections, distance, ground, roads } from '../shared/roads'
import { bridges, tunnelStart, tunnelEnd } from '../shared/shelter'
import { overpass, spanStreet, streetLamp } from '../src/rendering/fixtures'
import { frontageLight } from '../src/rendering/blocks'
import { streetColors } from '../src/rendering/frontage'
import { StreetLights } from '../src/rendering/streetLights'
import { facilities } from '../shared/curbs'
import { Batch } from '../src/rendering/geometry'
import { junctionPaint, planSignals } from '../src/rendering/signals'
import { shoulder } from '../src/rendering/scenery/shoulder'
import { clearance, lot } from '../src/rendering/streetscape'
import { landmarks, trainPose, viaduct } from '../src/rendering/landmarks'
import { coast, streetDetail } from '../src/rendering/waterfront'
import { roofSize, roofLeft, roofBottom } from '../shared/shelter'
import { GroundLight, lightSize } from '../src/rendering/groundLight'
import { dressing, parking } from '../src/rendering/pavement'
import { fascia, atlasTile } from '../src/rendering/cityAtlas'

test('every incoming lane has a visible signal with a post clear of all road surfaces', () => {
  const signals = planSignals()
  assert.equal(signals.filter((s) => s.node < 39).length, 122)
  assert.equal(connections.length, 39 + lumenNodes.length + 27)
  for (let n = 0; n < connections.length; n++)
    for (const main of [true, false])
      for (const t of [0, 8.9, 10.1, 17.2])
        assert.equal(green(n, t, main), signalized[n] ? green(n % 6, t, main) : true, 'signal shader phase')
  for (const s of signals) {
    assert.ok(clearance(s.post) > 0.43)
    const code = junctionPaint(signals, s.road, s.at - 26 * s.dir)
    const through = signals.some((q) => q.road === s.road && q.node === s.node && q.dir === -s.dir)
    assert.equal(code, (through ? 1 : -1) * (100 + s.at))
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
test('legacy frontage along the street network stays off the driving surface, including slopes and junctions', () => {
  const uses = new Set<string>()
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
            const tile = atlasTile(fascia(id))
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
          if (kind) {
            count++
            uses.add(kind)
          }
        }
        if (ri < 14 && i % 16 === 0) dressing(b, ri, i, side, light)
        if (b.idx.length) checkStreetMesh(b, 'street ' + ri + ' m ' + i + ' side ' + side)
      }
  for (const kind of Object.keys(frontageLight)) assert.ok(uses.has(kind), kind + ' absent from city')
  assert.equal(found.size, facilities.length)
  assert.ok(count > 480)
  const extra = new Batch()
  parking(extra, light)
  landmarks(extra)
  coast(extra)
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
  const ix =
    (Math.floor((-roofBottom * lightSize) / roofSize) * lightSize +
      Math.floor((-roofLeft * lightSize) / roofSize)) *
    4
  const pixel = () => Array.from(map.pixels.slice(ix, ix + 4))
  assert.deepEqual(pixel(), [0, 0, 0, 0])
  map.spot(p, 12, 14, 0xff0000, 0.6, 0.5)
  map.spot(p, 12, 14, 0xff1100, 0.6)
  const [red, green, blue, shade] = pixel()
  assert.ok(red === 255 && green > 0 && blue === 0 && shade > 100)
  assert.equal(map.pixels[ix + lightSize * 4 * 16], 0)
})

test('new lamps, market spans, industrial pipe racks and bridge supports leave the carriageway clear', () => {
  const light = new GroundLight(),
    halos = new Batch()
  const spans = new Map<number, number[]>()
  for (const [ri, road] of roads.entries()) {
    for (let i = 0; i < road.length; i += 4) {
      const b = new Batch()
      if (ri < 14) streetDetail(b, light, ri, i)
      else if (!crossing(road.at(i), 4)) for (const side of [-1, 1]) shoulder(b, halos, light, ri, i, side)
      if (spanStreet(b, halos, light, ri, i)) spans.set(ri, [...(spans.get(ri) ?? []),i])
      if (ri < 14 && !(ri === 0 && i >= tunnelStart && i <= tunnelEnd) && i % 32 === 0) {
        for (const side of [-1, 1]) streetLamp(b, halos, light, ri, i, side)
      }
      if (ri === 0 && bridges.includes(i)) {
        const area = areaOf(ri, i)
        overpass(b, road.at(i), i, area, streetColors[area])
      }
      if (b.pos.length) checkStreetMesh(b, 'fixtures road ' + ri + ' m ' + i)
    }
  }
  assert.deepEqual(
    [...spans],
    [
      [6, [36, 60, 80, 100, 120, 140]],
      [8, [56, 176]],
    ],
  )
  assert.ok(halos.pos.length > 0)
})

test('only the six nearest light strips reflect, with smooth handoff and no stale light on Low', () => {
  const lamps = new StreetLights(),
    hero = { x: 0, y: 0, z: 0 }
  for (const x of [26, 5, 7, 1, 19, 22, 6, 29]) {
    lamps.add({ x, z: 0, yaw: Math.PI / 2 }, 1, 9, 0.4, 0xff8100)
  }
  lamps.update(hero, true)
  const u = lamps.data
  assert.deepEqual(
    u.filter((_, i) => i % 12 === 0),
    [1, 5, 6, 7, 19, 22],
  )
  assert.equal(u[3], 4.5)
  assert.equal(u[6], -1)
  assert.deepEqual(u.slice(8, 11), [1, 129 / 255, 0])
  assert.ok(u[11] > 0.98 && u[71] > 0 && u[71] < u[59])
  lamps.update({ ...hero, x: 100 }, true)
  assert.ok(u.every((v) => v === 0))
  lamps.update(hero, true)
  assert.ok(u[11] > 0.98)
  lamps.update(hero, false)
  assert.ok(u.every((v) => v === 0))
  // Equal-distance candidates at the cut-off are both faded to zero.
  lamps.add({ x: -22, z: 0, yaw: 0 }, 1, 2, 0.3, 0xff1234)
  lamps.update(hero, true)
  assert.equal(u[71], 0)
})
