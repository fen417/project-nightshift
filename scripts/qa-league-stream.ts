// Numeric component benchmark (NOT display FPS): identical art, fixed 240km/h route,
// Babylon NullEngine buffer binding, all 22 roads twice. No network latency in these timings.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Batch } from '../src/rendering/geometry'
import { preciseMesh } from '../src/rendering/preciseMesh'
import { roads } from '../shared/roads'
import { collectRecipes } from './bake-districts'
import { detailTile, unpackTile } from '../src/rendering/detailPack'
import { DetailStream } from '../src/rendering/detailStream'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
const rec = collectRecipes(),
  base = new URL(
    '../dist/districts/' + JSON.parse(readFileSync('package.json', 'utf8')).version + '/',
    import.meta.url,
  )
const decoded = new Map<string, ReturnType<typeof unpackTile>>()
for (const t of new Set(rec.map(detailTile)))
  decoded.set(t, unpackTile(Uint8Array.from(gunzipSync(readFileSync(new URL(t + '.nsg', base)))).buffer))
const summary = (a: number[]) => {
  const s = a.toSorted((a, b) => a - b)
  return {
    n: s.length,
    median: s[Math.floor(s.length * 0.5)],
    p95: s[Math.floor(s.length * 0.95)],
    p99: s[Math.floor(s.length * 0.99)],
    max: s.at(-1),
    above8: s.filter((t) => t > 8).length,
  }
}
const signatures: string[] = []
const engine = new NullEngine()
Object.defineProperty(engine, 'webGLVersion', { value: 2 }) // compare equivalent 8-bit packed normals, never used as GPU timing
const scene = new Scene(engine),
  mat = new StandardMaterial('neutral', scene)
for (const optimized of [false, true]) {
  let build: number[] = [],
    updates: number[] = [],
    sig = '',
    tr = 0,
    bytesN = 0
  const stream = new DetailStream((r, reach) => {
    const start = performance.now(),
      tag = 4096 + 128 * Math.round(reach) + 32,
      meshes: Mesh[] = []
    let tris = 0,
      bytes = 0
    if (optimized) {
      for (const part of decoded.get(detailTile(r))!.get(r.id)!) {
        if (!part) continue
        meshes.push(preciseMesh(part, tag, r.id, scene, mat))
        tris += part.idx.length / 3
        bytes +=
          part.pos.byteLength +
          part.norm.byteLength +
          part.uv.byteLength +
          part.col.byteLength +
          part.idx.byteLength
      }
    } else {
      const b = new Batch(),
        g = new Batch()
      r.build(b, g)
      for (const raw of [b, g]) {
        if (!raw.idx.length) continue
        for (let i = 3; i < raw.col.length; i += 4) raw.col[i] += tag
        meshes.push(raw.mesh(r.id, scene, mat, 'precise'))
        tris += raw.idx.length / 3
        bytes +=
          (raw.pos.length + raw.pos.length / 3 + raw.uv.length + raw.col.length) * 4 +
          raw.idx.length * (raw.pos.length / 3 < 65536 ? 2 : 4)
      }
    }
    build.push(performance.now() - start)
    sig += r.id + ';'
    tr += tris
    bytesN += bytes
    return {
      bytes,
      triangles: tris,
      show(on: boolean) {
        for (const m of meshes) m.setEnabled(on)
      },
      dispose() {
        for (const m of meshes) m.dispose()
      },
    }
  })
  rec.forEach((r) => stream.register(r))
  for (const pass of ['cold', 'repeat']) {
    build = []
    updates = []
    sig = ''
    tr = 0
    bytesN = 0
    let t = 0
    for (const road of roads) {
      stream.clear()
      const stride = 240 / 3.6 / 60
      for (let i = -90; i < road.length / stride; i++) {
        const p = road.at(Math.max(0, i) * stride),
          s = performance.now()
        stream.update(p.x, p.z, 3, (t += 1000 / 60))
        updates.push(performance.now() - s)
      }
    }
    console.log(
      JSON.stringify({
        mode: optimized ? 'baked' : 'procedural',
        pass,
        recipes: rec.length,
        uploads: summary(build),
        streamTicks: summary(updates),
        tris: tr,
        bytes: bytesN,
      }),
    )
    signatures.push(sig + tr + '/' + bytesN)
  }
  stream.clear()
}
assert.equal(new Set(signatures).size, 1)
scene.dispose()
engine.dispose()
