import { random } from '../../shared/roads'
import { settings } from '../settings'

export const channels = ['engine', 'world', 'police', 'music', 'ui'] as const
function context() {
  // A device running at 192 kHz should not quadruple HRTF, compressor and
  // ambience work. Permit native rates when the device cannot resample.
  try {
    return new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 })
  } catch {
    return new AudioContext({ latencyHint: 'interactive' })
  }
}

export function ceiling(v: number) {
  const x = Math.abs(v)
  return x <= 0.74 ? v : Math.sign(v) * (0.74 + 0.2 * Math.tanh((x - 0.74) / 0.2))
}

// AudioContext.currentTime freezes with the pause menu. Schedule transients
// against that clock so they keep their rhythm even during a slow render.
export function smooth(param: AudioParam, value: number, now: number, seconds = 0.048) {
  param.setTargetAtTime(value, now, seconds)
}
export function gain(to: AudioNode, level = 0) {
  const node = to.context.createGain()
  node.gain.value = level
  node.connect(to)
  return node
}
export function filter(to: AudioNode, freq: number, kind: BiquadFilterType = 'lowpass', q = 0.62) {
  const f = to.context.createBiquadFilter()
  f.type = kind
  f.frequency.value = freq
  f.Q.value = q
  f.connect(to)
  return f
}
export function oscillator(to: AudioNode, type: OscillatorType, frequency: number) {
  const v = to.context.createOscillator()
  v.type = type
  v.frequency.value = frequency
  v.connect(to)
  v.start()
  return v
}
export function spot(to: AudioNode, distance: number, hrtf = false) {
  const p = to.context.createPanner()
  p.panningModel = hrtf ? 'HRTF' : 'equalpower'
  p.distanceModel = 'inverse'
  p.refDistance = distance
  p.rolloffFactor = 1.3
  p.connect(to)
  return p
}
export function place(p: PannerNode, x: number, y: number, z: number, t: number, seconds = 0.037) {
  smooth(p.positionX, x, t, seconds)
  smooth(p.positionY, y, t, seconds)
  smooth(p.positionZ, z, t, seconds)
}

export class Mixer {
  readonly ctx = context()
  readonly requests = new AbortController()
  readonly mix = this.ctx.createDynamicsCompressor()
  readonly output = this.ctx.createGain()
  readonly buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 4, this.ctx.sampleRate)
  duck = false
  readonly buses = {
    police: gain(this.mix),
    engine: gain(this.mix),
    world: gain(this.mix),
    music: gain(this.mix),
    ui: gain(this.mix),
  }
  private rng = random(0xd05)
  private active = new Set<AudioScheduledSourceNode>()
  private volumes = { police: -1, engine: -1, world: -1, ui: -1, music: -1 }
  constructor() {
    const data = this.buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = this.rng() * 2 - 1
    this.mix.threshold.value = -12
    this.mix.knee.value = 10
    this.mix.ratio.value = 7
    this.mix.attack.value = 0.004
    this.mix.release.value = 0.17
    // Preserve headroom when gear shift, collision and a kick coincide.
    const peaks = this.ctx.createWaveShaper()
    peaks.curve = Float32Array.from({ length: 4097 }, (_, i) => ceiling(i / 2048 - 1))
    this.output.gain.value = 0.92
    this.mix.connect(peaks).connect(this.output).connect(this.ctx.destination)
    this.levels(true)
  }
  levels(immediate = false) {
    const t = this.ctx.currentTime
    for (const key of channels) {
      const value = settings[key] * (key === 'music' && this.duck ? 0.44 : 1)
      if (!immediate && value === this.volumes[key]) continue
      this.volumes[key] = value
      const vol = this.buses[key].gain
      if (immediate) {
        vol.cancelScheduledValues(t)
        vol.setValueAtTime(value, t)
      } else smooth(vol, value, t, key === 'music' ? 0.083 : 0.012)
    }
  }
  // Loops have separate playback offsets to avoid correlated wind/road noise.
  noise(to: AudioNode, freq: number, q = 0.8) {
    const volume = gain(to)
    const tone = filter(volume, freq, 'bandpass', q)
    const src = this.ctx.createBufferSource()
    src.buffer = this.buffer
    src.loop = true
    src.connect(tone)
    src.start(0, this.rng() * this.buffer.duration)
    return { volume, tone }
  }
  private envelope(
    src: AudioScheduledSourceNode,
    bus: AudioNode,
    t: number,
    level: number,
    duration: number,
    attack: number,
    sustain: number,
  ) {
    const volume = gain(bus)
    const v = volume.gain
    const a = t + Math.min(duration * 0.28, attack)
    v.setValueAtTime(0, t)
    v.linearRampToValueAtTime(level, a)
    if (sustain > 0) v.linearRampToValueAtTime(level * 0.87, a + (t + duration - a) * sustain)
    v.exponentialRampToValueAtTime(0.00001, t + duration)
    this.active.add(src)
    src.onended = () => {
      this.active.delete(src)
      src.disconnect()
      volume.disconnect()
    }
    return volume
  }
  note(
    bus: AudioNode,
    t: number,
    f: number,
    level: number,
    duration: number,
    tail = f,
    type: OscillatorType = 'sine',
    attack = 0.004,
    sustain = 0,
  ) {
    if (level <= 0) return
    const v = this.ctx.createOscillator()
    v.type = type
    v.frequency.setValueAtTime(f, t)
    if (f !== tail) v.frequency.exponentialRampToValueAtTime(tail, t + duration)
    v.connect(this.envelope(v, bus, t, level, duration, attack, sustain))
    v.start(t)
    v.stop(t + duration + 0.011)
  }
  hit(
    bus: AudioNode,
    t: number,
    f: number,
    level: number,
    duration: number,
    q = 0.91,
    attack = 0.002,
    sustain = 0,
  ) {
    if (level <= 0) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.buffer
    src.loop = true
    const v = this.envelope(src, bus, t, level, duration, attack, sustain)
    src.connect(filter(v, f, 'bandpass', q))
    src.start(t, this.rng() * this.buffer.duration)
    src.stop(t + duration + 0.006)
  }
  clip(bus: AudioNode, buffer: AudioBuffer, level: number, rate: number, pan = 0, delay = 0) {
    const src = this.ctx.createBufferSource(),
      volume = gain(bus, level)
    src.buffer = buffer
    src.playbackRate.value = rate
    const panner = pan ? this.ctx.createStereoPanner() : undefined
    if (panner) {
      panner.pan.value = pan
      src.connect(panner).connect(volume)
    } else src.connect(volume)
    this.active.add(src)
    src.onended = () => {
      this.active.delete(src)
      src.disconnect()
      panner?.disconnect()
      volume.disconnect()
    }
    src.start(this.ctx.currentTime + delay)
  }
  clear() {
    // On restart there can still be scheduled hi-hats or a thunder tail.
    for (const node of this.active) node.stop(this.ctx.currentTime)
    this.active.clear()
  }
}
