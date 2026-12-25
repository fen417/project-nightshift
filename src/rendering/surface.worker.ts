import { aggregateMap, bakeSurface, type BakeJob } from './surfaceBake'
import { loadSurfaceProbes } from './surfacePack'

self.onmessage = async ({ data }: MessageEvent<BakeJob & { baked?: string }>) => {
  // A small optional same-origin pack accelerates deterministic probes. Start
  // the fetch first, while the gravel is baking. If unsupported, stale or
  // slow, the fallback remains the original pure worker calculation.
  const pending = data.baked ? loadSurfaceProbes(data.baked, data) : undefined
  const aggregate = data.size ? aggregateMap(data.size) : undefined
  const baked = await pending
  const maps = { ...(baked ?? bakeSurface({ ...data, size: 0 })), aggregate }
  const probeSource = data.cells ? baked ? 'pack' : 'worker' : 'none'
  const transfer: Transferable[] = []
  if (maps.aggregate) transfer.push(maps.aggregate.buffer)
  if (maps.skyline) transfer.push(maps.skyline.buffer)
  if (maps.probes) transfer.push(maps.probes.buffer)
  self.postMessage({ ...maps, probeSource }, { transfer })
}
