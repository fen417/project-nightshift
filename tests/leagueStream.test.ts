import assert from 'node:assert/strict'
import test from 'node:test'
import { Batch, packedNormals } from '../src/rendering/geometry'
import { DetailStream, type DetailRecipe } from '../src/rendering/detailStream'
import { detailTile, DistrictTileCache, unpackTile } from '../src/rendering/detailPack'
import { encodeTile } from '../scripts/bake-districts'
const recipe = (id: string, x = 0): DetailRecipe => ({
  id,
  x,
  z: 10,
  radius: 1,
  reach: 55,
  minTier: 1,
  build(b, g) {
    b.box([x + 0.23, 4, 10], 2, 3, 4, 0x9c7891, 19, 0.44)
    g.beam([x, 3, 0], [x + 6, 7, 10], 0.8, 0xdfb900, 15)
  },
})
const toAB = (b: Buffer) => Uint8Array.from(b).buffer
test('district transport preserves both materials including exact old normals, float tags, UVs and winding', () => {
  const rec = recipe('street-A')
  const b = new Batch(),
    g = new Batch()
  rec.build(b, g)
  const unpacked = unpackTile(toAB(encodeTile([rec]))).get(rec.id)!
  for (const [i, expected] of [b, g].entries()) {
    const actual = unpacked[i]!
    assert.deepEqual(actual.pos, new Float32Array(expected.pos))
    assert.deepEqual(actual.uv, new Float32Array(expected.uv))
    assert.deepEqual(actual.norm, packedNormals(expected.norm))
    assert.deepEqual(actual.col, new Float32Array(expected.col))
    assert.deepEqual(actual.idx, new Uint16Array(expected.idx))
  }
  assert.throws(() => unpackTile(new ArrayBuffer(9)))
  assert.throws(() => unpackTile(toAB(encodeTile([rec, rec]))))
})
test('Low requests no geometry; pending regions are cancellable; a failed tile returns to procedural art', async () => {
  const recs = [recipe('a'), recipe('b', 500), recipe('c', 1000), recipe('d', 1400)]
  const loaded: string[] = [],
    pending = new Map<string, (d: ArrayBuffer) => void>(),
    signals: AbortSignal[] = []
  const cache = new DistrictTileCache(
    (key, signal) =>
      new Promise((resolve, reject) => {
        signals.push(signal)
        loaded.push(key)
        pending.set(key, resolve)
        signal.addEventListener('abort', () => reject(new Error('cancelled')))
      }),
  )
  const active = new Set<string>(),
    simulate = new DetailStream(
      (r) => {
        assert.ok(cache.get(r))
        active.add(r.id)
        return {
          bytes: 100,
          triangles: 50,
          show() {},
          dispose() {
            active.delete(r.id)
          },
        }
      },
      (r) => cache.ready(r),
    )
  recs.forEach((r) => simulate.register(r))
  simulate.update(0, 0, 0, 0)
  assert.equal(loaded.length, 0)
  simulate.update(0, 0, 3, 1)
  assert.equal(loaded.length, 1)
  assert.equal(active.size, 0)
  for (const r of recs) cache.ready(r)
  assert.equal(loaded.length, 3)
  pending.get(detailTile(recs[0]))!(toAB(encodeTile([recs[0]])))
  await new Promise((resolve) => setTimeout(resolve, 0))
  simulate.update(0, 0, 3, 2)
  assert.deepEqual([...active], ['a'])
  assert.ok(cache.stats().tileBytes > 0)
  simulate.update(0, 0, 0, 3)
  cache.clear()
  assert.equal(active.size, 0)
  assert.equal(cache.stats().tileBytes, 0)
  assert.ok(signals.slice(1).every((s) => s.aborted))
  const fail = new DistrictTileCache(async () => {
    throw Error('no network')
  })
  assert.equal(fail.ready(recs[0]), false)
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(fail.ready(recs[0]), true)
  assert.equal(fail.get(recs[0]), undefined)
})
