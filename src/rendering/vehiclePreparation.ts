import type { Scene } from '@babylonjs/core/scene'
import type { ExteriorBuffers, PanelSelection } from './exteriorData'

export type TrafficTask = { ticket: number; url: string; layout: PanelSelection; high: boolean }
type Buffers = { body: ExteriorBuffers; glass: ExteriorBuffers }
type Resolve = (value?: Buffers) => void

// One queue per scene. Pending work never owns a mesh; requestDetail checks
// the lifetime of the car and its current LOD ticket before any GPU upload.
class TrafficPreparation {
  private serial = 0
  private pending = new Map<number, Resolve>()
  private worker?: Worker
  constructor(scene: Scene) {
    try {
      const worker = (this.worker = new Worker(new URL('./vehicle.worker.ts', import.meta.url), {
        type: 'module',
      }))
      worker.onmessage = ({ data }: MessageEvent<{ ticket: number; buffers?: Buffers }>) => {
        this.pending.get(data.ticket)?.(data.buffers)
        this.pending.delete(data.ticket)
      }
      worker.onerror = worker.onmessageerror = this.close
      scene.onDisposeObservable.addOnce(this.close)
    } catch {
      this.close()
    }
  }
  private close = () => {
    this.worker?.terminate()
    this.worker = undefined
    for (const resolve of this.pending.values()) resolve()
    this.pending.clear()
  }
  prepare(url: string, layout: PanelSelection, high: boolean) {
    const worker = this.worker
    if (!worker) return
    return new Promise<Buffers | undefined>((resolve) => {
      const ticket = ++this.serial
      this.pending.set(ticket, resolve)
      try {
        worker.postMessage({ ticket, layout, url, high } satisfies TrafficTask)
      } catch {
        this.close()
      }
    })
  }
}

const workers = new WeakMap<Scene, TrafficPreparation>()
export function prepareTraffic(scene: Scene, url: string, layout: PanelSelection, high: boolean) {
  if (typeof Worker === 'undefined') return
  let queue = workers.get(scene)
  if (!queue) workers.set(scene, (queue = new TrafficPreparation(scene)))
  return queue.prepare(url, layout, high)
}
