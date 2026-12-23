import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import {
  lumenBendArcs,
  lumenBends,
  lumenBlocks,
  lumenCornerRoad,
  lumenFirstRoad,
  lumenRoads,
} from '../shared/lumen'
import { distance, clamp, angle, roads, roadLayer, areaOf, connections, junctions } from '../shared/roads'
import { directions, type Address, exits, signalized } from '../shared/roadGraph'
import { pavementLift } from '../shared/vehicle/roadSkin'
import { stock } from '../shared/catalog'
import { Session } from '../shared/session'
import { idle } from '../shared/physics'
import { fresh, decodeProfile, parseSave, exportSave } from '../src/profiles/codec'
before(async () => {
  await R.init()
})

test('12 city blocks, no old street under the new grid, centre clearances and saveable road IDs', () => {
  assert.equal(lumenBlocks.length, 12)
  assert.equal(lumenRoads.length, 11)
  assert.equal(roads.length, 33)
  for (const block of lumenBlocks) {
    for (const x of [block.x0, block.x1])
      for (const z of [block.z0, block.z1]) {
        const p = { x, z, yaw: 0 }
        const gap = Math.min(...roads.map((road) => road.nearest(p).d - road.halfWidth))
        assert.ok(gap >= 5.99, 'insufficient pavement, ' + block.id)
        assert.ok(
          roads.slice(0, lumenFirstRoad).every((road) => road.nearest(p).d > 80),
          'old street intrudes',
        )
      }
  }
  for (let ri = lumenFirstRoad; ri < roads.length; ri++) {
    const r = roads[ri]
    const street = { ri, s: r.length * 0.35, dir: -1 }
    const profile = decodeProfile({ ...fresh(), street })!
    assert.deepEqual(parseSave(exportSave(profile))!.street, street)
    for (let s = 0; s < r.length; s += 5) {
      const p = r.at(s)
      assert.equal(areaOf(ri, s), 3)
      assert.ok(pavementLift(p.x, p.z) >= roadLayer(ri) - 0.000001)
    }
  }
  assert.deepEqual(
    connections.slice(-2).map((row) => row.map((v) => v.ri)),
    [
      [21, 31],
      [17, 32],
    ],
  )
  const newNodes = connections.slice(39)
  assert.deepEqual([newNodes.length, newNodes.filter((_, i) => !signalized[i + 39]).length], [22, 4])
  for (let i = 39; i < connections.length; i++)
    for (const arm of exits(i)) assert.ok(distance(roads[arm.ri].at(arm.s), junctions[i]) < 0.001)
  for (const bend of lumenBends) {
    assert.equal(lumenCornerRoad(bend.x + bend.dx * 0.3, bend.z + bend.dz * 0.4), bend.road)
    assert.ok(pavementLift(bend.x + bend.dx * 0.3, bend.z + bend.dz * 0.4) >= roadLayer(bend.road))
    assert.equal(lumenCornerRoad(bend.x + bend.dx * 0.9, bend.z + bend.dz * 0.9), -1)
  }
  assert.equal(lumenBendArcs.length, 32)
})

// Drive the real fixed-step Rapier player (no teleport or recovery). Independently
// exercise both gateways and a set of cross streets in both directions. The separate
// full traffic matrix tests every legal movement with the largest civilian hull.
test('stock player drives from the quarry into Lumen and exits into the old foundry, then back', (t) => {
  const entry = { ri: 21, s: roads[21].knots[3] - 86 },
    dest = { ri: 17, s: roads[17].knots[15] + 69 }
  const across = (from: Address, to: Address, via: Address) => {
    const guides = [directions(from, via), directions(via, to)]
    const start = guides[0].path.at(0)
    const session = new Session(stock(0), 'Balanced', 0, undefined, false, start)
    try {
      let metres = 0,
        maxImpact = 0,
        maxDeviation = 0
      for (const g of guides) {
        const path = g.path
        let reached = false
        for (let i = 0; i < 20000; i++) {
          const c = session.player,
            loc = path.nearest(c),
            v = Math.max(0, c.speed)
          const aim = path.at(loc.s + Math.min(8, 3.4 + v * 0.23))
          const error = angle(Math.atan2(aim.x - c.x, aim.z - c.z) - c.yaw)
          const bend = Math.max(
            Math.abs(angle(path.at(loc.s + 17).yaw - path.at(loc.s + 2).yaw)),
            Math.abs(angle(path.at(loc.s + 10).yaw - path.at(loc.s).yaw)),
          )
          const target = Math.min(15, 5.8 / Math.sqrt(Math.max(0.01, bend)))
          session.tick({
            ...idle,
            gas: clamp((target - v) * 0.5),
            brake: clamp((v - target) * 0.5),
            steer: clamp(error * 2.4, -1, 1),
          })
          maxDeviation = Math.max(maxDeviation, loc.d)
          maxImpact = Math.max(maxImpact, c.collision)
          if (path.length - loc.s < 3.8 && loc.d < 4) {
            reached = true
            break
          }
        }
        assert.ok(reached, 'could not reach end of ' + JSON.stringify(g.route))
        metres += path.length
      }
      t.diagnostic(
        'Route ' +
          from.ri +
          ' → ' +
          to.ri +
          ' via plaza: ' +
          metres.toFixed(0) +
          'm, max deviation ' +
          maxDeviation.toFixed(2) +
          'm, collision Δv ' +
          maxImpact.toFixed(2) +
          'm/s',
      )
      assert.ok(maxImpact < 1.6, 'collision ' + maxImpact)
      assert.ok(maxDeviation < 4, 'path error ' + maxDeviation)
      assert.ok(metres > 800 && session.distance > metres * 0.95)
    } finally {
      session.dispose()
    }
  }
  const plaza = { ri: 24, s: 346 }
  across(entry, dest, plaza)
  across(dest, entry, plaza)
})
