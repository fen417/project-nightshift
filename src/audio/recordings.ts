import { gain, smooth, type Mixer } from './mixer'

export const recordings = {
  starter: new URL('../../assets/sounds/starter.ogg', import.meta.url).href,
  nitrous: new URL('../../assets/sounds/nitrous.ogg', import.meta.url).href,
  spool: new URL('../../assets/sounds/spool.ogg', import.meta.url).href,
  linkage: new URL('../../assets/sounds/linkage.ogg', import.meta.url).href,
  radioKey: new URL('../../assets/sounds/radio-key.ogg', import.meta.url).href,
  street: new URL('../../assets/sounds/rain-street.mp3', import.meta.url).href,
  roof: new URL('../../assets/sounds/rain-roof.mp3', import.meta.url).href,
  thunder: new URL('../../assets/sounds/thunder.mp3', import.meta.url).href,
  spray: new URL('../../assets/sounds/spray.mp3', import.meta.url).href,
  rolling: new URL('../../assets/sounds/rolling.mp3', import.meta.url).href,
  grit: new URL('../../assets/sounds/grit.mp3', import.meta.url).href,
  rattle: new URL('../../assets/sounds/rattle.mp3', import.meta.url).href,
  puddle: new URL('../../assets/sounds/puddle.mp3', import.meta.url).href,
  'crush-a': new URL('../../assets/sounds/crush-a.mp3', import.meta.url).href,
  'crush-b': new URL('../../assets/sounds/crush-b.mp3', import.meta.url).href,
  'dent-a': new URL('../../assets/sounds/dent-a.mp3', import.meta.url).href,
  'dent-b': new URL('../../assets/sounds/dent-b.mp3', import.meta.url).href,
  shards: new URL('../../assets/sounds/shards.mp3', import.meta.url).href,
  jounce: new URL('../../assets/sounds/jounce.mp3', import.meta.url).href,
  latch: new URL('../../assets/sounds/latch.mp3', import.meta.url).href,
  skid: new URL('../../assets/sounds/skid.mp3', import.meta.url).href,
}

export async function decode(mixer: Mixer, file: keyof typeof recordings) {
  try {
    const response = await fetch(recordings[file], { signal: mixer.requests.signal })
    if (!response.ok) return
    const data = await response.arrayBuffer()
    if (!mixer.requests.signal.aborted) return await mixer.ctx.decodeAudioData(data)
  } catch {
    // The filtered backup can still follow the car on a broken connection.
  }
}

// Compact mono cue sheets. Keep each event independent so resets can
// cancel individual sources without ever playing the neighbouring cue.
export async function cues(mixer: Mixer, file: 'nitrous' | 'radioKey' | 'linkage') {
  const pack = await decode(mixer, file)
  if (!pack || mixer.requests.signal.aborted) return []
  const [count, seconds] = { nitrous: [2, 0.52], radioKey: [4, 0.2], linkage: [3, 0.36] }[file]
  if (pack.duration < count * seconds - 0.004) return []
  const n = Math.round(seconds * pack.sampleRate)
  const pcm = pack.getChannelData(0)
  return Array.from({ length: count }, (_, i) => {
    const cue = mixer.ctx.createBuffer(1, n, pack.sampleRate)
    cue.getChannelData(0).set(pcm.subarray(n * i, n * (i + 1)))
    return cue
  })
}

// Crossfade in decoded samples instead of trusting encoder padding metadata.
// Tail -> first window, then wrap to the first untouched sample after it.
export function joinLoop(data: Float32Array, pad: number, length: number) {
  const end = data.length - pad
  const start = pad + length
  if (pad < 0 || length < 2 || end - length <= start) throw RangeError('Short audio loop')
  for (let i = 0; i < length; i++) {
    const a = (i * Math.PI * 0.5) / (length - 1)
    data[end - length + i] = data[end - length + i] * Math.cos(a) + data[pad + i] * Math.sin(a)
  }
  return { start, end }
}

export class RoadLoop {
  readonly volume: GainNode
  private backup?: GainNode
  private loop?: AudioBufferSourceNode
  private loading = false
  private rate = 1
  constructor(
    private mixer: Mixer,
    to: AudioNode,
    private file: 'street' | 'roof' | 'spray' | 'rolling' | 'skid' | 'grit' | 'rattle' | 'spool',
    hz: number,
    private fade: number,
  ) {
    this.volume = gain(to)
    if (file === 'street' || file === 'roof') {
      this.backup = mixer.noise(this.volume, hz, 0.9).volume
      this.backup.gain.value = 0.37
    }
  }
  prepare() {
    if (this.loading) return
    this.loading = true
    void decode(this.mixer, this.file).then((buffer) => {
      const { ctx, requests } = this.mixer
      if (!buffer || requests.signal.aborted || buffer.duration < 2 * this.fade + 0.15) return
      const sr = buffer.sampleRate,
        pad = Math.round(0.054 * sr),
        length = Math.round(this.fade * sr)
      const loop = ctx.createBufferSource()
      for (let i = 0; i < buffer.numberOfChannels; i++) {
        const { start, end } = joinLoop(buffer.getChannelData(i), pad, length)
        loop.loopStart = start / sr
        loop.loopEnd = end / sr
      }
      loop.buffer = buffer
      loop.loop = true
      loop.playbackRate.value = this.rate
      const entry = gain(this.volume)
      loop.connect(entry)
      loop.start(ctx.currentTime, loop.loopStart)
      smooth(entry.gain, 1, ctx.currentTime, 0.08)
      if (this.backup) smooth(this.backup.gain, 0, ctx.currentTime, 0.08)
      this.loop = loop
    })
  }
  set(level: number, rate: number, time: number, ease = 0.043) {
    if (level > 0.0005) this.prepare()
    smooth(this.volume.gain, level, time, ease)
    if (Math.abs(rate - this.rate) < 0.001) return
    this.rate = rate
    if (this.loop) smooth(this.loop.playbackRate, rate, time, 0.057)
  }
}
