import assert from 'node:assert/strict'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { Batch, pt, plus, type Point } from '../src/rendering/geometry'
import { DetailStream, type DetailRecipe } from '../src/rendering/detailStream'
import { DistrictTileCache, detailTile } from '../src/rendering/detailPack'
import { encodeTile } from '../scripts/bake-districts'
import { bakeSurface } from '../src/rendering/surfaceBake'
import { bakedSurfaceURL, loadSurfaceProbes, packSurfaceProbes, unpackSurfaceProbes } from '../src/rendering/surfacePack'

const recipe = (id: string, x: number): DetailRecipe => ({
  id, x, z: 0, radius: 0, reach: 70, minTier: 1,
  build(b) { b.box([x, 4, 0], 2, 3, 4, 0x123abc, 10) },
})

test('budget preflight skips an inadmissible upload without evicting a visible farther group', () => {
  const a = recipe('near', 0), b = recipe('later', 20), c = recipe('far', 35)
  const mib = 1048576, sizes: Record<string, number> = { near: 8*mib, later: 11*mib, far: 3*mib }
  for (const preflight of [true, false]) {
    const active = new Set<string>(), uploads: string[] = []
    let later = false
    const stream = new DetailStream(r => {
      uploads.push(r.id)
      active.add(r.id)
      return { bytes: sizes[r.id], triangles: 10, show() {}, dispose() { active.delete(r.id) } }
    }, r => r !== b || later, preflight ? r => sizes[r.id] : undefined)
    for (const r of [a, b, c]) stream.register(r)
    stream.update(0, 0, 1, 0)
    stream.update(0, 0, 1, 16)
    assert.deepEqual([...active].sort(), ['far', 'near'])
    later = true
    stream.update(0, 0, 1, 32)
    assert.deepEqual([...active].sort(), ['far', 'near'], 'rejected admission leaves resident detail intact')
    assert.equal(stream.stats().geometryBytes, 11*mib)
    assert.equal(stream.stats().skippedAdmissions, 1)
    assert.equal(stream.stats().avoidedUploadBytes, preflight ? 11*mib : 0)
    assert.equal(uploads.includes('later'), !preflight)
  }
})

test('a teleport frees obsolete concurrent tile requests but retains already decoded data', async () => {
  const recipes = [recipe('a', 0), recipe('b', 500), recipe('c', 1000), recipe('d', 1500)]
  const live = new Map<string, { signal: AbortSignal; resolve: (v: ArrayBuffer) => void }>()
  const cache = new DistrictTileCache((key, signal) => new Promise((resolve, reject) => {
    live.set(key, { signal, resolve })
    signal.addEventListener('abort', () => reject(Error('cancelled')))
  }))
  for (const r of recipes.slice(0, 3)) assert.equal(cache.ready(r), false)
  assert.equal(cache.stats().tilePending, 3)
  const first = live.get(detailTile(recipes[0]))!
  first.resolve(Uint8Array.from(encodeTile([recipes[0]])).buffer)
  await new Promise(resolve => setTimeout(resolve, 0))
  const bytes = cache.stats().tileBytes
  assert.ok(bytes > 0 && cache.estimate(recipes[0])! > 0)
  cache.retain([recipes[3]])
  assert.equal(cache.stats().tilePending, 0)
  assert.equal(cache.stats().tileCancelled, 2)
  assert.equal(cache.stats().tileFailed, 0)
  assert.equal(cache.stats().tileBytes, bytes)
  assert.ok(live.get(detailTile(recipes[1]))!.signal.aborted)
  assert.ok(live.get(detailTile(recipes[2]))!.signal.aborted)
  assert.equal(cache.ready(recipes[3]), false)
  assert.equal(cache.stats().tilePending, 1)
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(cache.stats().tileFailed, 0, 'aborted callbacks cannot mark old tiles failed')
  cache.clear()
})

test('small offline probe pack is exact, profile-aware, versioned and rejects a different source', async () => {
  const job = { size: 0, cells: 48, lamps: new Float32Array([14, 28, 0xe4b387, 12]),
    walls: new Float32Array([10, 15, 60, 15, 9, 0x43576b]), facades: new Float32Array([.8]) }
  const maps = bakeSurface(job), pack = packSurfaceProbes(job, maps)
  assert.deepEqual(unpackSurfaceProbes(pack.buffer, job), { probes: maps.probes, skyline: maps.skyline })
  assert.deepEqual(unpackSurfaceProbes(pack.buffer, { ...job, walls: undefined, facades: undefined }), { probes: maps.probes })
  assert.throws(() => unpackSurfaceProbes(pack.buffer, { ...job, lamps: new Float32Array(4) }))
  assert.throws(() => unpackSurfaceProbes(pack.buffer, { ...job, facades: new Float32Array([.9]) }))
  assert.throws(() => unpackSurfaceProbes(pack.buffer.slice(0, -1), job))
  assert.equal(bakedSurfaceURL(48, '0.35.0', 'https://example.com/game/index.html'), 'https://example.com/game/surfaces/0.35.0/48.nsg')
  assert.equal(bakedSurfaceURL(64, '0.35.0', 'https://example.com/game/index.html'), undefined)
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response(Uint8Array.from(gzipSync(pack)))
    assert.deepEqual(await loadSurfaceProbes('https://example.com/map', job), { probes: maps.probes, skyline: maps.skyline })
    globalThis.fetch = async () => new Response('invalid gzip')
    assert.equal(await loadSurfaceProbes('https://example.com/map', job), undefined)
    globalThis.fetch = async (_url, init) => new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(Error('timeout'))))
    assert.equal(await loadSurfaceProbes('https://example.com/map', job, 4), undefined)
  } finally {
    globalThis.fetch = original
  }
})

test('optimized quad and box construction retain the original order, positions, normals, UV and colours', () => {
  const q = (b: Batch, a: Point, c: Point, d: Point, e: Point, col: number, k: number, w: number, h: number) => {
    const i = b.pos.length / 3
    const x=c[0]-a[0], y=c[1]-a[1], z=c[2]-a[2], l=e[0]-a[0], m=e[1]-a[1], n=e[2]-a[2]
    const nx=y*n-z*m, ny=z*l-x*n, nz=x*m-y*l, length=Math.hypot(nx,ny,nz)||1
    for (const p of [a,c,d,e]) {
      b.pos.push(...p); b.norm.push(nx/length,ny/length,nz/length)
      b.col.push(((col>>16)&255)/255,((col>>8)&255)/255,(col&255)/255,k)
    }
    b.idx.push(i,i+1,i+2,i,i+2,i+3)
    b.uv.push(0,0,w,0,w,h,0,h)
  }
  for (const yaw of [0, .31, -1.55, Math.PI]) {
    const b = new Batch(), ref = new Batch(), pos: Point = [17.01, -.8, 15.31], w = 1.73, h = 2.11, d = 3.62, color=0xa77e3c,k=1
    b.box(pos,w,h,d,color,k,yaw)
    const low: Point[] = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,c])=>pt({x:pos[0],z:pos[2],yaw},pos[1]-h/2,w*a/2,d*c/2))
    const high=low.map(p=>plus(p,[0,h,0]))
    for(let i=0;i<4;i++){const j=(i+1)%4;q(ref,low[i],low[j],high[j],high[i],color,k,i%2?d:w,h)}
    q(ref,low[0],low[1],low[2],low[3],color,0,1,1)
    q(ref,high[0],high[1],high[2],high[3],color,0,1,1)
    assert.deepEqual(b,ref)
  }
})
