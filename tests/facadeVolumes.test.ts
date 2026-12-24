import test from 'node:test'
import assert from 'node:assert/strict'
import { Batch } from '../src/rendering/geometry'
import { Front } from '../src/rendering/frontage'
import {
  articulatedWall,
  facadePlan,
  roofTriangles,
  streetMassing,
} from '../src/rendering/scenery/facadeVolumes'
const p = { x: 0, z: 0, yaw: 0 }
function firstHit(b: Batch, x: number, y: number) {
  let out = Infinity
  for (let i = 0; i < b.idx.length; i += 3) {
    const [a, q, r] = b.idx.slice(i, i + 3).map((j) => b.pos.slice(3 * j, 3 * j + 3))
    const d = (q[0] - a[0]) * (r[1] - a[1]) - (q[1] - a[1]) * (r[0] - a[0])
    if (Math.abs(d) < 1e-8) continue
    const u = ((x - a[0]) * (r[1] - a[1]) - (y - a[1]) * (r[0] - a[0])) / d
    const v = ((q[0] - a[0]) * (y - a[1]) - (q[1] - a[1]) * (x - a[0])) / d
    if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8)
      out = Math.min(out, a[2] + u * (q[2] - a[2]) + v * (r[2] - a[2]))
  }
  return out
}
test('facade windows have physical recesses and sloping sills, not a backing plane directly behind the glass', () => {
  const b = new Batch()
  articulatedWall(new Front(b, p, 0), [-4, 1], [4, 1], 5, 12, 0x82705d, 15, 2, 2)
  const wall = firstHit(b, 0, 5.25),
    pane = firstHit(b, 0, 6.75)
  assert.ok(Math.abs(wall - 1) < 0.001 && pane > 1.27, [wall, pane].join('/'))
  assert.ok(b.idx.length / 3 < 150)
})
test('four massing families create different actual footprints, curved returns and inward upper terraces', () => {
  const plans = new Set<string>()
  for (let variant = 0; variant < 4; variant++) {
    const plan = facadePlan(22, 24, 0.34, variant)
    plans.add(JSON.stringify(plan.points))
    assert.ok(plan.points.length > 16)
    assert.ok(
      Math.max(...plan.points.map((v) => v[1])) - Math.min(...plan.points.map((v) => v[1])) >= 24 - 0.001,
    )
    const b = new Batch()
    streetMassing(new Front(b, p, 0), 22, 24, 6.84, 45.425, 0x776050, variant, false)
    assert.ok(b.idx.length / 3 < 1700, variant + ' ' + b.idx.length / 3)
    const low = Math.min(...b.pos.filter((_v, i) => i % 3 === 0 && b.pos[i + 1] < 15)),
      top = Math.min(...b.pos.filter((_v, i) => i % 3 === 0 && b.pos[i + 1] > 40))
    assert.ok(top > low + 0.5, variant + ' ' + [top, low])
    for (let i = 0; i < b.pos.length; i += 3) {
      assert.ok(
        Math.abs(b.pos[i]) <= 11.001 && b.pos[i + 2] >= 0.339 && b.pos[i + 2] <= 24.341,
        variant + ' ' + b.pos.slice(i, i + 3),
      )
      assert.ok(![18, 19, 20, 21, 56].includes(b.col[(i / 3) * 4 + 3]))
    }
    // Every top cap vertex follows its actual maximum width; no old full-width
    // floating slab remains across the inset uppermost tower terrace.
    assert.ok(Math.max(...b.pos.filter((_, i) => i % 3 === 0 && b.pos[i + 1] > 45.3)) < 10.35)
  }
  assert.equal(plans.size, 4)
})

test('concave facade roof triangles fit each actual outline with no cap over notches', () => {
  const area = (p: number[][]) =>
    Math.abs(
      p.reduce((n, a, i) => n + a[0] * p[(i + 1) % p.length][1] - a[1] * p[(i + 1) % p.length][0], 0),
    ) / 2
  const inside = (x: number, z: number, p: number[][]) => {
    let yes = false
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (
        p[i][1] > z !== p[j][1] > z &&
        x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
      )
        yes = !yes
    return yes
  }
  for (let k = 0; k < 4; k++)
    for (const w of [16, 20, 24])
      for (const d of [19, 24])
        for (const scale of [1, 0.8, 0.72]) {
          const p = facadePlan(w, d, 0.34, k, scale).points,
            triangles = roofTriangles(p)
          let sum = 0
          for (const t of triangles) {
            const [a, b, c] = t.map((i) => p[i])
            sum += area([a, b, c])
            assert.ok(inside((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, p))
          }
          assert.ok(Math.abs(sum - area(p)) < 0.0001)
        }
})
