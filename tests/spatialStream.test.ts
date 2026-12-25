import test from 'node:test'
import assert from 'node:assert/strict'
import { FootprintGrid, StaticVisibility } from '../src/rendering/spatialVisibility'
import { DetailStream, worldBudgets, type DetailRecipe } from '../src/rendering/detailStream'
import { firstRunTier, renderScale } from '../src/rendering/renderBudget'

const recipe = (id: string, x: number, tier: 1 | 2 | 3 = 1): DetailRecipe => ({
  id,
  x,
  z: 0,
  minTier: tier,
  radius: 2,
  reach: 80,
  build: () => {},
})
test('interest grid handles negative coordinates, wide spans and queries outside the map', () => {
  const g = new FootprintGrid<string>(16)
  g.insert('bridge', -33, -8, 2, 25)
  for (const x of [-33, -17, -2, 0, 2]) assert.deepEqual(g.at(x, 20), ['bridge'])
  assert.deepEqual(g.at(50, 30), [])
})
test('static city batches and teleporting cameras never retain an off-sector draw', () => {
  const vis = new StaticVisibility(310)
  const enabled = new Set<number>()
  for (let i = -100; i <= 100; i++)
    vis.add({
      x0: i * 200,
      x1: i * 200 + 5,
      z0: -5,
      z1: 5,
      pad: 12,
      enable: (on) => {
        if (on) enabled.add(i)
        else enabled.delete(i)
      },
    })
  vis.update(0, 0, 142)
  assert.deepEqual([...enabled], [0])
  vis.update(1500, 0, 142)
  assert.deepEqual([...enabled], [7, 8])
  assert.ok(vis.candidates < 12)
  vis.update(-7500, 0, 310)
  assert.ok(enabled.has(-37))
  assert.ok(!enabled.has(7))
  vis.reset()
  assert.equal(enabled.size, 0)
  vis.update(-7500, 0, 310)
  assert.ok(enabled.has(-37))
})
test('new district resources are absent on Low; generated one a frame; freed on quality, teleport and garage transitions', () => {
  const active = new Set<string>(),
    disposed = new Set<string>(),
    seen: string[] = []
  const s = new DetailStream((r) => {
    seen.push(r.id)
    return {
      bytes: 600,
      triangles: 42,
      show: (on) => {
        if (on) active.add(r.id)
        else active.delete(r.id)
      },
      dispose: () => {
        disposed.add(r.id)
        active.delete(r.id)
      },
    }
  })
  s.register(recipe('road', 0, 1))
  s.register(recipe('window', 2, 3))
  s.register(recipe('pier', 900, 1))
  s.update(0, 0, 0, 0)
  assert.equal(seen.length, 0)
  s.update(0, 0, 3, 16)
  assert.equal(s.stats().resident, 1)
  s.update(0, 0, 3, 32)
  assert.deepEqual(new Set(active), new Set(['road', 'window']))
  s.update(0, 0, 1, 48)
  assert.ok(disposed.has('window'))
  assert.equal(s.stats().geometryBytes, 600)
  s.update(900, 0, 1, 64)
  assert.deepEqual([...active], ['pier'])
  assert.ok(disposed.has('road'))
  s.update(900, 0, 0, 80)
  assert.equal(s.stats().resident, 0)
  assert.equal(s.stats().geometryBytes, 0)
  s.clear()
  assert.equal(active.size, 0)
  assert.throws(() => s.register(recipe('road', 4)), /duplicate/)
})
test('loading-only warmup drains at most four ready detail groups per paint, not the live update', () => {
  let count = 0
  const stream = new DetailStream(() => ({
    bytes: 600,
    triangles: (++count, 10),
    show: () => {},
    dispose: () => {},
  }))
  for (let i = 0; i < 10; i++) stream.register(recipe('grid-'+i, i*2))
  stream.warm(0,0,3,1000)
  assert.equal(count,4)
  stream.update(0,0,3)
  assert.equal(count,5)
  stream.warm(0,0,3,0)
  assert.equal(count,6)
  assert.ok(stream.stats().queued>0)
})
test('resource ceiling cannot be exceeded by one oversized authored upload', () => {
  let disposed = 0
  const stream = new DetailStream(() => ({
    bytes: worldBudgets[1].bytes + 1,
    triangles: 1,
    show: () => {},
    dispose: () => {
      disposed++
    },
  }))
  stream.register(recipe('huge', 0))
  stream.update(0, 0, 1)
  assert.equal(stream.stats().geometryBytes, 0)
  assert.equal(disposed, 1)
  stream.update(0, 0, 1)
  assert.equal(disposed, 1)
})
test('presets cap real 3D pixels without upscaling cost or changing the UI viewport', () => {
  assert.equal(renderScale(0, 1280, 720, 4096), 1)
  assert.equal(renderScale(0, 1920, 1080, 4096), 1.5)
  assert.equal(renderScale(3, 2560, 1440, 8192), 1)
  assert.equal(firstRunTier('Intel(R) UHD Graphics 610', 8192), 0)
  assert.equal(firstRunTier('AMD Radeon Vega 8', 8192), 1)
  assert.equal(firstRunTier('NVIDIA GeForce GTX 1050', 8192), 1)
  assert.equal(firstRunTier('NVIDIA GeForce RTX 3070', 8192), 3)
  assert.equal(firstRunTier('NVIDIA GeForce RTX 3070 Laptop GPU', 8192), 2)
  assert.equal(firstRunTier('NVIDIA GeForce RTX 2060', 8192), 2)
})
