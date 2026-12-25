import type { Pursuit } from '../../shared/police/pursuit'
import type { RacePolice } from '../../shared/police/racePolice'
import { clamp, distance } from '../../shared/roads'
import { doppler, relative } from './city'
import { Dispatcher, radioClip, type Transmission } from './dispatch'
import { filter, gain, oscillator, place, smooth, spot, type Mixer } from './mixer'
import { settings } from '../settings'
const file = new URL('../../assets/sounds/pursuit-radio.mp3', import.meta.url).href
function siren(m: Mixer) {
  const speaker = spot(m.buses.world, 10.5)
  const level = gain(speaker)
  const cone = filter(level, 2700)
  const fundamental = oscillator(cone, 'sine', 560)
  const harmonic = oscillator(gain(cone, 0.38), 'triangle', 1120)
  return { level, speaker, fundamental, harmonic }
}
export class PoliceAudio {
  private dispatch = new Dispatcher()
  private emitters
  private sources = new Set<AudioBufferSourceNode>()
  private audio?: AudioBuffer
  private loading?: Promise<void>
  private busy = 0
  private speechEnd = 0
  private lastBreak = -100
  private lastCrash = -100
  private lastFlat = -100
  private lastFall = -100
  private bus
  private text = ''
  constructor(private m: Mixer) {
    this.emitters = [siren(m), siren(m)]
    this.bus = gain(m.buses.police, 0.82)
  }
  reset() {
    for (const a of this.sources) a.stop()
    this.sources.clear()
    this.speechEnd = this.busy = 0
    this.lastBreak = this.lastFlat = this.lastFall = this.lastCrash = -100
    this.text = ''
    this.dispatch = new Dispatcher()
    this.m.duck = false
    for (const v of this.emitters) {
      v.level.gain.cancelScheduledValues(this.m.ctx.currentTime)
      v.level.gain.value = 0
    }
  }
  private async load() {
    try {
      const signal = this.m.requests.signal
      const r = await fetch(file, { signal })
      if (!r.ok) throw Error('radio')
      const bytes = await r.arrayBuffer()
      // Store the narrow-band mono recording at 16 kHz even on a 96 kHz DAC.
      const decoder = new OfflineAudioContext(1, 1, 16000)
      this.audio = await decoder.decodeAudioData(bytes)
    } catch {
      // Keep calls visible as subtitles if the audio file is unavailable.
    }
  }
  private transmit(line: Transmission, t: number) {
    const m = this.m
    let at = t + 0.129
    const channel = this.bus
    this.text = line.text
    if (this.audio) {
      m.hit(channel, t, 2580, 0.19, 0.158, 0.64)
      m.note(channel, t + 0.018, 1180, 0.047, 0.074, 1014)
    }
    for (const id of line.ids) {
      const [from, length] = radioClip(id)
      if (this.audio) {
        const source = m.ctx.createBufferSource()
        source.buffer = this.audio
        source.connect(channel)
        source.start(at, Math.max(0, from - 0.022), length + 0.063)
        this.sources.add(source)
        source.onended = () => {
          this.sources.delete(source)
          source.disconnect()
        }
      }
      at += length + 0.044
    }
    if (this.audio) {
      m.hit(channel, t + 0.074, 2920, 0.018, at - t, 0.76, 0.02, 0.95)
      m.hit(channel, at, 2100, 0.216, 0.153, 0.57)
      m.note(channel, at + 0.064, 1230, 0.036, 0.054, 834)
    }
    this.speechEnd = at
    this.busy = at + (line.priority > 4 ? 0.35 : 0.72)
  }
  private effects(s: Pursuit, t: number) {
    const m = this.m,
      bus = m.buses.world
    if (s.lastBreak > this.lastBreak) {
      this.lastBreak = s.lastBreak
      m.hit(bus, t, 213, 0.9, 0.26)
      for (let i = 0; i < 6; i++) m.hit(bus, t + 0.022 * i, 380 + i * 319, 0.47 - i * 0.06, 0.23, 2.47)
    }
    if (s.lastFlat > this.lastFlat) {
      if (s.lastFlat - this.lastFlat > 0.44) {
        m.hit(bus, t, 302, 0.94, 0.17)
        m.hit(bus, t + 0.04, 4837, 0.32, 1.74, 0.6)
      }
      this.lastFlat = s.lastFlat
    }
    if (s.lastCrash > this.lastCrash) {
      this.lastCrash = s.lastCrash
      m.hit(bus, t, 117, 1.39, 0.584)
      m.hit(bus, t + 0.025, 2114, 0.434, 0.693)
      m.note(bus, t + 0.035, 226, 0.131, 0.6, 38, 'triangle')
    }
    const fall = s.lastFall
    if (fall && fall.at > this.lastFall) {
      this.lastFall = fall.at
      m.hit(bus, t, 803, 0.66, 0.84)
      m.note(bus, t, 530, 0.082, 1.49, 103, 'sawtooth', 0.18, 0.56)
      for (let j = 0; j < 3; j++) m.hit(bus, t + 0.3 + j * 0.53, 134 - j * 33, 1.45, 1.08, 0.73, 0.03, 0.1)
      for (let j = 0; j < 9; j++) m.hit(bus, t + 1.27 + j * 0.083, 440 + j * 466, 0.536 - j * 0.047, 0.74, 2)
    }
  }
  update(s: Pursuit, cabin: boolean) {
    const m = this.m,
      t = m.ctx.currentTime
    if (settings.police > 0) this.loading ??= this.load()
    this.dispatch.update(s)
    this.effects(s, t)
    const enabled = settings.police > 0
    if (t >= this.busy && (this.audio || !enabled || s.elapsed > 2.7 || !s.active)) {
      const next = this.dispatch.next()
      if (next) this.transmit(next, t)
    }
    const speaking = t < this.speechEnd
    m.duck = speaking && enabled && !!this.audio
    s.transmission = speaking ? this.text : ''
    this.sirens(s, cabin, t)
  }
  updateRace(s: RacePolice, cabin: boolean) {
    this.sirens(s, cabin, this.m.ctx.currentTime)
  }
  private sirens(s: Pursuit | RacePolice, cabin: boolean, t: number) {
    const m = this.m, player = s.player
    const nearby = s.units
      .filter((u) => u.siren && distance(player, u.car) < 132)
      .sort((a, b) => distance(player, a.car) - distance(player, b.car))
    for (const [i, h] of this.emitters.entries()) {
      const u = nearby[i]
      if (!u) {
        smooth(h.level.gain, 0, t, 0.11)
        continue
      }
      const p = relative(player, u.car)
      place(h.speaker, p.x, 1.46 + p.y, p.z, t)
      const rate = doppler(player, u.car),
        phase = t + u.id * 0.72
      const fast = u.duty === 'block' || phase % 9 < 2.68
      const freq = (u.tier === 2 ? 0.82 : 1) * (735 + Math.sin(phase * (fast ? 13.42 : 3.26)) * 257) * rate
      smooth(h.fundamental.frequency, freq, t, 0.018)
      smooth(h.harmonic.frequency, freq * 2.01, t, 0.021)
      smooth(
        h.level.gain,
        (cabin ? 0.124 : 0.172) * (i ? 0.6 : 1) * (m.duck ? 0.57 : 1) * clamp((132 - p.distance) / 45),
        t,
        0.06,
      )
    }
  }
}
