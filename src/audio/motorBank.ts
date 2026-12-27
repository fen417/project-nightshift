import type { Model } from '../../shared/catalog'
import { clamp } from '../../shared/roads'
import { gain, smooth, type Mixer } from './mixer'

type Shape = Model['shape']

// Six loaded bands followed by two closed-throttle bands. Each second
// contains an integer number of complete 720-degree cycles. The 100 ms
// handles on both sides keep codec padding and neighbouring takes outside
// the loop, even if the output device runs at a different rate.
const revs = [960, 1560, 2400, 3480, 4800, 6480, 2520, 4680]
const player = [0, 1, 2, 3, 4, 5, 6, 7]
const traffic = [1, 3, 5]
const rate = 24000
const offset = (i: number) => 0.1 + 1.2 * i

class MotorLibrary {
  private buffers = new Map<Shape, AudioBuffer>()
  private pending = new Set<Shape>()
  private retry = new Map<Shape, number>()
  private decoder?: OfflineAudioContext
  constructor(private mixer: Mixer) {}

  get(shape: Shape, nearby: boolean, t: number) {
    const ready = this.buffers.get(shape)
    if (
      !ready &&
      !this.pending.has(shape) &&
      !(nearby && this.pending.size) &&
      t >= (this.retry.get(shape) ?? 0) &&
      !this.mixer.requests.signal.aborted
    )
      void this.load(shape)
    return ready
  }

  private async load(shape: Shape) {
    this.pending.add(shape)
    const { signal } = this.mixer.requests
    try {
      const url = new URL(`../../assets/sounds/motor-${shape}.ogg`, import.meta.url)
      const response = await fetch(url, { signal })
      if (!response.ok) throw Error('Engine recording unavailable')
      const data = await response.arrayBuffer()
      if (signal.aborted) return
      this.decoder ??= new OfflineAudioContext(1, 1, rate)
      const buffer = await this.decoder.decodeAudioData(data)
      if (signal.aborted) return
      if (buffer.duration < 9.54 || buffer.numberOfChannels !== 1) throw Error('Invalid engine recording')
      const pcm = buffer.getChannelData(0)
      const size = buffer.sampleRate
      const fade = Math.round(size * 0.056)
      for (let i = 0; i < revs.length; i++) {
        const tail = Math.round(offset(i) * size) + size - fade
        // Both handles are copies of the same phase. Linear interpolation
        // avoids a 3 dB bump that an equal-power fade would introduce here.
        for (let k = 0; k < fade; k++)
          pcm[tail + k] += (pcm[tail + k - size] - pcm[tail + k]) * (k / (fade - 1))
      }
      this.buffers.set(shape, buffer)
    } catch {
      // The firing-order fallback keeps working offline or without Opus.
      this.retry.set(shape, this.mixer.ctx.currentTime + 60)
    } finally {
      this.pending.delete(shape)
    }
  }
}

const libraries = new WeakMap<Mixer, MotorLibrary>()
type Layer = { index: number; source: AudioBufferSourceNode; volume: GainNode; level: number }

// Keep the crank phase continuous at a band crossing, on a shift and while
// lifting. Never start a sample in response to a steering or throttle edge.
export class MotorBank {
  private library: MotorLibrary
  private shape?: Shape
  private layers: Layer[] = []
  private bands: number[]
  private lastRate = 0
  private levels = new Float32Array(revs.length)

  constructor(
    private mixer: Mixer,
    private destination: AudioNode,
    private nearby = false,
  ) {
    this.library = libraries.get(mixer) ?? new MotorLibrary(mixer)
    libraries.set(mixer, this.library)
    this.bands = nearby ? traffic : player
  }

  prepare(shape: Shape) {
    return !!this.library.get(shape, this.nearby, this.mixer.ctx.currentTime)
  }

  stop(t: number) {
    for (const layer of this.layers) {
      smooth(layer.volume.gain, 0, t, 0.014)
      layer.source.stop(t + 0.09)
    }
    this.shape = undefined
    this.layers.length = 0
  }

  private start(shape: Shape, rpm: number, t: number) {
    const buffer = this.library.get(shape, this.nearby, t)
    if (!buffer) return false
    this.shape = shape
    this.lastRate = rpm
    const start = this.mixer.ctx.currentTime + 0.004
    for (const index of this.bands) {
      const source = this.mixer.ctx.createBufferSource()
      const volume = gain(this.destination)
      source.buffer = buffer
      source.loop = true
      source.loopStart = offset(index)
      source.loopEnd = source.loopStart + 1
      source.playbackRate.value = rpm / revs[index]
      source.connect(volume)
      source.onended = () => {
        source.disconnect()
        volume.disconnect()
      }
      source.start(start, source.loopStart)
      this.layers.push({ index, source, volume, level: 0 })
    }
    return true
  }

  private blend(a: number, b: number, f: number, strength: number) {
    // The dechirped bands share a firing harmonic, but have different
    // exhaust and mechanical noise. Compensate only the uncorrelated part.
    const k = strength * (1 + 0.52 * f * (1 - f))
    this.levels[a] += k * (1 - f)
    this.levels[b] += k * f
  }

  update(shape: Shape, rpm: number, load: number, t: number, pitch = 1) {
    const target = rpm * pitch
    if (this.shape !== shape) {
      if (this.shape) this.stop(t)
      if (!this.start(shape, target, t)) return false
    }
    this.levels.fill(0)
    const coast = this.nearby ? 0 : (1 - load) * clamp((rpm - 1180) / 1120) * 0.88
    let next = 1
    const count = this.nearby ? traffic.length : 6
    while (next < count - 1 && rpm > revs[this.bands[next]]) next++
    const a = this.bands[next - 1],
      b = this.bands[next]
    this.blend(a, b, clamp((rpm - revs[a]) / (revs[b] - revs[a])), 1 - coast)
    if (coast) this.blend(6, 7, clamp((rpm - revs[6]) / (revs[7] - revs[6])), coast)
    const change = Math.abs(target - this.lastRate) > 0.6
    for (const layer of this.layers) {
      const i = layer.index
      if (change) smooth(layer.source.playbackRate, target / revs[i], t, 0.023)
      const level = this.levels[i]
      if (level === layer.level || (level > 0 && Math.abs(level - layer.level) < 0.002)) continue
      smooth(layer.volume.gain, level, t, 0.024)
      layer.level = level
    }
    if (change) this.lastRate = target
    return true
  }
}
