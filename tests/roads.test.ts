import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { cityLinkStart } from '../shared/cityLinks'
import { connections, distance, junctions, roads } from '../shared/roads'
import { closest, directions, exits, GPS, routeSegments } from '../shared/roadGraph'
import { facilities, entrance, curbs, edge } from '../shared/curbs'
import { stock } from '../shared/catalog'
import { idle } from '../shared/physics'
import { Session } from '../shared/session'
before(async () => {
  await R.init()
})
test('connected street graph, all waypoints and driveable shoulders', () => {
  assert.equal(roads.length, cityLinkStart + 9)
  assert.ok(roads.reduce((d, r) => d + r.length, 0) > 29400)
  for (const [id, c] of connections.entries()) {
    assert.ok(exits(id).length >= 2) // Includes four explicitly contained two-arm perimeter bends.
    for (const port of c) assert.ok(distance(port.road.at(port.s), junctions[id]) < 0.05, 'node ' + id)
  }
  for (const [i, section] of curbs.entries()) {
    assert.ok(section.length > 0)
    for (const { a } of section) {
      assert.ok(roads[i].nearest(a).d > roads[i].halfWidth - 0.2, 'unexpected curb on road ' + i)
      for (const [j, r] of roads.entries()) {
        if (j === i) continue
        const q = r.nearest(a)
        if (q.s < 0.02 || q.s > r.length - 0.02) continue
        assert.ok(q.d > r.halfWidth - 1.6, 'barrier ' + i + ' crosses ' + j + ' at ' + q.s)
      }
    }
  }
  for (const stop of facilities) {
    assert.ok(Math.abs(edge(stop.ri, stop.s, stop.side)) > roads[stop.ri].halfWidth + 4)
    assert.equal(closest(entrance(stop.ri, stop.s, stop.side)).ri, stop.ri)
  }
})
test('bidirectional navigation between all streets, short way around wrap, rerouting on detour', () => {
  let comparisons = 0
  for (const [i, a] of roads.entries())
    for (const [j, b] of roads.entries()) {
      const start = { ri: i, s: a.length * 0.315 },
        goal = { ri: j, s: b.length * 0.64 }
      const route = directions(start, goal)
      assert.ok(distance(a.at(start.s), route.path.at(0)) < 0.2)
      assert.ok(distance(b.at(goal.s), route.path.at(route.path.length)) < 0.2)
      const length = route.route.reduce((v, q) => v + q.length, 0)
      assert.ok(Math.abs(length - routeSegments(goal, start).reduce((v, q) => v + q.length, 0)) < 0.02)
      for (let s = 0; s < route.path.length; s += 4) {
        const p = route.path.at(s),
          q = closest(p)
        assert.ok(q.d < roads[q.ri].halfWidth - 1.25, 'turn cuts into sidewalk ' + i + ' → ' + j)
      }
      comparisons++
    }
  assert.equal(comparisons, roads.length ** 2)
  const gps = new GPS()
  gps.target({ ri: 0, s: 5 })
  gps.update(roads[0].at(-9), 0)
  assert.ok(Math.abs(gps.guide!.remaining - 14) < 0.2)
  gps.update(roads[3].at(650), 1)
  assert.ok(gps.guide!.remaining > 600 && gps.guide!.route[0].ri === 3)
})
test('civilian traffic clears intersections and keeps separation for three minutes', () => {
  const s = new Session(stock(), 'Balanced', 2, undefined, true)
  try {
    const cars = s.traffic!.drivers
    let min = Infinity,
      maxWait = 0
    const visited = new Set<number>()
    for (let i = 0; i < 18000; i++) {
      s.tick(idle)
      if (i % 25) continue
      for (const [j, d] of cars.entries()) {
        visited.add(d.ri)
        maxWait = Math.max(d.wait, maxWait)
        for (let k = 0; k < j; k++) min = Math.min(min, distance(cars[k].c, d.c))
      }
    }
    console.log({ cars: cars.length, visited: visited.size, min, maxWait })
    assert.equal(visited.size, roads.length)
    assert.ok(maxWait < 48 && min > 3.3 && cars.every((d) => d.covered > 500))
  } finally {
    s.dispose()
  }
})
