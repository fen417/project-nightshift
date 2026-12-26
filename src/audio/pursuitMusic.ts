import type { Pursuit } from '../../shared/police/pursuit'
import { settings } from '../settings'
import { filter, gain, smooth, type Mixer } from './mixer'

export const pursuitTitle = 'Maximum Heat Pursuit'

// Cues follow the recorded beats (the tempo drifts from 144 to 146).
const cues = {
  contact: {
    url: new URL('../../assets/music/heat-contact.ogg', import.meta.url).href,
    beats: 32,
    level: 1.26,
  },
  chase: { url: new URL('../../assets/music/heat-chase.ogg', import.meta.url).href, beats: 128, level: 1.14 },
  intercept: {
    url: new URL('../../assets/music/heat-intercept.ogg', import.meta.url).href,
    beats: 128,
    level: 1,
  },
  maximum: {
    url: new URL('../../assets/music/heat-maximum.ogg', import.meta.url).href,
    beats: 144,
    level: 0.91,
  },
  finish: { url: new URL('../../assets/music/heat-finish.ogg', import.meta.url).href, beats: 0, level: 0.9 },
}
type Cue = keyof typeof cues
type Main = 'chase' | 'intercept' | 'maximum'
const main = (stage: Cue): stage is Main => stage === 'chase' || stage === 'intercept' || stage === 'maximum'
type Voice = {
  name: Cue
  source: AudioBufferSourceNode
  volume: GainNode
  tone: BiquadFilterNode
  level: GainNode
  searching: boolean
  at: number
  beat: number
}

// Only the opening cue is prefetched in town. Keep the two short clips
// and just the current high-energy section decoded between transitions.
export class PursuitMusic {
  private buffers = new Map<Cue, AudioBuffer>()
  private loading = new Set<Cue>()
  private unavailable = new Set<Cue>()
  private voices = new Set<Voice>()
  private current?: Voice
  private requested?: Main
  private introPlayed = false
  constructor(private m: Mixer) {}
  private get(name: Cue) {
    const data = this.buffers.get(name)
    if (!data && !this.loading.has(name) && !this.unavailable.has(name)) void this.load(name)
    return data
  }
  private async load(name: Cue) {
    this.loading.add(name)
    const { signal } = this.m.requests
    try {
      const r = await fetch(cues[name].url, { signal })
      if (!r.ok) throw Error('Music unavailable')
      const data = await this.m.ctx.decodeAudioData(await r.arrayBuffer())
      if (signal.aborted || (main(name) && this.requested !== name)) return
      if (main(name)) for (const key of this.buffers.keys()) if (main(key)) this.buffers.delete(key)
      this.buffers.set(name, data)
    } catch {
      // Retain the last playable loop, or the regular radio on a cold start.
      this.unavailable.add(name)
    } finally {
      this.loading.delete(name)
    }
  }
  // Keep the playhead running while patrols search. A separate envelope
  // leaves beat-aligned stage fades and radio ducking independent.
  private searchMix(voice: Voice, searching: boolean, now: number) {
    if (voice.searching === searching) return
    voice.searching = searching
    const time = searching ? 0.32 : 0.105
    smooth(voice.level.gain, searching ? 0.64 : 1, now, time)
    smooth(voice.tone.gain, searching ? -9 : 0, now, time)
  }
  private play(name: Cue, data: AudioBuffer, now: number, searching = false) {
    const ctx = this.m.ctx
    const old = this.current
    const cue = cues[name]
    const beat = cue.beats ? data.duration / cue.beats : 0
    let at = now + 0.015
    if (old) {
      const fade = 0.17
      if (old.beat && name !== 'finish') {
        const beat = old.at + Math.ceil((at - old.at) / old.beat) * old.beat
        // A one-shot intro needs room to fade before its buffer runs out.
        at =
          old.name === 'contact'
            ? Math.max(at, Math.min(beat, old.at + old.source.buffer!.duration - fade))
            : beat
      }
      const out = old.volume.gain
      out.cancelScheduledValues(at)
      out.setValueAtTime(out.value, at)
      out.linearRampToValueAtTime(0, at + fade)
      old.source.stop(at + fade + 0.015)
    }
    const source = ctx.createBufferSource()
    source.buffer = data
    source.loop = main(name)
    if (name === 'contact') this.introPlayed = true
    const level = gain(this.m.buses.music, 1)
    const tone = filter(level, 1250, 'highshelf')
    if (old?.searching && name !== 'finish' && searching) {
      level.gain.value = old.level.gain.value
      tone.gain.value = old.tone.gain.value
    }
    const volume = gain(tone)
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(cue.level, at + (old ? 0.087 : 0.17))
    source.connect(volume)
    const voice = { source, volume, tone, level, searching: false, name, at, beat }
    this.voices.add(voice)
    source.onended = () => {
      this.voices.delete(voice)
      source.disconnect()
      volume.disconnect()
      tone.disconnect()
      level.disconnect()
      // If the main section cannot load, let the radio resume instead
      // of replaying the 13-second intro for the rest of the pursuit.
      if (name === 'contact' && this.current === voice) this.current = undefined
    }
    source.start(at)
    this.current = voice
  }
  reset() {
    for (const v of this.voices) {
      v.source.stop()
      v.volume.disconnect()
    }
    this.voices.clear()
    this.current = undefined
    this.introPlayed = false
    this.requested = undefined
    this.unavailable.clear()
    for (const key of this.buffers.keys()) if (key !== 'contact') this.buffers.delete(key)
  }
  update(s?: Pursuit) {
    const cur = this.current
    if (!s || settings.music <= 0) {
      if (cur || this.introPlayed) this.reset()
      return false
    }
    const now = this.m.ctx.currentTime
    const contact = this.get('contact')
    if (!s.active) {
      this.introPlayed = false
      if (!cur) return false
      if (cur.name !== 'finish') {
        const tail = this.buffers.get('finish')
        if (!tail) {
          this.reset()
          return false
        }
        this.play('finish', tail, now)
        this.requested = undefined
        for (const key of this.buffers.keys()) if (main(key)) this.buffers.delete(key)
        return true
      }
      // The ending has a natural decay. Fade the suspended song back in
      // beneath it instead of waiting for the silent end of the cue.
      if (now - cur.at < 4.2) return true
      this.current = undefined
      return false
    }
    const stage = s.level >= 4 ? 'maximum' : s.level >= 2 ? 'intercept' : 'chase'
    this.requested = stage
    const section = this.get(stage)
    const searching = s.phase === 'search'
    this.get('finish')
    let target: Cue = stage
    if (!cur && !searching && !this.introPlayed && stage === 'chase' && contact) target = 'contact'
    else if (
      cur?.name === 'contact' &&
      stage === 'chase' &&
      now - cur.at < cur.beat * (cues.contact.beats - 0.85)
    )
      target = 'contact'
    const data = target === 'contact' ? contact : section
    if (target !== cur?.name && data) this.play(target, data, now, searching)
    else if (!cur && !searching && !this.introPlayed && contact) this.play('contact', contact, now)
    if (this.current) this.searchMix(this.current, searching, now)
    return !!this.current
  }
}
