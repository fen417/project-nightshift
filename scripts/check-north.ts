import assert from 'node:assert/strict'
import { crossedWall } from '../shared/cityBoundary'
import { northLandmarks } from '../shared/northLandmarks'
import { northRoads, terrainNorth } from '../shared/north'
import { routeSegments, stops } from '../shared/roadGraph'
import { areaOf, connections, distance, ground, junctions, northRoadStart, roads } from '../shared/roads'
import { Batch } from '../src/rendering/geometry'
import { backdrop } from '../src/rendering/streetscape'
import { terrainBed } from '../src/rendering/scenery/taigaTerrain'

const end = northRoadStart + northRoads.length
const inForest = (ri: number) => ri >= northRoadStart && ri < end
const nodes = connections.filter((arms) => arms.some((a) => inForest(a.ri)))
const entries = nodes.filter((arms) => arms.some((a) => !inForest(a.ri)))
assert.equal(entries.length, 2)
assert.deepEqual(
  entries
    .flat()
    .filter((a) => !inForest(a.ri))
    .map((a) => a.ri)
    .sort((a, b) => a - b),
  [15, 18],
)
for (const arms of nodes) {
  for (const { road, s, node } of arms) {
    assert.ok(distance(road.at(s), junctions[node]) < 0.01, 'Misaligned junction ' + node)
  }
}

// The skyline is visual geometry, so the wall and Rapier probes cannot see
// it. Keep even the bounding boxes of its mountains clear of the road.
const sky = new Batch()
backdrop(sky)
const mountains: { west: number; east: number; south: number; north: number }[] = []
for (let i = 0; i < sky.idx.length; i += 3) {
  const tri = sky.idx.slice(i, i + 3)
  const z = tri.map((k) => sky.pos[3 * k + 2])
  if (Math.max(...z) < 1200) continue
  const x = tri.map((k) => sky.pos[3 * k])
  mountains.push({ west: Math.min(...x), east: Math.max(...x), south: Math.min(...z), north: Math.max(...z) })
}

let metres = 0,
  peak = 0
const city = { ri: 0, s: 1 }
function roundTrip(target: { ri: number; s: number }) {
  assert.ok(routeSegments(city, target).length)
  assert.ok(routeSegments(target, city).length)
}
for (let ri = northRoadStart; ri < end; ri++) {
  const road = roads[ri]
  metres += road.length
  for (const s of [0, road.length]) {
    assert.ok(
      stops[ri].some((n) => Math.abs(n.s - s) < 0.01),
      'Unconnected road end ' + [ri, s],
    )
  }
  roundTrip({ ri, s: road.length / 2 })
  for (let s = 0; s < road.length; s += 4) {
    const p = road.at(s),
      q = road.at(s + 4)
    assert.ok(p.z < terrainNorth && areaOf(ri, s) === 1, 'Outside north district ' + [ri, s])
    const y = ground(p.x, p.z)
    peak = Math.max(peak, y)
    const pad = road.halfWidth + 4
    assert.ok(
      !mountains.some(
        (m) => p.x > m.west - pad && p.x < m.east + pad && p.z > m.south - pad && p.z < m.north + pad,
      ),
      'Skyline on road ' + [ri, s],
    )
    assert.ok(terrainBed(p.x, p.z) < y, 'Terrain above road ' + [ri, s])
    assert.ok(Math.abs(ground(q.x, q.z) - y) < 0.8, 'Grade above 20% ' + [ri, s])
    for (const lane of [-2.6, 0, 2.6]) {
      const a = road.at(s, lane),
        b = road.at(s + 4, lane)
      assert.ok(!crossedWall(a, b) && !crossedWall(b, a), 'Blocked lane ' + [ri, s, lane])
    }
    // A crossing without a graph node would be visible but unusable by GPS.
    for (let other = 0; other < ri; other++) {
      if (roads[other].nearest(p).d > road.halfWidth + roads[other].halfWidth) continue
      assert.ok(
        stops[ri].some(
          ({ node }) => distance(junctions[node], p) < 45 && connections[node].some((a) => a.ri === other),
        ),
        'Unmarked crossing ' + [ri, s, other],
      )
    }
  }
}
for (const place of northLandmarks) {
  assert.ok(inForest(place.ri) && place.s > 0 && place.s < roads[place.ri].length, place.label)
  roundTrip(place)
}
assert.ok(metres > 17000 && peak > 150)
console.log(
  northRoads.length,
  'forest roads,',
  Math.round(metres),
  'm,',
  nodes.length,
  'junctions,',
  entries.length,
  'city entries,',
  northLandmarks.length,
  'GPS destinations',
)
