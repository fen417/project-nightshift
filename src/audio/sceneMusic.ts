// Menu and workshop share ONE streaming deck. A scene switch fades through
// silence (no double playback or decoding two long stereo files at once).
export type MusicScene = 'menu' | 'garage'
export interface SceneTrack {
  url: string
  gain: number
}
export interface SceneDeck {
  start(url: string, fail: (blocked: boolean) => void): void
  level(value: number, seconds: number): void
  stop(): void
  dispose(): void
}

export class SceneMusic {
  private wanted?: MusicScene
  private current?: MusicScene
  private deck?: SceneDeck
  private unlocked = false
  private visible = true
  private volume = 0
  private blocked = false
  private failed = new Set<MusicScene>()
  private cancel?: () => void
  private switchingTo?: MusicScene
  private disposed = false
  constructor(
    private tracks: Partial<Record<MusicScene, SceneTrack>>,
    private create: () => SceneDeck,
    private after: (ms: number, fn: () => void) => () => void = (ms, fn) => {
      const timer = setTimeout(fn, ms)
      return () => clearTimeout(timer)
    },
  ) {}

  scene(scene?: MusicScene) {
    this.wanted = scene
    this.sync()
  }
  // Fade while the driving scene loads, and resolve before its mixer starts.
  // Network grids may instead demand an immediate handoff with scene(undefined).
  async leaveForDrive() {
    this.wanted = undefined
    this.clearTimer()
    if (!this.current || !this.deck) return
    this.deck.level(0, 0.15)
    await new Promise<void>((resolve) => this.after(155, resolve))
    if (!this.wanted) this.hush()
  }
  levels(volume: number, muted: boolean) {
    this.volume = !muted && Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0
    this.sync()
  }
  visibility(visible: boolean) {
    this.visible = visible
    this.sync()
  }
  gesture() {
    if (this.unlocked && !this.blocked) return
    this.unlocked = true
    this.blocked = false
    this.sync()
  }
  private clearTimer() {
    this.cancel?.()
    this.cancel = this.switchingTo = undefined
  }
  private hush() {
    this.clearTimer()
    this.current = undefined
    this.deck?.stop()
  }
  private sync() {
    if (this.disposed) return
    const wanted = this.wanted,
      track = wanted && this.tracks[wanted]
    if (!wanted || !track || !this.unlocked || !this.visible || !this.volume || this.failed.has(wanted)) {
      this.hush()
      return
    }
    if (this.blocked) return
    try {
      this.deck ??= this.create()
    } catch {
      this.failed.add(wanted)
      return
    } // Optional on devices without Web Audio.
    if (this.current && wanted !== this.current) {
      if (this.switchingTo === wanted) return
      this.clearTimer()
      this.switchingTo = wanted
      this.deck.level(0, 0.22)
      this.cancel = this.after(225, () => {
        this.hush()
        this.sync()
      })
      return
    }
    this.clearTimer()
    if (wanted !== this.current) {
      this.current = wanted
      this.deck.start(track.url, (blocked) => {
        if (this.disposed || this.current !== wanted) return
        if (blocked)
          this.blocked = true // Retry only on a fresh trusted gesture.
        else this.failed.add(wanted) // A broken asset must not create a request loop.
        this.hush()
        if (this.wanted !== wanted) this.sync()
      })
    }
    this.deck.level(this.volume * track.gain, 0.32)
  }
  dispose() {
    this.disposed = true
    this.hush()
    this.deck?.dispose()
    this.deck = undefined
  }
}
