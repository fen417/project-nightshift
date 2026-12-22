import { settings } from '../settings'
import { gain, smooth, type Mixer } from './mixer'

// Original stereo streams. Measured integrated loudness is matched in the
// player, leaving the MP3 frames intact. Only the current track gets a URL.
export const tracks = [
  {
    title: 'After Dark',
    url: new URL('../../assets/music/after-dark.mp3', import.meta.url).href,
    lufs: -12.5,
  },
  {
    title: 'Break The Law',
    url: new URL('../../assets/music/break-the-law.mp3', import.meta.url).href,
    lufs: -13.8,
  },
  {
    title: 'Full Throttle',
    url: new URL('../../assets/music/full-throttle.mp3', import.meta.url).href,
    lufs: -14.3,
  },
  {
    title: 'Redline Fever',
    url: new URL('../../assets/music/redline-fever.mp3', import.meta.url).href,
    lufs: -13.8,
  },
] as const

export const trackLevel = (lufs: number) => 10 ** ((-12.7 - lufs) / 20)

// Reuse one media element and one graph connection across races and replays.
// Decoding a five-minute stereo track into an AudioBuffer costs >100 MiB.
export class Playlist {
  private readonly media = new Audio()
  private readonly node: MediaElementAudioSourceNode
  private readonly level: GainNode
  private current = Math.floor(Math.random() * tracks.length)
  private loaded = -1
  private generation = 0
  private failures = 0
  private requested = false
  private announced = false
  private blocked = false
  private disposed = false
  private intro = false
  constructor(
    private studio: Mixer,
    private announce: (title: string) => void,
  ) {
    const m = this.media
    m.preload = 'none'
    this.node = studio.ctx.createMediaElementSource(m)
    this.level = gain(studio.buses.music)
    this.node.connect(this.level)
    m.onplaying = () => {
      if (!this.requested || m.paused || this.loaded !== this.current || !this.enabled) return
      this.failures = 0
      if (!this.announced) {
        this.announced = true
        this.announce(tracks[this.current].title)
      }
    }
    m.onended = () => {
      if (this.requested && m.ended) this.next()
    }
    m.onerror = () => {
      if (this.requested && m.error) this.skip()
    }
  }
  get title() {
    return this.enabled && this.requested && this.announced && !this.media.paused
      ? tracks[this.current].title
      : ''
  }
  private get enabled() {
    return !this.disposed && !settings.districtMusic && settings.music > 0 && this.failures < tracks.length
  }
  private retry = () => {
    this.unblock()
    if (this.enabled) this.play()
  }
  private unblock() {
    if (!this.blocked) return
    this.blocked = false
    window.removeEventListener('pointerdown', this.retry)
    window.removeEventListener('keydown', this.retry)
  }
  private skip() {
    // A broken file must not create an infinite sequence of requests.
    this.failures++
    this.next()
  }
  private play() {
    if (this.requested || this.blocked || !this.enabled) return
    const m = this.media,
      track = tracks[this.current]
    if (this.loaded !== this.current) {
      this.loaded = this.current
      this.announced = false
      m.src = track.url
    }
    const version = ++this.generation
    this.requested = true
    const now = this.studio.ctx.currentTime
    this.level.gain.cancelScheduledValues(now)
    this.level.gain.setValueAtTime(0, now)
    this.volume(now)
    m.play().catch((err: unknown) => {
      if (this.generation !== version || !this.requested) return
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        this.requested = false
        this.blocked = true
        window.addEventListener('pointerdown', this.retry)
        window.addEventListener('keydown', this.retry)
      } else this.skip()
    })
  }
  private volume(time: number) {
    const target = trackLevel(tracks[this.current].lufs) * (this.intro ? 0.52 : 1)
    smooth(this.level.gain, target, time, 0.16)
  }
  next() {
    if (this.disposed) return
    const advance = this.requested || this.blocked
    this.pause()
    this.current = (this.current + 1) % tracks.length
    if (advance) this.play()
  }
  pause() {
    this.unblock()
    if (!this.requested) return
    ++this.generation
    this.requested = false
    this.media.pause()
  }
  // True selects the original district score, including as an offline fallback.
  update(countdown: number) {
    if (!this.enabled) {
      this.pause()
      return settings.districtMusic || this.failures >= tracks.length
    }
    const intro = countdown > 0
    if (this.intro !== intro) {
      this.intro = intro
      if (this.requested) this.volume(this.studio.ctx.currentTime)
    }
    if (this.studio.ctx.state === 'running') this.play()
    return false
  }
  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.pause()
    const m = this.media
    m.onplaying = m.onended = m.onerror = null
    m.removeAttribute('src')
    m.load()
    this.node.disconnect()
    this.level.disconnect()
  }
}
