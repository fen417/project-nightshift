import test from 'node:test'
import assert from 'node:assert/strict'
import { lumenBlocks, lumenZ, lumenX, lumenRoads, inLumen } from '../shared/lumen'
import { lumenParcels } from '../shared/lumenParcels'
import { connections, roads } from '../shared/roads'
import { routeSegments, exits } from '../shared/roadGraph'
import { lumenCivic } from '../src/rendering/scenery/lumenCivic'
import { roofBottom, roofLeft, roofSize } from '../shared/shelter'

test('31 occupied blocks step around the foundry; the four gateways lead to the old city independently', () => {
  const oldArea = (lumenX[4] - lumenX[0]) * (lumenZ[3] - lumenZ[0])
  const area = lumenBlocks.reduce((a, b) => {
    const [s, n, w, e] = b.edges.map((id) => lumenRoads[id - 22].width)
    return a + (b.x1 - b.x0 + 12 + w + e) * (b.z1 - b.z0 + 12 + s + n)
  }, 0)
  assert.ok(area / oldArea > 2.75 && area / oldArea < 2.85)
  const parcels = lumenParcels(lumenBlocks)
  assert.equal(new Set(parcels.map((p) => p.block)).size, 31)
  assert.equal(new Set(parcels.map((p) => p.id)).size, 225)
  for (const b of lumenBlocks) {
    assert.ok(inLumen((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2))
    assert.ok(
      b.x0 > roofLeft && b.z0 > roofBottom && b.x1 < roofLeft + roofSize && b.z1 < roofBottom + roofSize,
    )
  }
  assert.ok(!inLumen(-580, -1220), 'no grid painted across the foundry')
  for (const [ri, legacy, k] of [
    [31, 21, 3],
    [32, 17, 15],
    [43, 21, 4],
    [44, 17, 13],
  ]) {
    const end = roads[ri].length
    const connectionsAt = connections.filter((c) => c.some((q) => q.ri === ri && Math.abs(q.s - end) < 0.01))
    assert.equal(connectionsAt.length, 1)
    const conn = connectionsAt[0]
    assert.ok(conn.some((q) => q.ri === legacy && Math.abs(q.s - roads[legacy].knots[k]) < 0.01))
    assert.ok(exits(conn[0].node).length >= 3)
    for (const dir of [-1, 1]) {
      const path = routeSegments({ ri, s: end - 30 }, { ri: legacy, s: roads[legacy].knots[k] + dir * 35 })
      assert.deepEqual(
        path.map((p) => p.ri),
        [ri, legacy],
      )
    }
  }
})

test('civic silhouettes occupy the assigned open blocks, do not overhang a neighbouring road', () => {
  const names: string[] = []
  lumenCivic({
    far(mesh, name) {
      const block = lumenBlocks.find(
        (b) => b.row === (names.length ? 6 : 5) && b.col === (names.length ? 0 : 3),
      )!
      assert.ok(mesh.idx.length / 3 < 1800)
      let highest = 0
      for (let i = 0; i < mesh.pos.length; i += 3) {
        const [x, y, z] = mesh.pos.slice(i, i + 3)
        highest = Math.max(highest, y)
        assert.ok(
          x >= block.x0 - 0.001 && x <= block.x1 + 0.001 && z >= block.z0 - 0.001 && z <= block.z1 + 0.001,
        )
      }
      assert.ok(highest > (names.length ? 8 : 26))
      names.push(name)
    },
  })
  assert.deepEqual(names, ['Люмен · Дом парусов', 'Люмен · Южные сады'])
})

test('saved station and lane on the eleven original Lumen roads have not moved', () => {
  // Both extended boulevards keep their original west entrance as station 0.
  // Drive the whole old segment, not just its surviving endpoints.
  for (const [ri, z] of [
    [22, -1460],
    [23, -1372],
  ]) {
    for (let s = 0; s <= 592; s += 1)
      for (const lane of [-4, 0, 4]) {
        const p = roads[ri].at(s, lane)
        assert.ok(Math.abs(p.x - (-1436 + s)) < 1e-8)
        assert.ok(Math.abs(p.z - (z - lane)) < 1e-8)
        assert.ok(Math.abs(p.yaw - Math.PI / 2) < 1e-8)
      }
  }
  assert.deepEqual(
    roads.slice(24, 31).map((r) => Math.round(r.length)),
    [592, 592, 276, 276, 276, 276, 276],
  )
  assert.deepEqual(
    [31, 32].map((ri) => lumenRoads[ri - 22].points.at(-1)),
    [
      [-1114, -1043],
      [-661, -1197],
    ],
  )
})
