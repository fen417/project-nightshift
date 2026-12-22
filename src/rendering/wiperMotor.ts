import { clamp } from '../../shared/roads'

export const parked = 0.078
export const travel = 1.655
export const pivots = [-0.55, 0.065] as const
export const hinge = -0.019
export const bladeStart = 0.133,
  bladeEnd = 0.735

// Continuous crank motion with a pause only at the parked position. The
// duration is latched for the whole stroke, including the return journey.
export class WiperMotor {
  film = 0
  phase = 1
  duration = 1
  elapsed = 10
  rest = 10
  strokes = 0
  get angle() {
    return parked + travel * (0.5 - 0.5 * Math.cos(2 * Math.PI * this.phase))
  }
  get moving() {
    return this.phase < 1
  }
  get speed() {
    return Math.abs(Math.sin(2 * Math.PI * this.phase)) / this.duration
  }
  step(dt: number, rain: number, velocity: number) {
    if (dt <= 0) return
    const rate = clamp(rain * (1 + 0.009 * Math.abs(velocity)))
    this.film += (rate - this.film) * (1 - Math.exp(-dt * (rate > this.film ? 1.7 : 0.91)))
    this.elapsed = Math.min(10, this.elapsed + dt)
    if (this.moving) {
      this.phase = Math.min(1, this.phase + dt / this.duration)
      if (!this.moving) this.elapsed = 0
    } else if (this.film > 0.16 && this.elapsed > 0.075 + (1 - this.film) ** 2 * 3.19) {
      this.strokes++
      this.rest = this.elapsed
      this.phase = 0
      this.duration = 1.22 - 0.5 * this.film
    }
  }
}
