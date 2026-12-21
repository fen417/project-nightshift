import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { models } from '../shared/catalog'
import { decodeShell } from '../src/rendering/glb'

test('all car GLBs decompress into bounded geometry with independent optional parts', async () => {
  for (const m of models) {
    const file = await readFile(new URL('../assets/models/' + m.shape + '.glb', import.meta.url))
    const bytes = Uint8Array.from(file).buffer
    assert.ok(bytes.byteLength < 450_000)
    const groups = await decodeShell(bytes, m.shape)
    for (const k of [
      'paint',
      'roof',
      'hood',
      'tint',
      'lamp',
      'tail',
      'wing1__carbon',
      'body1__paint',
      'skirts1__accent',
      'front1__accent',
      'rear1__accent',
    ]) {
      assert.ok(
        groups.some((g) => g.name === k),
        m.name + ' needs ' + k,
      )
    }
    const count = groups.reduce((n, p) => n + p.positions.length / 3, 0)
    assert.ok(count > 11000 && count < 65535)
    for (const p of groups) {
      assert.equal(p.positions.length, p.normals.length)
      assert.ok(p.indices.length >= 3 && p.indices.length % 3 === 0)
      assert.ok(p.positions.every((v) => Number.isFinite(v) && Math.abs(v) < 2.7))
      for (let i = 0; i < p.positions.length; i += 3)
        assert.ok(Math.abs(p.positions[i]) < 1.22 && p.positions[i + 1] >= -0.001 && p.positions[i + 1] < 2)
    }
  }
})
