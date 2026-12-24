import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Road, roads, clamp, mix, random, type Pose } from '../shared/roads'
import { openEdge } from '../shared/roadGraph'

// Independent full segment scan, including canonical tie order at a seam/crossing.
function exhaustive(r: Road, p: Pose) {
  let best = Infinity,
    s = 0
  for (let i = 1; i < r.samples.length; i++) {
    const a = r.samples[i - 1],
      b = r.samples[i],
      dx = b.x - a.x,
      dz = b.z - a.z
    const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))
    const d = (a.x + t * dx - p.x) ** 2 + (a.z + t * dz - p.z) ** 2
    if (d < best) {
      best = d
      s = mix(a.s, b.s, t)
    }
  }
  const q = r.at(s)
  return { s, d: Math.sqrt(best), lane: (p.x - q.x) * Math.cos(q.yaw) - (p.z - q.z) * Math.sin(q.yaw) }
}
test('hierarchical projection matches every bit of ascending segment projection (seams, knots, far poses)', () => {
  const rng = random(127)
  for (const r of [
    ...roads,
    new Road(
      [
        [-10, -10],
        [10, 10],
        [-10, 10],
        [10, -10],
      ],
      false,
      1,
    ),
  ]) {
    const pp = [r.at(0), r.at(r.length), { x: 0, z: 0, yaw: 0 }]
    for (let i = 0; i < 32; i++) pp.push(r.at(rng() * r.length, (rng() - 0.5) * 2.5 * r.halfWidth))
    for (let i = 0; i < 8; i++) pp.push({ x: rng() * 4800 - 2400, z: rng() * 4300 - 2150, yaw: 0 })
    for (const p of pp) assert.deepEqual(r.nearest(p), exhaustive(r, p))
  }
})

function fullOpenEdge(p: Pose, own: Road) {
  return roads.some((r) => {
    if (r === own) return false
    const loc = r.nearest(p)
    if (loc.d > r.halfWidth + 0.55) return false
    if (!r.loop && (loc.s < 0.001 || loc.s > r.length - 0.001)) {
      const q = r.at(loc.s)
      const along = (p.x - q.x) * Math.sin(q.yaw) + (p.z - q.z) * Math.cos(q.yaw)
      if ((loc.s < 0.001 ? -along : along) > 1) return false
    }
    return true
  })
}
test('road extent rejection preserves near-curb openings on all roads', () => {
  for (const road of roads)
    for (const s of [...road.knots, road.length]) {
      for (const side of [-1, 1]) {
        const p = road.at(s, side * road.halfWidth)
        assert.equal(openEdge(p, road), fullOpenEdge(p, road))
      }
    }
})
