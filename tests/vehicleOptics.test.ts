import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { models } from '../shared/catalog'
import { decodeShell, type VehicleAsset } from '../src/rendering/glb'
import { refineVehicleOptics } from '../src/rendering/vehicleOptics'

type Part = VehicleAsset[number]
// Independent reference: ray/triangle intersection at a sampled detail vertex.
function onDonor(x: number, y: number, z: number, parts: Part[]) {
  const sign = Math.sign(z)
  for (const g of parts) {
    const p = g.positions
    for (let t = 0; t < g.indices.length; t += 3) {
      const i = 3 * g.indices[t],
        j = 3 * g.indices[t + 1],
        k = 3 * g.indices[t + 2]
      const dx = p[j] - p[i],
        dy = p[j + 1] - p[i + 1],
        ex = p[k] - p[i],
        ey = p[k + 1] - p[i + 1],
        den = dx * ey - ex * dy
      if (Math.abs(den) < 1e-8) continue
      const u = ((x - p[i]) * ey - (y - p[i + 1]) * ex) / den,
        v = (dx * (y - p[i + 1]) - dy * (x - p[i])) / den
      if (u < -0.001 || v < -0.001 || u + v > 1.001) continue
      const zz = p[i + 2] + u * (p[j + 2] - p[i + 2]) + v * (p[k + 2] - p[i + 2])
      const clearance = (z - zz) * sign
      if (clearance >= 0.0001 && clearance <= 0.0251) return true
    }
  }
  return false
}
test('ten fitted HD optic kits keep the source, controls and vertex budget; no detached details', async () => {
  for (const model of models) {
    const id = model.shape,
      bytes = await readFile(new URL('../assets/models/' + id + '.glb', import.meta.url))
    const original = await decodeShell(Uint8Array.from(bytes).buffer, id)
    const enhanced = refineVehicleOptics(original, id)
    const add = enhanced.slice(original.length)
    assert.ok(add.length >= 4, id)
    assert.equal(refineVehicleOptics(original, id), enhanced)
    assert.deepEqual(enhanced.slice(0, original.length), original)
    for (const k of ['turnL', 'turnR', 'reverse', 'tail', 'lamp', 'frontplate', 'tint', 'paint']) {
      assert.equal(
        enhanced.find((p) => p.name === k),
        original.find((p) => p.name === k),
      )
    }
    const triangles = add.reduce((n, g) => n + g.indices.length / 3, 0)
    assert.ok(triangles >= 1000 && triangles <= 3250, id + ': ' + triangles)
    const lensFront = original.filter((g) => ['vent', 'lamp', 'opal'].includes(g.name)),
      lensBack = original.filter((g) => ['ruby', 'tail'].includes(g.name))
    let front = 0,
      rear = 0
    for (const g of add) {
      const n = g.positions.length / 3
      assert.equal(g.normals.length, n * 3)
      assert.ok([...g.indices].every((i) => i < n))
      for (let j = 0; j < n; j++) {
        const i = j * 3,
          x = g.positions[i],
          y = g.positions[i + 1],
          z = g.positions[i + 2]
        assert.ok(Math.abs(z) > 1.53 && Math.abs(x) < 1.1 && y > 0 && Number.isFinite(x + y + z))
        assert.ok(Math.abs(Math.hypot(g.normals[i], g.normals[i + 1], g.normals[i + 2]) - 1) < 1e-4)
        if (z > 0) front++
        else rear++
        if (j % Math.max(1, Math.floor(n / 33)) === 0)
          assert.ok(onDonor(x, y, z, z > 0 ? lensFront : lensBack), id + ': edge floats ' + [x, y, z])
      }
    }
    assert.ok(front > 200 && rear >= 75, id + ': missing front/rear')
    const selectable = new Map<string, Map<string, number>>()
    let count = add.reduce((n, g) => n + g.positions.length / 3, 0)
    for (const g of original) {
      if (g.name === 'tint') continue
      const [option, material] = g.name.split('__')
      if (!material) {
        count += g.positions.length / 3
        continue
      }
      const key = option.replace(/[0-9]+$/, ''),
        family = selectable.get(key) ?? new Map<string, number>()
      family.set(option, (family.get(option) ?? 0) + g.positions.length / 3)
      selectable.set(key, family)
    }
    for (const choices of selectable.values()) count += Math.max(...choices.values())
    assert.ok(count < 65536, id + ': option overflow')
  }
})
