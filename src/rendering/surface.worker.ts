import { bakeSurface, type BakeJob } from './surfaceBake'

self.onmessage = ({ data }: MessageEvent<BakeJob>) => {
  const maps = bakeSurface(data)
  const transfer: Transferable[] = []
  if (maps.aggregate) transfer.push(maps.aggregate.buffer)
  if (maps.skyline) transfer.push(maps.skyline.buffer)
  if (maps.probes) transfer.push(maps.probes.buffer)
  self.postMessage(maps, { transfer })
}
