import { clamp } from '../../shared/roads'
import { filter, gain, smooth, type Mixer } from './mixer'
import { cues } from './recordings'

// The valve and release are one-shots. During injection, use the actual
// firing pulses through a harder intake path, so the sound tracks shifts.
export class NitroAudio {
  private clips: AudioBuffer[] = []
  private engaged = false
  private peak = 0
  private next = 0
  private intake: BiquadFilterNode
  private level: GainNode
  private opened = false

  constructor(
    private studio: Mixer,
    private bus: AudioNode,
    engine: AudioNode,
    dry: AudioNode,
  ) {
    this.level = gain(engine)
    this.intake = filter(filter(this.level, 3450), 610, 'peaking', 0.72)
    this.intake.gain.value = 5.2
    const throat = studio.ctx.createWaveShaper()
    throat.curve = Float32Array.from({ length: 1025 }, (_, i) => 0.42 * Math.tanh((i / 512 - 1) * 5))
    dry.connect(throat).connect(this.intake)
    void cues(studio, 'nitrous').then((clips) => (this.clips = clips))
  }

  reset(level = 0) {
    this.engaged = level > 0
    this.peak = level
    this.opened = false
    this.next = 0
    const t = this.studio.ctx.currentTime
    this.level.gain.cancelScheduledValues(t)
    this.level.gain.setValueAtTime(0, t)
  }

  update(level: number, rev: number, cabin: boolean, t: number) {
    const boost = clamp(level)
    const enabled = boost > 0
    if (enabled && !this.engaged) {
      this.peak = 0
      this.opened = t >= this.next
      if (this.opened) {
        if (this.clips[0]) this.studio.clip(this.bus, this.clips[0], cabin ? 0.44 : 0.66, 0.86 + 0.19 * rev)
        this.next = t + 0.46
      }
    } else if (!enabled && this.engaged && this.opened && this.peak > 0.24 && this.clips[1]) {
      this.studio.clip(this.bus, this.clips[1], (cabin ? 0.33 : 0.52) * this.peak, 0.92 + 0.12 * rev)
    }
    if (!enabled && !this.engaged) return
    this.peak = Math.max(this.peak, boost)
    this.engaged = enabled
    smooth(this.intake.frequency, 380 + 840 * rev, t, 0.05)
    smooth(this.level.gain, boost * 0.39, t, enabled ? 0.033 : 0.024)
  }
}
