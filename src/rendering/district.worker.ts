import { fetchDistrict } from './districtFetch'

// Keep the fetch and the complete gzip stream in one realm. Only the final
// ArrayBuffer crosses to the render thread, without a structured clone.
const pending = new Map<number, AbortController>()
self.onmessage = async ({ data: { id, url } }: MessageEvent<{ id: number; url?: string }>) => {
  if (!url) {
    pending.get(id)?.abort()
    return
  }
  const controller = new AbortController()
  pending.set(id, controller)
  try {
    const buffer = await fetchDistrict(url, controller.signal)
    if (!controller.signal.aborted) self.postMessage({ id, buffer }, { transfer: [buffer] })
  } catch {
    if (!controller.signal.aborted) self.postMessage({ id })
  } finally {
    pending.delete(id)
  }
}
