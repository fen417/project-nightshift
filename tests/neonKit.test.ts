import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dimensions, models, stock, wheelRadius } from '../shared/catalog'
import profiles from '../shared/bodyProfiles.json'
import { neonPresets, variants } from '../shared/customization'
import { Batch } from '../src/rendering/geometry'
import { appendNeonKit, hasNeonKit, NEON_EMITTER, neonParts, neonRails } from '../src/rendering/neonKit'
import { trafficShell } from '../src/rendering/trafficShell'
import { decodeShell, type VehicleAsset } from '../src/rendering/glb'
import { policeVisualBuild } from '../src/rendering/policeAppearance'

// Vertical ray into the real GLB's enabled parts at an attachment tab. A
// mounting point is not allowed to float outside the lower body/sill return.
function lowerHit(asset: VehicleAsset, x: number, z: number, enabled: Set<string>) {
  let hit = Infinity
  for (const part of asset) {
    const [option] = part.name.includes('__') ? part.name.split('__') : ['']
    if (!enabled.has(option)) continue
    const p = part.positions
    for (let j = 0; j < part.indices.length; j += 3) {
      const a = part.indices[j] * 3,
        b = part.indices[j + 1] * 3,
        c = part.indices[j + 2] * 3
      const dx = p[b] - p[a],
        dz = p[b + 2] - p[a + 2],
        ex = p[c] - p[a],
        ez = p[c + 2] - p[a + 2]
      const det = dx * ez - dz * ex
      if (Math.abs(det) < 1e-9) continue
      const qx = x - p[a],
        qz = z - p[a + 2]
      const u = (qx * ez - qz * ex) / det,
        v = (dx * qz - dz * qx) / det
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue
      hit = Math.min(hit, p[a + 1] + u * (p[b + 1] - p[a + 1]) + v * (p[c + 1] - p[a + 1]))
    }
  }
  return hit
}
test('off, malformed and police builds never acquire physical fixtures or extra proxy vertices', () => {
  for (const [id] of models.entries()) {
    const b = stock(id)
    assert.equal(hasNeonKit(b), false)
    assert.deepEqual(neonParts(b), [])
    const batch = new Batch()
    appendNeonKit(batch, b)
    assert.equal(batch.pos.length, 0)
    for (const invalid of [-1, 2.5, NaN, neonPresets.length]) {
      b.neon = invalid
      assert.deepEqual(neonParts(b), [])
    }
    b.neon = 3
    const p = policeVisualBuild(b, 1)
    assert.equal(p.neon, 0)
    assert.equal(b.neon, 3)
    assert.deepEqual(neonParts(p), [])
    assert.equal(neonParts(b).length, 2)
  }
})
test('fitted solid lamps stay inside the underbody, clear wheels and road, and are batched into both procedural LODs', () => {
  for (const [id, m] of models.entries()) {
    const p = profiles[m.shape],
      [w, l] = dimensions[m.shape]
    const b = stock(id)
    for (const [skirt, front, rear, aero] of [
      [0, 0, 0, 0],
      [1, 1, 1, 3],
      [2, 2, 2, 5],
      [0, 2, 2, 1],
    ]) {
      b.neon = neonPresets.length - 1
      b.height = variants(id, 'height') - 1
      b.skirts = skirt
      b.front = front
      b.rear = rear
      b.aero = aero
      const parts = neonParts(b)
      assert.equal(parts.length, 2)
      assert.equal(parts[1].kind, NEON_EMITTER)
      assert.ok(parts.every((g) => g.positions.every(Number.isFinite) && g.normals.every(Number.isFinite)))
      const total = parts.reduce((n, g) => n + g.positions.length / 3, 0)
      assert.ok(total < 1250, m.shape + ' bounded vertices ' + total)
      for (const g of parts) {
        assert.ok(g.indices.every((i) => i < g.positions.length / 3))
        for (let i = 0; i < g.positions.length; i += 3) {
          const [x, y, z] = g.positions.slice(i, i + 3)
          assert.ok(
            Math.abs(x) < 1.0 && z <= p.front_end && z >= -p.rear_end,
            m.shape + ' within silhouette ' + [x, y, z],
          )
          assert.ok(y - b.height * 0.027 >= 0.015, m.shape + ' road clearance ' + y)
          assert.ok(y < p.clearance + 0.04, m.shape + ' below chassis')
        }
      }
      assert.deepEqual(
        neonRails(b).map((r) => r.section),
        ['left', 'right', 'rear', 'front'],
      )
      for (const rail of neonRails(b)) {
        if (rail.section === 'left' || rail.section === 'right') {
          const expected = (wheelRadius(m.shape) + p.gap + 0.04) / l
          assert.ok(rail.path.every(([x, , z]) => Math.abs(x * w) > 0.65 && Math.abs(z) < 1.34 - expected))
        }
      }
      // The original body meshes are the rendering entry point. Enabling a
      // kit appends precisely two component batches, not extra scene meshes.
      for (const far of [false, true]) {
        const without = trafficShell({ ...b, neon: 0 }, far).body
        const withKit = trafficShell(b, far).body
        assert.equal(withKit.pos.length - without.pos.length, total * 3)
        assert.equal(
          withKit.col.filter((v, i) => i % 4 === 3 && v === NEON_EMITTER).length,
          parts[1].positions.length / 3,
        )
      }
    }
  }
})
test('all ten actual model shells have structure directly above underbody rail tabs', async () => {
  for (const [id, m] of models.entries()) {
    const bytes = await readFile(new URL('../assets/models/' + m.shape + '.glb', import.meta.url))
    const asset = await decodeShell(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      m.shape,
    )
    const b = stock(id)
    b.neon = 1
    for (const style of [0, 2]) {
      b.skirts = style
      b.front = Math.min(style, variants(id, 'front') - 1)
      b.rear = style
      const enabled = new Set([
        '',
        'skirts' + b.skirts,
        'front' + b.front,
        'rear' + b.rear,
        'body' + b.body,
        'wing' + b.wing,
        'hood' + b.hood,
      ])
      for (const rail of neonRails(b)) {
        const indices = rail.path.length === 4 ? [0, 3] : [0, 2, 4]
        for (const i of indices) {
          const [x, , z] = rail.path[i]
          const hit = lowerHit(asset, rail.mountX ?? x, z, enabled)
          assert.ok(Number.isFinite(hit), m.shape + ' physical mount ' + rail.section + ' ' + [x, z])
          assert.ok(
            hit <= rail.mountY + 0.014,
            m.shape + ' mount reaches shell ' + rail.section + ' ' + hit + ' > ' + rail.mountY,
          )
        }
      }
    }
  }
})
