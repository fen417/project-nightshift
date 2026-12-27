// Compact immutable district tiles. Render-thread work is limited to binding typed arrays;
// original static recipes still exist as the offline/error fallback. File format is versioned.
import type { Scene } from '@babylonjs/core/scene'
import { fetchDistrict } from './districtFetch'
import type { DetailRecipe } from './detailStream'
export type Chunk = {
  pos: Float32Array
  norm: Int8Array
  uv: Float32Array
  col: Uint8Array
  idx: Uint16Array | Uint32Array
}
export type PackedDetail = [Chunk | null, Chunk | null]
export const detailTile = (r: Pick<DetailRecipe, 'x' | 'z' | 'minTier'>) =>
  Math.floor(r.x / 320) + '_' + Math.floor(r.z / 320) + '_' + r.minTier
const align = (n: number) => (n + 3) & ~3
// Header: magic, byte-count of UTF-8 table (id, [vertices,indices] for each of two materials), payload.
export function unpackTile(data: ArrayBuffer) {
  if (data.byteLength < 8 || data.byteLength > 16 * 1048576) throw Error('district pack length')
  const header = new DataView(data)
  const n = header.getUint32(4, true)
  if (header.getUint32(0, true) !== 0x324c534e || n > data.byteLength - 8) throw Error('district pack header')
  const table = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, n))) as [
    string,
    number,
    number,
    number,
    number,
  ][]
  if (!Array.isArray(table) || table.length > 512) throw Error('district pack table')
  let p = align(8 + n)
  const chunk = (v: number, i: number): Chunk | null => {
    if (!Number.isInteger(v) || !Number.isInteger(i) || v < 0 || i < 0 || i % 3 || !i !== !v)
      throw Error('district pack shape')
    if (!i) return null
    const indexBytes = v < 65536 ? 2 : 4
    const end = align(p + v * 28 + i * indexBytes)
    if (end < p || end > data.byteLength) throw Error('district pack overflow')
    const pos = new Float32Array(data, p, v * 3)
    p += v * 12
    const norm = new Int8Array(data, p, v * 4)
    p += v * 4
    const uv = new Float32Array(data, p, v * 2)
    p += v * 8
    const col = new Uint8Array(data, p, v * 4)
    p += v * 4
    const idx = indexBytes === 2 ? new Uint16Array(data, p, i) : new Uint32Array(data, p, i)
    p = end
    return { pos, norm, uv, col, idx }
  }
  const recipes = new Map<string, PackedDetail>()
  for (const [id, v, i, g, j] of table) {
    if (typeof id !== 'string' || recipes.has(id)) throw Error('district pack id')
    recipes.set(id, [chunk(v, i), chunk(g, j)])
  }
  if (p !== data.byteLength) throw Error('district pack trailing data')
  return recipes
}
type Tile = { size: number; data: Map<string, PackedDetail> }
const maxTileBytes = 12 * 1048576
export class DistrictTileCache {
  private tiles = new Map<string, Tile>()
  private pending = new Map<string, AbortController>()
  private failed = new Set<string>()
  private bytes = 0
  private capacity = maxTileBytes
  private trim(limit: number) {
    while (this.bytes > limit && this.tiles.size) {
      const first = this.tiles.keys().next().value!
      this.bytes -= this.tiles.get(first)!.size
      this.tiles.delete(first)
    }
  }
  configure(quality: number) {
    // Compressed sectors expand to shared buffers behind several meshes.
    // Hold a local neighbourhood once instead of repeatedly inflating it.
    const bytes = (quality >= 3 ? 36 : quality >= 2 ? 24 : 12) * 1048576
    if (bytes === this.capacity) return
    this.capacity = bytes
    this.trim(bytes)
  }
  hits = 0
  misses = 0
  fallbacks = 0
  private cancellations = 0
  private failures = 0
  private lastDecode = 0
  constructor(private load?: (key: string, signal: AbortSignal) => Promise<ArrayBuffer>) {}
  ready(r: DetailRecipe) {
    if (!this.load) return true
    const key = detailTile(r)
    if (this.tiles.has(key) || this.failed.has(key)) return true
    if (this.pending.has(key) || this.pending.size >= 3) return false
    const active = new AbortController()
    this.pending.set(key, active)
    this.misses++
    const timeout = setTimeout(() => active.abort(), 8000)
    void this.load(key, active.signal)
      .then((buf) => {
        if (this.pending.get(key) !== active) return
        if (buf.byteLength > maxTileBytes) throw Error('oversized tile')
        const started = performance.now()
        const tile = { size: buf.byteLength, data: unpackTile(buf) }
        this.lastDecode = performance.now() - started
        this.trim(this.capacity - tile.size)
        this.tiles.set(key, tile)
        this.bytes += tile.size
      })
      .catch(() => {
        if (this.pending.get(key) === active) {
          this.failed.add(key)
          this.failures++
        }
      })
      .finally(() => {
        clearTimeout(timeout)
        if (this.pending.get(key) === active) this.pending.delete(key)
      })
    return false
  }
  // Do not touch the LRU/hit counters when the stream only needs admission
  // geometry size. GPU colour buffers use four bytes per vertex.
  estimate(r: DetailRecipe) {
    const part = this.tiles.get(detailTile(r))?.data.get(r.id)
    if (!part) return undefined
    return part.reduce((bytes, p) => bytes + (p
      ? p.pos.byteLength + p.norm.byteLength + p.uv.byteLength + p.col.byteLength + p.idx.byteLength
      : 0), 0)
  }
  retain(recipes: readonly DetailRecipe[]) {
    const keys = new Set(recipes.map(detailTile))
    for (const [key, controller] of this.pending) {
      if (keys.has(key)) continue
      this.pending.delete(key) // cancellation is not a fetch failure
      controller.abort()
      this.cancellations++
    }
    // A transient connection failure should not force procedural rebuilding
    // for the rest of a session after leaving and returning to this area.
    for (const key of this.failed) if (!keys.has(key)) this.failed.delete(key)
  }
  get(r: DetailRecipe) {
    const key = detailTile(r),
      tile = this.tiles.get(key)
    if (tile) {
      // Touch only on use, not speculative requests.
      this.tiles.delete(key)
      this.tiles.set(key, tile)
      const result = tile.data.get(r.id)
      if (result) {
        this.hits++
        return result
      }
    }
    this.fallbacks++
    return undefined
  }
  clear() {
    const pending = [...this.pending.values()]
    this.pending.clear()
    for (const c of pending) {
      c.abort()
      this.cancellations++
    }
    this.tiles.clear()
    this.failed.clear()
    this.bytes = 0
  }
  stats() {
    return {
      tileBytes: this.bytes,
      tileRequests: this.misses,
      tileBindings: this.hits,
      tileFallbacks: this.fallbacks,
      tilePending: this.pending.size,
      tileCancelled: this.cancellations,
      tileFailed: this.failures,
      lastTileDecodeMs: this.lastDecode,
    }
  }
}
export function districtLoader(scene: Scene) {
  if (!import.meta.env?.PROD || typeof DecompressionStream === 'undefined') return undefined
  const version = document.querySelector('meta[name="application-version"]')?.getAttribute('content')
  if (!version) return undefined
  const base = new URL('districts/' + encodeURIComponent(version) + '/', document.baseURI)
  let worker: Worker | undefined
  let serial = 0
  type Pending = { finish: (buffer?: ArrayBuffer) => void; retry: () => void }
  const active = new Map<number, Pending>()
  const close = () => {
    worker?.terminate()
    worker = undefined
    for (const req of active.values()) req.retry()
    active.clear()
  }
  if (typeof Worker !== 'undefined') {
    try {
      worker = new Worker(new URL('./district.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<{ id: number; buffer?: ArrayBuffer }>) => {
        active.get(data.id)?.finish(data.buffer)
      }
      worker.onerror = worker.onmessageerror = close
      scene.onDisposeObservable.addOnce(() => {
        for (const req of active.values()) req.finish()
        close()
      })
    } catch {
      close()
    }
  }

  return (key: string, signal: AbortSignal) => {
    const url = new URL(key + '.nsg', base).href
    if (!worker || signal.aborted) return fetchDistrict(url, signal)
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const id = ++serial
      const remove = () => {
        active.delete(id)
        signal.removeEventListener('abort', cancel)
      }
      const cancel = () => {
        remove()
        worker?.postMessage({ id })
        reject(signal.reason)
      }
      active.set(id, {
        finish: (buffer) => {
          remove()
          if (buffer) resolve(buffer)
          else reject(Error('missing district tile'))
        },
        retry: () => {
          remove()
          resolve(fetchDistrict(url, signal))
        },
      })
      signal.addEventListener('abort', cancel, { once: true })
      try {
        worker!.postMessage({ id, url })
      } catch {
        close()
      }
    })
  }
}
