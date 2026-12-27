import { decodeShell, type VehicleAsset } from './glb'
import { exteriorPanels, packExterior } from './exteriorData'
import { refinedVehicleAsset } from './refinedVehicleAsset'
import type { TrafficTask } from './vehiclePreparation'

// Reuse the immutable decoder result for the same model and overlapping
// requests. The returned, painted streams are new, transferable arrays.
const decoded = new Map<string, Promise<VehicleAsset>>()
function load(url: string, shape: string) {
  let promise = decoded.get(url)
  if (!promise) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12000)
    promise = fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error('Traffic GLB unavailable')
        return decodeShell(await response.arrayBuffer(), shape)
      })
      .finally(() => clearTimeout(timer))
    const request = promise
    promise.catch(() => {
      if (decoded.get(url) === request) decoded.delete(url)
    })
  }
  decoded.delete(url)
  decoded.set(url, promise)
  if (decoded.size > 5) decoded.delete(decoded.keys().next().value!)
  return promise
}

self.onmessage = async ({ data }: MessageEvent<TrafficTask>) => {
  const { ticket, layout, url, high } = data
  try {
    const asset = await load(url, layout.shape)
    const source = high ? refinedVehicleAsset(asset, layout.shape) : asset
    const part = (glass: boolean) => packExterior(exteriorPanels(source, glass, false, layout), layout.shape)
    const buffers = { body: part(false), glass: part(true) }
    const transfer = [...Object.values(buffers.body), ...Object.values(buffers.glass)].map((a) => a.buffer)
    self.postMessage({ ticket, buffers }, { transfer })
  } catch {
    self.postMessage({ ticket })
  }
}
