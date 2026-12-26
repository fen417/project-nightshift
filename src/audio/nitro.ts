import { gain, smooth, type Mixer } from './mixer'
import { decode, joinLoop } from './recordings'

// The valve fires on the actual thrust edge, never on a denied key press.
// Only a flowing reservoir needs a running loop.
export class NitroAudio {
  private open?: AudioBuffer
  private pull?: AudioBuffer
  private active?: { source: AudioBufferSourceNode; volume: GainNode }
  private engaged = false
  private next = 0

  constructor(private studio: Mixer, private bus: AudioNode) {
    void decode(studio, 'nitroOpen').then(b => this.open = b)
    void decode(studio, 'nitroPull').then(b => {
      if (!b || b.duration < 1.2 || studio.requests.signal.aborted) return
      for (let i = 0; i < b.numberOfChannels; i++)
        joinLoop(b.getChannelData(i), Math.round(.08 * b.sampleRate), Math.round(.39 * b.sampleRate))
      this.pull = b
    })
  }
  reset(level = 0) {
    this.release(this.studio.ctx.currentTime)
    this.engaged = level > 0
    this.next = 0
  }
  private release(t: number) {
    if (!this.active) return
    const { source, volume } = this.active
    smooth(volume.gain, 0, t, .029)
    smooth(source.playbackRate, .58, t, .068)
    source.stop(t + .19)
    this.active = undefined
  }
  update(level: number, rev: number, cabin: boolean, t: number) {
    if (level <= 0) {
      this.release(t)
      this.engaged = false
      return
    }
    if (!this.engaged && t >= this.next && this.open) {
      this.studio.clip(this.bus, this.open, cabin ? .54 : .83, .96 + .11 * rev)
      this.next = t + .48
    }
    this.engaged = true
    const rate = .67 + .28 * rev + .18 * level
    if (!this.active && this.pull) {
      const source = this.studio.ctx.createBufferSource()
      const volume = gain(this.bus)
      source.buffer = this.pull
      source.loop = true
      source.loopStart = .47
      source.loopEnd = this.pull.duration - .08
      source.playbackRate.value = rate
      source.connect(volume)
      source.onended = () => { source.disconnect(); volume.disconnect() }
      source.start(t, source.loopStart)
      this.active = { source, volume }
    }
    if (!this.active) return
    smooth(this.active.volume.gain, level * (cabin ? .33 : .54), t, .035)
    smooth(this.active.source.playbackRate, rate, t, .084)
  }
}
