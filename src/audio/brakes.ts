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
  readonly grit: RoadLoop
  private nextPulse = 0
  constructor(
    private studio: Mixer,
    to: AudioNode,
  ) {
    const bus = (this.rubber = gain(to))
    this.tread = new RoadLoop(studio, filter(bus, 640), 'rolling', 240, 0.66)
    this.skid = new RoadLoop(studio, filter(bus, 3300), 'skid', 900, 0.37)
    this.grit = new RoadLoop(studio, filter(bus, 2950), 'grit', 300, 0.48)
    this.tread.prepare()
    this.skid.prepare()
  }
  reset() {
    this.nextPulse = 0
  }
  update(c: Car, gas: number, brake: number, hand: boolean, cabin: boolean, wet: number) {
    const s = this.studio,
      t = s.ctx.currentTime
    const { speed, moving, drag, scrub, squeal, abs } = contactSound(c, gas, brake, hand, wet)
    const roll = clamp(speed / 45)
    const loose = c.looseSurface
    const contact = c.loads.some((l) => l > 0) ? 1 : 0
    smooth(this.rubber.gain, contact * (cabin ? 0.68 : 1), t, 0.042)
    this.tread.set((0.155 * roll + 0.137 * drag + 0.084 * scrub) * (1 - 0.72 * loose), 0.72 + 0.56 * roll, t)
    this.grit.set(loose * moving * (0.26 + 0.38 * roll + 0.17 * scrub), 0.78 + 0.51 * roll, t, 0.085)
    const wander = 0.022 * Math.sin(t * 12.3) + 0.014 * Math.sin(t * 26.6)
    // A brief steering correction should not sound like a sustained slide.
    this.skid.set(
      0.34 * squeal * (1 - 0.91 * loose),
      0.69 + 0.23 * roll + 0.074 * scrub + wander,
      t,
      squeal > 0.12 ? 0.067 : 0.1,
    )
    if (abs && t >= this.nextPulse) {
      this.nextPulse = t + 1 / (11 + 3 * roll)
      s.hit(this.rubber, t, 340, 0.145 * drag, 0.055, 1.23, 0.004, 0.06)
      s.hit(this.rubber, t + 0.009, 735, 0.078 * drag, 0.035, 1.58)
    }
  }
}
