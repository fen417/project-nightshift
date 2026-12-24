import assert from 'node:assert/strict'
import test from 'node:test'
import { isLumenRoad, lumenWalk } from '../shared/lumen'
import { ground, roads } from '../shared/roads'
import { Batch } from '../src/rendering/geometry'
import { horizon } from '../src/rendering/scenery/horizon'
import { backdrop, terrainPoint } from '../src/rendering/streetscape'

// Compare projected triangle *interiors*, not just backdrop vertices. At a
// mountain foot all its corners can be off-road while its face bisects a block.
type P = [number, number]
const streets = roads.filter((_, id)=>isLumenRoad(id))
const bounds = { l: Infinity, r: -Infinity, b: Infinity, t: -Infinity }
for (const r of streets)
  for (const p of r.samples) {
    const w = r.halfWidth + lumenWalk + 1
    bounds.l = Math.min(bounds.l, p.x - w)
    bounds.r = Math.max(bounds.r, p.x + w)
    bounds.b = Math.min(bounds.b, p.z - w)
    bounds.t = Math.max(bounds.t, p.z + w)
  }
// This box includes every lane edge, shop, parcel, pavement and both accesses.
const box: P[] = [
  [bounds.l, bounds.b],
  [bounds.r, bounds.b],
  [bounds.r, bounds.t],
  [bounds.l, bounds.t],
]
function minGap(mesh: Batch, start = 0) {
  let gap = Infinity
  for (let i = start; i < mesh.idx.length; i += 3) {
    const tri: P[] = mesh.idx.slice(i, i + 3).map((k) => [mesh.pos[k * 3], mesh.pos[k * 3 + 2]])
    // Normalized separating axes of the rectangle and real indexed triangle.
    // A positive projection gap lower-bounds the true planar distance.
    const axes: P[] = [
      [1, 0],
      [0, 1],
    ]
    for (let e = 0; e < 3; e++) {
      const a = tri[e],
        b = tri[(e + 1) % 3],
        x = b[1] - a[1],
        z = a[0] - b[0],
        len = Math.hypot(x, z)
      if (len > 1e-8) axes.push([x / len, z / len])
    }
    let best = 0
    for (const [x, z] of axes) {
      const u = box.map((p) => p[0] * x + p[1] * z),
        v = tri.map((p) => p[0] * x + p[1] * z)
      best = Math.max(best, Math.min(...v) - Math.max(...u), Math.min(...u) - Math.max(...v))
    }
    gap = Math.min(gap, best)
  }
  return gap
}

test('all three skyline skirts, terrain rim/HLOD and actual 16 m terrain triangles clear the Lumen district', (t) => {
  const ring = new Batch()
  backdrop(ring)
  const start = ring.idx.length - 3 * 128 * 6
  const gap = minGap(ring, start)
  // The problem face reached 190.7 m above the west edge of road #26 pre-fix.
  assert.ok(gap > 185, 'mountain cuts into the district: ' + gap)
  let rimGap = Infinity,
    sides = 0
  horizon({
    far(mesh) {
      rimGap = Math.min(rimGap, minGap(mesh))
      sides++
    },
  })
  assert.equal(sides, 4)
  assert.ok(rimGap > 58, 'outer terrain reaches Lumen: ' + rimGap)
  // In all unaffected compass directions, verify every ring retains the old
  // radius and the exact closing seam. No changes to the east/waterfront.
  for (let r = 0; r < 3; r++)
    for (let n = -64; n < 64; n++) {
      const a = ring.idx[start + (r * 128 + n + 64) * 6] * 3
      if (Math.abs(n + 48.5) >= 14)
        assert.ok(Math.abs(Math.hypot(ring.pos[a] - 225, ring.pos[a + 2]) - (2035 + 128 * r)) < 1e-7)
      if (n === -64) {
        const end = ring.idx[start + (r * 128 + 127) * 6 + 1] * 3
        for (let k = 0; k < 3; k++) assert.ok(Math.abs(ring.pos[a + k] - ring.pos[end + k]) < 1e-7)
      }
    }
  // The underlying tessellation is baked in 16m squares, diagonal SW to NE.
  // Verify lane and kerb contact everywhere against the interpolated mesh.
  function terrain(x: number, z: number) {
    const a = Math.floor(x / 16) * 16,
      b = Math.floor(z / 16) * 16,
      u = (x - a) / 16,
      v = (z - b) / 16
    const w = terrainPoint(a, b),
      c = terrainPoint(a + 16, b + 16)
    return u >= v
      ? w * (1 - u) + terrainPoint(a + 16, b) * (u - v) + c * v
      : w * (1 - v) + terrainPoint(a, b + 16) * (v - u) + c * u
  }
  let minBelow = Infinity,
    count = 0
  for (const road of streets)
    for (let s = 0; s < road.length + 3; s += 3) {
      const q = road.at(Math.min(s, road.length))
      for (const cross of [-1, -0.5, 0, 0.5, 1]) {
        const lane = cross * (road.halfWidth + lumenWalk),
          x = q.x + lane * Math.cos(q.yaw),
          z = q.z - lane * Math.sin(q.yaw)
        minBelow = Math.min(minBelow, ground(x, z) - terrain(x, z))
        count++
      }
    }
  assert.ok(minBelow > 0.6, 'terrain projects through roads: ' + minBelow)
  t.diagnostic(
    'continuous planar clearance: ridge ≥' +
      gap.toFixed(2) +
      'm; rim/HLOD ≥' +
      rimGap.toFixed(2) +
      'm; interpolated terrain below roads ≥' +
      minBelow.toFixed(3) +
      'm (' +
      count +
      ' probes)',
  )
})
