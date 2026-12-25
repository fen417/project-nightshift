import { test } from 'node:test'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { models, stock } from '../shared/catalog'
import { neonLight, neonPresets, options, variants } from '../shared/customization'
import {
  coatings,
  installCost,
  marks,
  markShapes,
  MAX_VINYL_LAYERS,
  newLayer,
  readLayers,
  snapshot,
} from '../shared/garageStudio'
import { decodeShell } from '../src/rendering/glb'
import { presetFilms, studioParts } from '../src/rendering/studioTrim'
import { extraDecalCount } from '../src/rendering/livery'
import { Career } from '../src/career'
import { decodeProfile, exportSave, parseSave } from '../src/profiles/codec'

test('expanded underglow catalogue keeps legacy IDs, smooth dynamic colors, finite invalid-input fallback', () => {
  assert.deepEqual(options.neon.slice(1, 5), ['Нет', 'Лёд', 'Роза', 'Лайм'])
  assert.equal(variants(0, 'neon'), neonPresets.length)
  assert.ok(neonPresets.length >= 18)
  const out = { x: 0, y: 0, z: 0 }
  const sample = (id: number, t: number) => ({ ...neonLight(id, t, out) })
  assert.deepEqual(sample(0, 0), { x: 0, y: 0, z: 0 })
  assert.deepEqual(sample(-1, NaN), sample(0, 0))
  assert.deepEqual(sample(99, 2), sample(0, 0))
  for (const [id, p] of neonPresets.entries()) {
    const a = sample(id, 0),
      b = sample(id, 4),
      c = sample(id, 4.01)
    for (const n of [...Object.values(a), ...Object.values(b), ...Object.values(c)])
      assert.ok(n >= 0 && n <= 1 && Number.isFinite(n))
    if (p.mode) assert.notDeepEqual(a, b, p.name)
    else assert.deepEqual(a, b, p.name)
    assert.ok(Math.abs(b.x - c.x) + Math.abs(b.y - c.y) + Math.abs(b.z - c.z) < 0.02, p.name + ' smooth')
  }
})
test('new cosmetics and six independent layers round trip through profile and designs without changing old IDs', () => {
  const c = new Career(),
    b = c.build
  b.vinyl = variants(0, 'vinyl') - 1
  b.sticker = variants(0, 'sticker') - 1
  b.neon = variants(0, 'neon') - 1
  b.layers = Array.from({ length: MAX_VINYL_LAYERS }, (_, i) => ({
    ...newLayer(i),
    motif: marks.length - 1 - i,
    color: coatings.at(-i - 1)!,
  }))
  c.p.designs = { [b.id]: [snapshot(b)] }
  const loaded = parseSave(exportSave(c.p))!
  assert.deepEqual(loaded.cars, c.p.cars)
  assert.deepEqual(loaded.designs, c.p.designs)
  assert.equal(installCost(b, structuredClone(b)), 0)
  const changed = structuredClone(b)
  changed.layers![5].color = '#123456'
  assert.equal(installCost(b, changed), 180)
  const reversed = structuredClone(b)
  reversed.layers!.reverse()
  assert.equal(installCost(b, reversed), 0)
  assert.equal(readLayers(Array(80).fill({ motif: 999 })).length, MAX_VINYL_LAYERS)
  assert.equal(readLayers([{ motif: 999 }])[0].motif, 0)
  const malformed = decodeProfile({ ...c.p, cars: [{ ...b, vinyl: 999, neon: 999, sticker: 999 }] })!
  assert.equal(malformed.cars[0].vinyl, 0)
  assert.equal(malformed.cars[0].neon, 0)
  assert.equal(malformed.cars[0].sticker, 0)
  const legacy = stock()
  legacy.neon = 3
  legacy.vinyl = 3
  legacy.sticker = 3
  legacy.layers = [newLayer(0), newLayer(1), newLayer(2)]
  const old = decodeProfile({ ...c.p, cars: [legacy] })!
  assert.deepEqual(old.cars[0], legacy)
  assert.equal(options.sticker.length - 1, extraDecalCount + 4)
})
test('all shared preview motifs are nondegenerate convex pieces and distinct', () => {
  assert.equal(marks.length, markShapes.length)
  assert.ok(marks.length >= 16)
  assert.ok(coatings.length >= 16)
  assert.equal(new Set(marks).size, marks.length)
  assert.equal(new Set(markShapes.map((shape) => JSON.stringify(shape))).size, marks.length)
  for (const [i, motif] of markShapes.entries())
    for (const polygon of motif) {
      assert.ok(polygon.length >= 3)
      const cross = polygon.map(([x, y], j) => {
        const [a, b] = polygon[(j + 1) % polygon.length],
          [c, d] = polygon[(j + 2) % polygon.length]
        assert.ok(Math.abs(x) <= 1.1 && Math.abs(y) <= 1.1)
        return (a - x) * (d - b) - (b - y) * (c - a)
      })
      assert.ok(cross.every((x) => x >= -1e-9) || cross.every((x) => x <= 1e-9), marks[i])
      assert.ok(
        cross.some((x) => Math.abs(x) > 1e-9),
        marks[i],
      )
    }
})
test('all ten GLB shapes support every new body preset and vector motif, finite two-sided geometry and valid indices', async () => {
  for (const [id, m] of models.entries()) {
    const bytes = await readFile(new URL('../assets/models/' + m.shape + '.glb', import.meta.url))
    const asset = await decodeShell(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      m.shape,
    )
    const b = stock(id)
    for (let v = 4; v < variants(id, 'vinyl'); v++) {
      b.vinyl = v
      const parts = studioParts(asset, b)
      assert.ok(presetFilms(b).length > 0)
      assert.equal(parts.length, presetFilms(b).length, m.shape + ' preset ' + v)
      for (const p of parts) {
        assert.ok(p.indices.length >= 12 && p.positions.every(Number.isFinite), m.shape + ' preset ' + v)
        assert.ok(p.indices.every((ix) => ix < p.positions.length / 3))
      }
    }
    b.vinyl = 0
    const sig = new Set<string>()
    for (let i = 0; i < marks.length; i++) {
      b.layers = [{ ...newLayer(0), motif: i, slide: 0, rise: 0, size: 2 }]
      const [p] = studioParts(asset, b)
      assert.ok(p && p.indices.length >= 12, m.shape + ' ' + marks[i])
      const x = p.positions.filter((_, j) => j % 3 === 0)
      assert.ok(Math.min(...x) < -0.65 && Math.max(...x) > 0.65, m.shape + ' ' + marks[i] + ' on both sides')
      assert.ok(p.indices.every((ix) => ix < p.positions.length / 3))
      sig.add(
        createHash('sha256').update(JSON.stringify(p.indices)).update(':').update(JSON.stringify(p.positions)).digest('hex'),
      )
    }
    assert.equal(sig.size, marks.length, m.shape + ' distinct motifs')
    b.vinyl = 10
    b.layers = Array.from({ length: MAX_VINYL_LAYERS }, (_, i) => ({
      ...newLayer(i),
      motif: marks.length - i - 1,
    }))
    const polys = studioParts(asset, b)
    assert.ok(polys.length === MAX_VINYL_LAYERS + 3)
    assert.ok(polys.every((p) => p.indices.every((ix) => ix < p.positions.length / 3)))
  }
})
