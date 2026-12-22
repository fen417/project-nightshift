import { clamp } from '../../shared/roads'
import type { Run } from '../../shared/race'
import { settings } from '../settings'
import { filter, gain, smooth, type Mixer } from './mixer'

type Chart = {
  root: number
  tempo: number
  changes: number[]
  hook: number[]
  rhythm: number[]
  kick: number[]
}
// Intervals over the tonic. Each district has an eight-bar harmonic cycle,
// a different bass rhythm and a two-phrase lead with its own rests.
export const charts: Chart[] = [
  {
    root: 45,
    tempo: 105,
    changes: [0, 0, -4, -4, -2, -2, -5, -5],
    hook: [0, 7, 12, 7, 3, 10, 15, 10, -2, 5, 10, 17, -5, 7, 10, 14],
    rhythm: [0, 3, 6, 8, 11, 14],
    kick: [0, 4, 8, 12],
  },
  {
    root: 42,
    tempo: 117,
    changes: [0, 3, -2, 5, 0, 3, -4, -2],
    hook: [0, 3, 7, 12, 10, 7, 3, 0, 5, 7, 10, 14, 12, 10, 7, 3],
    rhythm: [0, 2, 5, 7, 10, 13, 15],
    kick: [0, 3, 8, 10, 14],
  },
  {
    root: 43,
    tempo: 110,
    changes: [0, 5, 10, 3, 0, 5, 7, -2],
    hook: [12, 7, 3, 5, 10, 7, 3, 2, 0, 7, 5, 3, 7, 10, 12, 15],
    rhythm: [0, 6, 8, 10, 13],
    kick: [0, 6, 8, 11],
  },
  {
    root: 40,
    tempo: 124,
    changes: [0, 0, 5, 3, 0, -2, 5, 7],
    hook: [0, 7, 12, 14, 15, 12, 10, 7, 5, 10, 12, 15, 19, 17, 12, 7],
    rhythm: [0, 3, 5, 8, 11, 12, 15],
    kick: [0, 4, 8, 11, 14],
  },
]
export const hz = (n: number) => 440 * 2 ** ((n - 69) / 12)
export function urgency(speed: number, run?: Run) {
  return clamp(
    Math.abs(speed) / 83 +
      (run?.event?.kind === 'duel' ? 0.33 : run?.event?.length ? 0.17 : 0) +
      (run?.event?.length ? 0.46 * clamp((run.progress / run.event.length - 0.58) / 0.38) : 0),
  )
}

export class Score {
  private studio: Mixer
  private keys: BiquadFilterNode
  private bass: BiquadFilterNode
  private music: GainNode
  private stereo: StereoPannerNode
  private when = 0
  private playing = false
  private area = 0
  beat = 0
  constructor(mixer: Mixer) {
    this.studio = mixer
    this.music = gain(mixer.buses.music, 1)
    this.stereo = mixer.ctx.createStereoPanner()
    this.stereo.connect(this.music)
    this.keys = filter(this.stereo, 2370)
    this.bass = filter(this.music, 401)
  }
  start() {
    this.when = this.studio.ctx.currentTime + 0.023
    this.beat = 0
  }
  private play(t: number, intensity: number, step: number) {
    const s = this.studio,
      n = this.beat % 16
    const bar = Math.floor(this.beat / 16) % 16
    const track = charts[this.area]
    const bass = track.root + track.changes[bar % 8]
    const major = [3, 8, 10].includes((bass - track.root + 12) % 12)
    if (n === 0) {
      const chord = [bass + 12, bass + (major ? 16 : 15), bass + 19, bass + 26]
      for (const [index, key] of chord.entries()) {
        const f = hz(key)
        s.note(this.keys, t + 0.022 * index, f, 0.053, step * 16, f * 1.003, 'triangle', step * 2, 0.37)
        s.note(this.keys, t + 0.041 * index, f * 1.006, 0.032, step * 15, f, 'sine', step * 2, 0.32)
      }
    }
    if (track.kick.includes(n)) {
      s.note(this.music, t, 148, 0.294 + 0.08 * intensity, 0.386, 31, 'sine', 0.003, 0.11)
      s.hit(this.music, t, 1490, 0.074, 0.047)
    }
    if (n === 4 || n === 12) {
      s.hit(this.music, t + 0.004, 2190, 0.218, 0.263, 0.83, 0.004, 0.057)
      s.hit(this.music, t + 0.022, 1581, 0.139, 0.232)
      s.note(this.music, t, 199, 0.098, 0.217, 121, 'triangle', 0.001, 0.03)
    }
    if (n % 4 === 2 || (intensity > 0.52 && n % 2 === 1) || (bar % 4 === 3 && n >= 13)) {
      const open = n % 8 === 6
      s.hit(this.music, t, open ? 6900 : 8420, open ? 0.094 : 0.058, step * (open ? 1.86 : 0.64), 1.47)
    }
    if (track.rhythm.includes(n)) {
      const f = hz(bass + (n === 11 || n === 15 ? 7 : n === 6 ? 12 : 0))
      s.note(this.bass, t, f, 0.306, step * 2.63, f, 'triangle', 0.006, 0.34)
      s.note(
        this.bass,
        t + 0.002,
        f * 2,
        0.077 + 0.042 * intensity,
        step * 2,
        f * 1.999,
        'sawtooth',
        0.004,
        0.19,
      )
    }
    const answer = bar % 4 === 3
    if (n % 4 === 2 || (intensity > 0.37 && n % 4 === 0) || (answer && n === 15)) {
      const pitch = track.root + 24 + track.hook[Math.floor(n / 2) + (bar % 2) * 8]
      const f = hz(pitch + (answer && n >= 12 ? 12 : 0))
      s.note(this.keys, t, f, 0.089 + 0.045 * intensity, step * 4.2, f * 0.998, 'triangle', 0.013, 0.082)
      s.note(this.keys, t + step * 3, f * 0.997, 0.042, step * 3.7, f, 'sine', 0.014, 0.08)
    }
  }
  rest() {
    if (!this.playing) return
    this.playing = false
    smooth(this.music.gain, 0, this.studio.ctx.currentTime, 0.045)
  }
  update(speed: number, area: number, countdown: number, run?: Run) {
    this.playing = true
    const t = this.studio.ctx.currentTime
    const energy = urgency(speed, run)
    smooth(this.music.gain, countdown > 0 ? 0.41 : 0.82 + 0.16 * energy, t, 0.14)
    smooth(this.keys.frequency, 1700 + energy * 2800, t, 0.23)
    smooth(this.stereo.pan, 0.39 * Math.sin(t * 1.5), t, 0.146)
    if (this.when < t - 0.16) this.when = t + 0.014
    while (this.when < t + 0.13) {
      if (this.beat % 16 === 0) this.area = run?.event?.area ?? area
      const step = 15 / (charts[this.area].tempo + (run ? 9 : 0) + energy * 6)
      if (settings.music > 0) this.play(Math.max(t + 0.004, this.when), energy, step)
      this.beat++
      this.when += step
    }
  }
}
