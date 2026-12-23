import type { Model } from '../catalog'
import type { Input } from '../physics'
import { clamp } from '../roads'

// Shared with the workshop's comparison table; this is the real automatic shift interruption.
export const automaticShiftSeconds = (previous: number, next: number, level: number) =>
  (Math.sign(next) !== Math.sign(previous) ? 0.09 : 0.16) - level * 0.02

export class Transmission {
  manual = false
  gear = 1
  rpm = 900
  shifting = 0
  limiter = false
  private hold = 0
  private directionLock = 0
  private idleTime = 0
  reset() {
    this.manual = false
    this.gear = 1
    this.rpm = 900
    this.shifting = this.hold = this.directionLock = this.idleTime = 0
    this.limiter = false
  }
  change(delta: 1 | -1, delay: number, level: number) {
    this.gear += delta
    this.shifting = Math.max(0.046, delay - level * 0.014)
    this.limiter = false
  }
  torque(dt: number, car: Model, level: number, signedSpeed: number, drivenSpeed: number, input: Input) {
    const speed = Math.abs(signedSpeed)
    const reverse = this.gear < 0
    const swapping = reverse ? input.gas > 0.08 && input.brake < 0.06 : input.brake > 0.08 && input.gas < 0.06
    this.directionLock = swapping && speed < 0.52 && !input.hand ? this.directionLock + dt : 0
    this.idleTime = speed < 0.3 && !input.gas && !input.brake ? Math.min(1, this.idleTime + dt) : 0
    let g = this.gear
    // Brake to a standstill before engaging reverse. Brief braking while
    // manoeuvring and holding both pedals cannot switch the direction.
    if (!this.manual && this.directionLock >= (reverse ? 0.12 : 0.26)) {
      g = reverse ? 1 : -1
      this.directionLock = 0
    }
    if (reverse && this.idleTime > 0.8) g = 1
    const gears = car.gears
    const ratio = (i: number) => gears[i - 1] ?? 2.7
    const coupled = Math.abs(drivenSpeed)
    const rpmAt = (i: number) => speed * 112 * ratio(i)
    if (!this.manual && g > 0 && this.shifting <= 0 && this.hold <= 0) {
      if (rpmAt(g) > 6850 && g < gears.length) g++
      else if (g > 1 && rpmAt(g) < 3500 && rpmAt(g - 1) < 6550) g--
    }
    if (g !== this.gear) {
      this.shifting = automaticShiftSeconds(this.gear, g, level)
      this.hold = this.shifting + 0.16
      this.gear = g
    }
    this.shifting = Math.max(0, this.shifting - dt)
    this.hold = Math.max(0, this.hold - dt)
    const pedal = g < 0 ? input.brake : input.gas
    const redline = g < 0 ? 5750 : 7510
    const freeRev = 900 + (this.shifting ? 950 : 1700) * pedal
    const engineSpeed =
      112 *
      ratio(g) *
      (this.manual ? Math.min(coupled * 0.32 + speed * 0.68, speed + 1.4) : coupled * 0.67 + speed * 0.33)
    this.rpm += (clamp(Math.max(engineSpeed, freeRev), 850, redline + 140) - this.rpm) * 0.16
    if (this.rpm >= redline) this.limiter = true
    else if (this.rpm < redline - 180) this.limiter = false
    const maxSpeed = g < 0 ? 13 : car.max / 3.6
    const torque = car.nm * (0.98 - 0.3 * ((this.rpm - 4400) / 3500) ** 2)
    const force = Math.min(torque * ratio(g) * 10.2, (car.hp * 700) / Math.max(speed, 1))
    const power =
      pedal *
      (this.shifting ? 0.18 : 1) *
      clamp((maxSpeed - speed) / 3) *
      (this.limiter ? 0 : clamp((redline + 400 - engineSpeed) / 420))
    return force * power * (g < 0 ? -0.55 : 1)
  }
}
