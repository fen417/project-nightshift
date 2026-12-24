import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cityLinkStart } from '../shared/cityLinks'
import {
  roads,
  roadNames,
  roadRoles,
  connections,
  junctions,
  distance,
  ground,
  type Pose,
} from '../shared/roads'
import { closest, routeSegments, exits, stops } from '../shared/roadGraph'
import { terrainPoint } from '../src/rendering/streetscape'
import { pavementLift } from '../shared/vehicle/roadSkin'

test('old Liora splines remain byte-for-byte identical; eight new detours and the bay promenade are connected', () => {
  const hash = createHash('sha256')
    .update(JSON.stringify(roads.slice(0, 22).map((r) => r.samples.map((p) => [p.x, p.z]))))
    .digest('hex')
  assert.equal(hash, '2e53218f7f1809eb8097851a2f58b97244eba6c8eab2a925a58b6039980f076a')
  assert.equal(new Set(roadNames).size, roads.length)
  assert.equal(new Set(roadRoles).size, 6)
  assert.equal(roads.length - cityLinkStart, 9)
  const extra = connections.flatMap((entries, i) => (entries.some((v) => v.ri >= cityLinkStart) ? [i] : []))
  assert.equal(extra.length, 27)
  assert.equal(extra.filter((i) => exits(i).length === 4).length, 9)
  for (const i of extra)
    for (const c of connections[i])
      assert.ok(distance(c.road.at(c.s), junctions[i]) < 0.015, 'disconnected junction ' + i)
  for (let ri = cityLinkStart; ri < roads.length; ri++) {
    const r = roads[ri],
      stopsHere = stops[ri]
    assert.ok(
      stopsHere.length >= 2 && stopsHere[0].s < 0.01 && Math.abs(stopsHere.at(-1)!.s - r.length) < 0.01,
      roadNames[ri],
    )
    for (let s = 4; s < r.length; s += 11) {
      const p = r.at(s)
      assert.ok(pavementLift(p.x, p.z) > 0)
      assert.equal(closest(p, ri).ri, ri)
      // No floating new streets across the marina or the old dock basin.
      assert.ok(
        ground(p.x, p.z) - terrainPoint(p.x, p.z) < 1.6,
        roadNames[ri] + ' above water/terrain at ' + s,
      )
    }
  }
  const across = routeSegments({ ri: 14, s: roads[14].knots[6] }, { ri: 5, s: roads[5].knots[1] })
  assert.ok(across.some((s) => s.ri === cityLinkStart + 1))
  assert.ok(across.reduce((a, b) => a + b.length, 0) < 1150)
})

// Audit every crossing of the actual piecewise-linear simulation centrelines.
// No crossing made by a new curve may look like a crossroads yet be invisible to GPS/traffic.
test('all physical centreline intersections with a new street are represented by exactly one node', () => {
  function cross(a: Pose, b: Pose, c: Pose, d: Pose) {
    const x = b.x - a.x,
      z = b.z - a.z,
      u = d.x - c.x,
      v = d.z - c.z
    const den = x * v - z * u
    if (Math.abs(den) < 1e-9) return
    const f = ((c.x - a.x) * v - (c.z - a.z) * u) / den,
      g = ((c.x - a.x) * z - (c.z - a.z) * x) / den
    if (f < -1e-7 || f > 1 + 1e-7 || g < -1e-7 || g > 1 + 1e-7) return
    return { x: a.x + x * f, z: a.z + z * f, yaw: 0 }
  }
  for (let i = cityLinkStart; i < roads.length; i++) {
    const a = roads[i].samples
    for (let j = 0; j < i; j++) {
      const b = roads[j].samples,
        nodes = connections.flatMap((n, k) =>
          n.some((p) => p.ri === i) && n.some((p) => p.ri === j) ? [junctions[k]] : [],
        )
      for (let k = 1; k < a.length; k++) {
        const p = a[k - 1],
          q = a[k],
          xlo = Math.min(p.x, q.x) - 0.01,
          xhi = Math.max(p.x, q.x) + 0.01,
          zlo = Math.min(p.z, q.z) - 0.01,
          zhi = Math.max(p.z, q.z) + 0.01
        for (let l = 1; l < b.length; l++) {
          const c = b[l - 1],
            d = b[l]
          if (
            Math.max(c.x, d.x) < xlo ||
            Math.min(c.x, d.x) > xhi ||
            Math.max(c.z, d.z) < zlo ||
            Math.min(c.z, d.z) > zhi
          )
            continue
          const at = cross(p, q, c, d)
          if (at)
            assert.equal(
              nodes.filter((n) => distance(n, at) < 0.03).length,
              1,
              'unmapped ' + i + '/' + j + ' at ' + at.x + ',' + at.z,
            )
        }
      }
    }
  }
})
