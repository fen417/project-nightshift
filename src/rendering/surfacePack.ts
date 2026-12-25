// Versioned, lossless payload for static, deterministic reflection maps. The
// same sources are hashed on the client: a stale edition or different world
// cannot silently supply someone else's lighting; the worker falls back to a
// procedural bake. Aggregate remains local rather than downloading megabytes.
import { directions, skylinePages, type BakeJob, type SurfaceMaps } from './surfaceBake'

const magic = 0x3150534e // NSP1
const headerBytes = 20
const supported = (cells: number) => cells === 48 || cells === 96 || cells === 192

function signature(...arrays: (Float32Array | undefined)[]) {
  let hash = 2166136261
  for (const a of arrays) {
    hash = Math.imul(hash ^ (a?.length ?? -1), 16777619)
    if (!a) continue
    // Include exact Float32 values, not rounded coordinates or JSON strings.
    for (const v of new Uint32Array(a.buffer, a.byteOffset, a.length))
      hash = Math.imul(hash ^ v, 16777619)
  }
  return hash >>> 0
}
const lengths = (cells: number) => {
  const probe = cells * cells * directions * 4
  return { probe, skyline: probe * skylinePages }
}
export function packSurfaceProbes(job: BakeJob, maps: SurfaceMaps) {
  const { cells, lamps, walls, facades } = job
  if (!supported(cells) || !walls?.length || !facades?.length) throw Error('surface pack shape')
  const n = lengths(cells)
  if (maps.probes?.length !== n.probe || maps.skyline?.length !== n.skyline) throw Error('surface map shape')
  const packed = new Uint8Array(headerBytes + n.probe + n.skyline)
  const view = new DataView(packed.buffer)
  view.setUint32(0, magic, true)
  view.setUint32(4, cells, true)
  view.setUint32(8, signature(lamps), true)
  view.setUint32(12, signature(walls, facades), true)
  view.setUint32(16, n.probe, true)
  packed.set(maps.probes, headerBytes)
  packed.set(maps.skyline, headerBytes + n.probe)
  return packed
}

export function unpackSurfaceProbes(data: ArrayBuffer, job: BakeJob): Pick<SurfaceMaps, 'probes' | 'skyline'> {
  const { cells, lamps, walls, facades } = job
  if (!supported(cells)) throw Error('unsupported surface cells')
  const n = lengths(cells)
  if (data.byteLength !== headerBytes + n.probe + n.skyline) throw Error('surface pack length')
  const view = new DataView(data)
  if (view.getUint32(0, true) !== magic || view.getUint32(4, true) !== cells ||
      view.getUint32(8, true) !== signature(lamps) || view.getUint32(16, true) !== n.probe)
    throw Error('surface pack signature')
  const coat = !!walls?.length
  if (coat && view.getUint32(12, true) !== signature(walls, facades)) throw Error('surface skyline signature')
  // Exactly the same texels as the worker, with no PNG colour-space conversion
  // or interpolation. Copy only requested pages (the worker owns the buffers).
  return {
    probes: new Uint8Array(data.slice(headerBytes, headerBytes + n.probe)),
    ...(coat ? { skyline: new Uint8Array(data.slice(headerBytes + n.probe)) } : {}),
  }
}

export function bakedSurfaceURL(cells: number, version: string | undefined, base: string) {
  if (!supported(cells) || !version || !/^[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?$/.test(version)) return undefined
  return new URL('surfaces/' + encodeURIComponent(version) + '/' + cells + '.nsg', base).href
}

// Start a short bounded network attempt while the aggregate is being computed.
// A slow network or unsupported profile never becomes a required dependency.
export async function loadSurfaceProbes(url: string, job: BakeJob, budgetMs = 220) {
  if (typeof DecompressionStream === 'undefined') return undefined
  const controller = new AbortController()
  const deadline = setTimeout(() => controller.abort(), budgetMs)
  try {
    const response = await fetch(url, { signal: controller.signal, mode: 'same-origin', redirect: 'error' })
    if (!response.ok || !response.body) return undefined
    return unpackSurfaceProbes(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), job)
  } catch {
    return undefined
  } finally {
    clearTimeout(deadline)
  }
}
