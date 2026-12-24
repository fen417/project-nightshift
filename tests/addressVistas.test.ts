import test from 'node:test'
import assert from 'node:assert/strict'
import { roads, ground } from '../shared/roads'
import { Batch } from '../src/rendering/geometry'
import { Front, roofFamily } from '../src/rendering/frontage'
import { lot } from '../src/rendering/streetscape'
import { addressVista, vistaIds, type VistaId } from '../src/rendering/scenery/addressVistas'
import { resortLots } from '../src/rendering/scenery/coastalResort'

// Circle containing each convex quad (and both triangles of a twisted
// panel). This lower bound tests the entire projection against the polyline,
// rather than just checking that the centre or vertices are outside a road.
function margin(b: Batch, graph = roads) {
  let closest = Infinity
  for (let i = 0; i < b.pos.length; i += 12) {
    const v = b.pos.slice(i, i + 12),
      x = (v[0] + v[3] + v[6] + v[9]) / 4,
      z = (v[2] + v[5] + v[8] + v[11]) / 4
    const r = Math.max(...[0, 3, 6, 9].map((j) => Math.hypot(v[j] - x, v[j + 2] - z)))
    for (const road of graph)
      closest = Math.min(closest, road.nearest({ x, z, yaw: 0 }).d - road.halfWidth - r)
  }
  return closest
}

test('nine district cues: bounded shared-batch geometry above occupied structures, off every drivable road', async (t) => {
  const extra = process.env.NIGHTSHIFT_ART_GRAPH
  const graph: typeof roads = extra ? (await import(extra)).roads : roads
  const cues = new Map<VistaId, Batch>()
  for (const [id, ri, station, side, kind] of [
    ['astra', 0, 24, -1, 'cinema'],
    ['grand', 0, 24, 1, 'hotel'],
    ['clock', 0, 360, -1, 'terminal'],
  ] as const) {
    const host = new Batch()
    const assigned = lot(host, ri, station, side, (p) => {
      assert.equal(p.kind, kind)
      const mesh = new Batch(),
        a = new Front(mesh, p.p)
      const floor = id === 'astra' ? 13.9 : id === 'grand' ? Math.max(39, p.height) + 2.055 : 17.25
      addressVista(a, id, floor)
      p.parcel?.conform(mesh, 0)
      cues.set(id, mesh)
    })
    assert.equal(assigned, kind, id + ' requires an admitted host in the real city build')
    const mesh = cues.get(id)!
    assert.ok(mesh, id)
    // The cue is the first part of these three far-shell batches. Proves
    // that low and high don't depend on a streamed overlay to see them.
    assert.deepEqual(host.pos.slice(0, mesh.pos.length), mesh.pos, id + ' resident on host')
  }

  const located = (id: VistaId, x: number, z: number, yaw: number, floor: number, baseY = ground(x, z)) => {
    const b = new Batch()
    addressVista(new Front(b, { x, z, yaw }, baseY), id, floor)
    cues.set(id, b)
  }
  for (const [id, n] of [
    ['sails', 4],
    ['wintergarden', 12],
  ] as const) {
    const lot = resortLots[n]
    located(id, -1100, lot.z, Math.PI / 2, lot.height)
  }
  located('signal', 247, -581, Math.PI, 27.135, -3.4)
  located('meridian', 175, 1196, Math.PI * 0.34, 7, ground(155, 1272) + 12)
  located('gates', 1608, 285, Math.PI / 2, 18, 24.39)

  located('furnace', 230, -1319, Math.PI, 5)

  let total = 0
  for (const id of vistaIds) {
    const b = cues.get(id)!
    assert.ok(b.pos.every(Number.isFinite) && b.norm.every(Number.isFinite), id)
    assert.equal(b.pos.length, b.norm.length)
    assert.ok(b.idx.every((i) => i >= 0 && i < b.pos.length / 3))
    const tris = b.idx.length / 3,
      d = margin(b, graph)
    assert.ok(tris > 0 && tris <= 320, id + ' triangle budget: ' + tris)
    total += tris
    t.diagnostic(id + ': ' + tris + ' triangles; conservative carriageway margin ' + d.toFixed(2) + ' m')
    assert.ok(d > 0.5, id + ' crosses road clearance: ' + d)
  }
  assert.ok(total <= 1300, 'citywide silhouette budget: ' + total)
  t.diagnostic('whole city: ' + total + ' triangles; ' + graph.length + ' roads audited')
})

test('ordinary street roof families have readable silhouettes without increasing the old six-quad budget', () => {
  const signatures = new Set<string>()
  for (const ri of [0, 1, 5, 6, 9, 11, 13])
    for (let index = 0; index < 10; index++) {
      const b = new Batch()
      roofFamily(new Front(b, { x: 0, z: 0, yaw: 0 }, 0), 20, 18, 24, ri, index)
      assert.ok(b.idx.length / 3 <= 12)
      for (let i = 0; i < b.pos.length; i += 3) {
        assert.ok(
          Math.abs(b.pos[i]) < 5.6 && b.pos[i + 2] >= 6.6 && b.pos[i + 2] <= 18.1,
          'stays on raised central roof',
        )
        assert.ok(b.pos[i + 1] >= 18 && b.pos[i + 1] <= 22.31)
      }
      signatures.add(JSON.stringify(b.pos))
    }
  assert.ok(signatures.size >= 7, 'flat, clerestory, lantern and hipped families on the actual streets')
})
