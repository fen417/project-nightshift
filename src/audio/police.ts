import type { Pursuit } from '../../shared/police/pursuit'
import type { RacePolice } from '../../shared/police/racePolice'
import { clamp, distance } from '../../shared/roads'
import { doppler, relative } from './city'
import { Dispatcher, joinRadio, radioClip, type Transmission } from './dispatch'
import { filter, gain, oscillator, place, smooth, spot, type Mixer } from './mixer'
import { cues } from './recordings'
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
  private keys: AudioBuffer[] = []
  private audio?: AudioBuffer
  private loading?: Promise<void>
  private busy = 0
  private speechEnd = 0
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
    this.text = ''
    this.dispatch = new Dispatcher()
    this.m.duck = false
    for (const v of this.emitters) {
      v.level.gain.cancelScheduledValues(this.m.ctx.currentTime)
      v.level.gain.value = 0
    }
  }
  private async load() {
    void cues(this.m, 'radioKey').then((keys) => (this.keys = keys))
    try {
      const signal = this.m.requests.signal
      const r = await fetch(file, { signal })
      if (!r.ok) throw Error('radio')
      const bytes = await r.arrayBuffer()
      // Store the narrow-band mono recording at 16 kHz even on a 96 kHz DAC.
      const decoder = new OfflineAudioContext(1, 1, 16000)
      const buffer = await decoder.decodeAudioData(bytes)
      joinRadio(buffer)
      this.audio = buffer
    } catch {
      // Keep calls visible as subtitles if the audio file is unavailable.
    }
  }
  private play(buffer: AudioBuffer, at: number, level: number, offset = 0, duration = buffer.duration) {
    const source = this.m.ctx.createBufferSource()
    const envelope = gain(this.bus)
    const end = at + duration
    // De-click each cut of the concatenated radio file without shortening words.
    envelope.gain.setValueAtTime(0, at)
    envelope.gain.linearRampToValueAtTime(level, at + 0.003)
    envelope.gain.setValueAtTime(level, end - 0.008)
    envelope.gain.linearRampToValueAtTime(0, end)
    source.buffer = buffer
    source.connect(envelope)
    source.start(at, offset, duration)
    this.sources.add(source)
    source.onended = () => {
      this.sources.delete(source)
      source.disconnect()
      envelope.disconnect()
    }
  }
  private transmit(line: Transmission, t: number) {
    this.text = line.text
    const audio = this.audio
    const keyed = audio && this.keys.length === 4
    const key = line.ids[0]?.startsWith('ctrl.') ? 0 : 1
    let at = t + 0.086
    if (keyed) this.play(this.keys[key], t, 0.32)
    for (const id of line.ids) {
      const [from, length] = radioClip(id)
      if (audio) this.play(audio, at, 1, Math.max(0, from - 0.008), length + 0.008)
      at += length + 0.044
    }
    // One opening and one tail for the whole transmission, including
    // multi-part descriptions of a car. Leave the last syllable clear.
    if (keyed) this.play(this.keys[key + 2], at + 0.035, 0.26)
    this.speechEnd = at
    this.busy = at + (line.priority > 4 ? 0.35 : 0.72)
  }
  update(s: Pursuit, cabin: boolean) {
    const m = this.m,
      t = m.ctx.currentTime
    if (settings.police > 0) this.loading ??= this.load()
    this.dispatch.update(s)
    const enabled = settings.police > 0
    // Leave a short gap for the crash transient without interrupting an active call.
    const clear = s.now - s.lastCrash > 0.58 && s.player.impact < 0.12
    if (clear && t >= this.busy && (this.audio || !enabled || s.elapsed > 2.7 || !s.active)) {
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
    const m = this.m,
      player = s.player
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
