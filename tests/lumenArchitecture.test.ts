import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lumenParcels, type LumenBlockLike } from '../shared/lumenParcels'
import { Batch } from '../src/rendering/geometry'
import { Front } from '../src/rendering/frontage'
import { buildLumenShell, registerLumenArchitecture } from '../src/rendering/scenery/lumenArchitecture'
import { lumenFacadeDetail } from '../src/rendering/scenery/lumenMasonry'
import type { DetailRecipe } from '../src/rendering/detailStream'

// Exercise the *layout*, not a list of hard-coded streets. Sizes span the
// production blocks, including the recessed north edge of the civic plaza.
const blocks: LumenBlockLike[] = []
for (let row = 0; row < 3; row++)
  for (let col = 0; col < 4; col++) {
    const x = -1400 + col * 160,
      z = -1400 + row * 100
    blocks.push({ id: 'b' + row + col, row, col, x0: x, x1: x + 98 + 10 * col, z0: z, z1: z + 60 + row })
  }
const parcels = lumenParcels(blocks)
test('Lumen lots partition all four street faces; landmark and arcade identities are stable', () => {
  assert.deepEqual(parcels, lumenParcels(blocks))
  assert.equal(new Set(parcels.map((p) => p.id)).size, parcels.length)
  assert.equal(new Set(parcels.map((p) => p.style)).size, 7)
  assert.equal(parcels.filter((p) => p.height >= 85).length, 2)
  assert.ok(parcels.some((p) => p.forecourt > 6))
  for (const b of blocks) {
    const plots = parcels.filter((p) => p.block === b.id)
    assert.equal(new Set(plots.map((p) => p.side)).size, 4)
    const boxes = plots.map((p) => {
      const pa = new Front(new Batch(), p.front, 0)
      const pts = [-1, 1].flatMap((sign) => [0, p.depth].map((z) => pa.at((sign * p.width) / 2, 0, z)))
      const xs = pts.map((q) => q[0]),
        zs = pts.map((q) => q[2])
      return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    })
    for (const [i, q] of boxes.entries())
      for (const r of boxes.slice(i + 1)) {
        const dx = Math.min(q[1], r[1]) - Math.max(q[0], r[0]),
          dz = Math.min(q[3], r[3]) - Math.max(q[2], r[2])
        assert.ok(Math.min(dx, dz) < -0.16, 'lot intersection ' + b.id)
      }
  }
})
test('resident geometry and three additive tiers fit design envelopes; shop bays stay open', () => {
  for (const p of parcels) {
    const c = Math.cos(p.front.yaw),
      s = Math.sin(p.front.yaw)
    for (let t = 0; t < 4; t++) {
      const b = new Batch(),
        a = new Front(b, p.front, p.baseY)
      if (t === 0) buildLumenShell(b, p)
      else lumenFacadeDetail(a, p, t as 1 | 2 | 3)
      assert.ok(b.idx.length > 0 && b.idx.length / 3 < 920, p.id + ' tier ' + t + ' cost ' + b.idx.length / 3)
      let highest = -Infinity
      for (let i = 0; i < b.pos.length; i += 3) {
        const dx = b.pos[i] - p.front.x,
          dz = b.pos[i + 2] - p.front.z
        const x = dx * c - dz * s,
          z = dx * s + dz * c,
          y = b.pos[i + 1] - p.baseY
        assert.ok([x, y, z].every(Number.isFinite))
        assert.ok(
          Math.abs(x) <= p.width * 0.5 + 0.01 && z <= p.depth + 0.01 && z >= -p.forecourt - 0.01,
          p.id + ' / ' + p.style + '/' + t + ' ' + [x, y, z] + ' outside ' + [p.width, p.depth],
        )
        highest = Math.max(highest, y)
      }
      if (!t) {
        assert.ok(highest + 0.001 >= p.height)
        const firstBase = Math.min(...b.pos.filter((_, i) => i % 3 === 1))
        assert.ok(firstBase <= p.baseY - 1.095, p.id + ' foundation must reach below side-lot terrain')
        // AXZ/Y face test: all triangles meeting the 0.45–4.5m retail opening
        // must stay inside the jambs or behind the 2.15m deep shop display.
        for (let i = 0; i < b.idx.length; i += 3) {
          const points = b.idx.slice(i, i + 3).map((v) => {
            const dx = b.pos[v * 3] - p.front.x,
              dz = b.pos[v * 3 + 2] - p.front.z
            return [dx * c - dz * s, b.pos[v * 3 + 1] - p.baseY, dx * s + dz * c]
          })
          if (
            points.every((q) => q[1] < 0.45) ||
            points.every((q) => q[1] > 4.5) ||
            points.every((q) => q[2] >= 2.15)
          )
            continue
          assert.ok(
            points.every((q) => q[0] <= -p.width / 2 + 0.55) ||
              points.every((q) => q[0] >= p.width / 2 - 0.55),
            p.id + ' blocked retail',
          )
        }
      }
    }
  }
})
test('street-sized batches stream deterministic additive detail and no detail on Low', () => {
  let resident = 0,
    tris = 0,
    maxGroup = 0
  const recipes: DetailRecipe[] = []
  registerLumenArchitecture(
    {
      far(b) {
        resident++
        tris += b.idx.length / 3
      },
      detail: (r) => recipes.push(r),
    },
    parcels,
  )
  assert.equal(resident, 48)
  assert.equal(recipes.length, 144)
  assert.ok(tris < 40000)
  for (const r of recipes) {
    const b = new Batch()
    r.build(b, new Batch())
    maxGroup = Math.max(maxGroup, b.idx.length / 3)
    assert.ok(r.minTier > 0)
    for (let i = 0; i < b.pos.length; i += 3)
      assert.ok(Math.hypot(b.pos[i] - r.x, b.pos[i + 2] - r.z) <= r.radius + 0.01, r.id)
  }
  assert.ok(maxGroup < 3400)
})

test('coplanar neighbours light different rooms without shifting the glazing grid', () => {
  const p = parcels.find((p) => p.style === 'blade')!
  const left = new Batch(),
    right = new Batch()
  buildLumenShell(left, { ...p, front: { x: 25, z: 71, yaw: 0 } })
  buildLumenShell(right, { ...p, front: { x: 61, z: 71, yaw: 0 } })
  assert.equal(left.idx.length, right.idx.length)
  let changed = 0
  for (let i = 0; i < left.col.length / 4; i++) {
    const k = left.col[i * 4 + 3]
    if (k !== 1 && k !== 22) continue
    const delta = (right.uv[2 * i] - left.uv[2 * i]) * (k === 1 ? 0.54 : 0.58)
    assert.ok(Math.abs(delta - Math.round(delta)) < 1e-8)
    assert.equal(left.uv[2 * i + 1], right.uv[2 * i + 1])
    if (Math.abs(delta) > 0.99) changed++
  }
  assert.ok(changed > 80)
})
