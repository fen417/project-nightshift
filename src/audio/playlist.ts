import type { Pursuit } from '../../shared/police/pursuit'
import { PursuitMusic, pursuitTitle } from './pursuitMusic'
import { read, settings, write } from '../settings'
import { trackOrder, type TrackCycle } from './trackOrder'
import { gain, smooth, type Mixer } from './mixer'

// Stereo streams. Match integrated loudness in the player and assign a URL
// only to the current song, including when a pursuit temporarily takes over.
export const tracks = [
  {
    title: 'After Dark',
    url: new URL('../../assets/music/after-dark.ogg', import.meta.url).href,
    lufs: -12.5,
  },
  {
    title: 'Break The Law',
    url: new URL('../../assets/music/break-the-law.ogg', import.meta.url).href,
    lufs: -13.8,
  },
  {
    title: 'Full Throttle',
    url: new URL('../../assets/music/full-throttle.ogg', import.meta.url).href,
    lufs: -14.3,
  },
  {
    title: 'Redline Fever',
    url: new URL('../../assets/music/redline-fever.ogg', import.meta.url).href,
    lufs: -13.8,
  },
  {
    title: 'Neon Rebellion',
    url: new URL('../../assets/music/neon-rebellion.ogg', import.meta.url).href,
    lufs: -13.4,
  },
  {
    title: 'Outrun the Night',
    url: new URL('../../assets/music/outrun-the-night.ogg', import.meta.url).href,
    lufs: -14.3,
  },
  {
    title: 'Static Overdrive',
    url: new URL('../../assets/music/static-overdrive.ogg', import.meta.url).href,
    lufs: -13.6,
  },
  {
    title: 'Noise Complaint',
    url: new URL('../../assets/music/noise-complaint.ogg', import.meta.url).href,
    lufs: -14.6,
  },
  {
    title: 'No Escape',
    url: new URL('../../assets/music/no-escape.ogg', import.meta.url).href,
    lufs: -13.9,
  },
  {
    title: 'Break The Horizon',
    url: new URL('../../assets/music/break-the-horizon.ogg', import.meta.url).href,
    lufs: -14.8,
  },
  {
    title: 'Beyond the Limit',
    url: new URL('../../assets/music/beyond-the-limit.ogg', import.meta.url).href,
    lufs: -14.2,
  },
  {
    title: 'Static Run',
    url: new URL('../../assets/music/static-run.ogg', import.meta.url).href,
    lufs: -13.2,
  },
] as const

export const trackLevel = (lufs: number) => 10 ** ((-12.7 - lufs) / 20)

// A menu, a muted session or a district theme must not use up a track.
// The same queue survives a rebuilt game/audio context and page reloads.
const queue = trackOrder(tracks.length, read<TrackCycle>('trackCycle', { count: 0, last: -1, remaining: [] }))

// Reuse one media element and one graph connection across races and replays.
// Decoding a five-minute stereo track into an AudioBuffer costs >100 MiB.
export class Playlist {
  private readonly media = new Audio()
  private readonly node: MediaElementAudioSourceNode
  private readonly level: GainNode
  private current = -1
  private loaded = -1
  private generation = 0
  private failures = 0
  private requested = false
  private announced = false
  private blocked = false
  private disposed = false
  private intro = false
  private readonly pursuit: PursuitMusic
  private interrupted = false
  private pauseAt = 0
  constructor(
    private studio: Mixer,
    private announce: (title: string) => void,
  ) {
    this.pursuit = new PursuitMusic(studio)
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
      if (this.requested && m.ended) this.advance()
    }
    m.onerror = () => {
      if (this.requested && m.error) this.skip()
    }
  }
  get title() {
    if (this.interrupted) return pursuitTitle
    return this.enabled && this.requested && this.announced && !this.media.paused
      ? tracks[this.current].title
      : ''
  }
  private get enabled() {
    return (
      !this.disposed &&
      !this.interrupted &&
      !settings.districtMusic &&
      settings.music > 0 &&
      this.failures < tracks.length
    )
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
    this.advance()
  }
  private play() {
    if (this.requested || this.blocked || !this.enabled) return
    if (this.current < 0) {
      const cycle = queue(settings.shuffleTracks)
      this.current = cycle.last
      write('trackCycle', cycle)
    }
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
    if (this.enabled) this.advance()
  }
  private advance() {
    const advance = this.requested || this.blocked
    this.pause()
    this.current = -1
    this.loaded = -1
    this.announced = false
    if (advance) this.play()
  }
  pause() {
    this.unblock()
    if (!this.requested) return
    ++this.generation
    this.requested = false
    this.media.pause()
  }
  resetPursuit() {
    this.pursuit.reset()
    this.interrupted = false
  }
  // True selects the district score, including as an offline fallback.
  update(countdown: number, pursuit?: Pursuit) {
    if (this.pursuit.update(pursuit)) {
      const t = this.studio.ctx.currentTime
      if (!this.interrupted) {
        this.interrupted = true
        this.pauseAt = t + 0.2
        this.unblock()
        smooth(this.level.gain, 0, t, 0.038)
        this.announce(pursuitTitle)
      }
      if (t >= this.pauseAt) this.pause()
      return false
    }
    if (this.interrupted) {
      this.interrupted = false
      this.pause()
      this.announced = false
      if (this.media.ended || this.media.error) this.advance()
    }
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
    this.resetPursuit()
    this.pause()
    const m = this.media
    m.onplaying = m.onended = m.onerror = null
    m.removeAttribute('src')
    m.load()
    this.node.disconnect()
    this.level.disconnect()
  }
}
