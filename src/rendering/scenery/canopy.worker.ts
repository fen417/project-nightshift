import { buildCanopy } from './canopyGeometry'
import type { CanopySite } from './canopySites'

self.onmessage = ({ data }: MessageEvent<{ sites: CanopySite[]; tier: number }>) => {
  const packed = buildCanopy(data.sites, data.tier)
  self.postMessage(packed, { transfer: Object.values(packed).map((a) => a.buffer) })
}
