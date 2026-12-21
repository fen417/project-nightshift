import type { Car } from '../../shared/physics'
import { clamp } from '../../shared/roads'
import { filter, gain, smooth, type Mixer } from './mixer'
import { RoadLoop } from './recordings'

type State = Pick<Car, 'braking' | 'gear' | 'abs' | 'speed' | 'lateral' | 'slip'>

// The same key accelerates in reverse. Use the engaged gear and the
// actual service brake flag instead of treating S as permanent braking.
export function contactSound(c: State, gas: number, brake: number, hand: boolean, wet: number) {
  const speed = Math.hypot(c.speed, c.lateral)
  const moving = clamp((speed - 0.24) / 3.2)
  const pressure = c.braking ? clamp(c.gear < 0 ? gas : brake) : 0
  const drag = moving * Math.max(pressure, hand ? 0.39 : 0)
  const sliding = clamp((c.slip - 0.125) / 0.65)
  const scrub = moving * sliding
  const squeal = scrub * clamp((c.slip - 0.14) / 0.22) * (1 - 0.74 * wet)
  const abs = !!(c.abs && pressure > 0.05 && speed > 2)
  return { speed, moving, drag, scrub, squeal, abs }
}

export class Brakes {
  readonly rubber: GainNode
  readonly tread: RoadLoop
  readonly skid: RoadLoop
  private rasp
  private edge
  private nextPulse = 0
  private previousDrag = 0
  constructor(
    private studio: Mixer,
    to: AudioNode,
  ) {
    const bus = (this.rubber = gain(to))
    this.tread = new RoadLoop(studio, filter(bus, 904), 'tread', 417, 0.54)
    this.skid = new RoadLoop(studio, bus, 'skid', 1280, 0.37)
    this.rasp = studio.noise(bus, 736, 0.96)
    this.edge = studio.noise(bus, 2380, 21)
    this.tread.prepare()
    this.skid.prepare()
  }
  reset() {
    this.nextPulse = this.previousDrag = 0
  }
  update(c: Car, gas: number, brake: number, hand: boolean, cabin: boolean, wet: number) {
    const s = this.studio,
      t = s.ctx.currentTime
    const { speed, moving, drag, scrub, squeal, abs } = contactSound(c, gas, brake, hand, wet)
    const roll = clamp(speed / 45)
    const slow = clamp(1 - speed / 14)
    smooth(this.rubber.gain, cabin ? 0.57 : 1, t, 0.054)
    this.tread.set(
      0.106 * roll + 0.234 * drag + 0.213 * scrub + 0.24 * c.impact * moving,
      0.64 + 0.84 * roll,
      t,
    )
    // Broad tread rumble and pad friction are audible on a clean stop.
    // Narrow resonance comes in as the warm disc slows down.
    smooth(this.rasp.volume.gain, drag * (0.156 + 0.169 * roll) + scrub * 0.094, t, 0.031)
    smooth(this.rasp.tone.frequency, 520 + 1070 * roll + 178 * drag, t)
    smooth(
      this.edge.volume.gain,
      drag * slow * (1 - 0.67 * wet) * (0.158 + 0.028 * Math.sin(t * 23)),
      t,
      0.036,
    )
    smooth(this.edge.tone.frequency, 1680 + 412 * slow + 135 * drag + 42 * Math.sin(t * 9), t)
    const wander = 0.022 * Math.sin(t * 12.3) + 0.014 * Math.sin(t * 26.6)
    this.skid.set(0.66 * squeal, 0.69 + 0.23 * roll + 0.074 * scrub + wander, t, 0.031)
    if (this.previousDrag < 0.075 && drag >= 0.075) {
      s.hit(this.rubber, t, 345, 0.078 * drag, 0.1, 1.1, 0.007)
      s.hit(this.rubber, t + 0.013, 1320, 0.052 * drag, 0.073, 0.82, 0.007)
    }
    if (abs && t >= this.nextPulse) {
      this.nextPulse = t + 1 / (11 + 3 * roll)
      s.hit(this.rubber, t, 151, 0.58 * drag, 0.068, 1.23, 0.004, 0.06)
      s.hit(this.rubber, t + 0.009, 436, 0.21 * drag, 0.043, 1.58)
    }
    this.previousDrag = drag
  }
}
