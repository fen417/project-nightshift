// Same 33 base-map roads (or the current map), complete cross-sections, CPU only.
// Checks all actual corner triples against the original lane/terrain queries.
import assert from 'node:assert/strict'
import { roads, ground, roadLayer } from '../shared/roads'
import { edge } from '../shared/curbs'
import { walkRoadRibbon } from '../src/rendering/roadRibbon'
const n = (ri: number) => Math.ceil(roads[ri].length / (ri >= 22 && ri <= 30 ? 4 : 2))
const before: number[] = [],
  after: number[] = []
let samples = 0,
  cached = 0,
  corners = 0
for (let ri = 0; ri < roads.length; ri++) {
  const road = roads[ri],
    count = n(ri)
  samples += count * 24
  cached += (count + 1) * 7
  walkRoadRibbon(ri, count, (_i, a, b, start, end) => {
    for (const [s, row] of [
      [a, start],
      [b, end],
    ] as const)
      for (let k = -3; k <= 3; k++) {
        const lane = Math.abs(k) === 3 ? edge(ri, s, Math.sign(k)) : (road.halfWidth * k) / 3
        const p = road.at(s, lane)
        assert.deepEqual(row[k + 3], [p.x, ground(p.x, p.z) + roadLayer(ri), p.z])
        corners++
      }
  })
}
function trial(old: boolean) {
  let check = 0
  const at = performance.now()
  for (const [ri, road] of roads.entries()) {
    const count = n(ri),
      h = roadLayer(ri)
    if (old) {
      const sample = (s: number, k: number) => {
        const side = Math.abs(k) === 3 ? edge(ri, s, Math.sign(k)) : (road.halfWidth * k) / 3
        const p = road.at(s, side)
        return ground(p.x, p.z) + h
      }
      for (let i = 0; i < count; i++) {
        const a = (i * road.length) / count,
          b = ((i + 1) * road.length) / count
        for (let k = -3; k < 3; k++)
          check += sample(a, k) + sample(a, k + 1) + sample(b, k + 1) + sample(b, k)
      }
    } else
      walkRoadRibbon(ri, count, (_i, _a, _b, start, end) => {
        for (let k = 0; k < 6; k++) check += start[k][1] + start[k + 1][1] + end[k + 1][1] + end[k][1]
      })
  }
  return { ms: performance.now() - at, check }
}
for (let r = 0; r < 6; r++) {
  const order = r % 2 ? [false, true] : [true, false],
    runs = order.map(trial)
  assert.equal(runs[0].check, runs[1].check)
  if (r) order.forEach((old, i) => (old ? before : after).push(runs[i].ms))
}
const median = (a: number[]) => a.sort((a, b) => a - b)[a.length >> 1]
console.log(
  JSON.stringify({
    roads: roads.length,
    corners,
    oldHeightQueries: samples,
    newHeightQueries: cached,
    oldMedianMs: median(before),
    newMedianMs: median(after),
  }),
)
