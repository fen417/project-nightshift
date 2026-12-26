import type { Car } from '../../shared/physics'
import { ImpactCursor } from '../impact'

// Start the recoil at contact, independent of the phase of road vibration.
// Evaluate damped motion directly in seconds, including on a slow frame.
export class ImpactMotion {
  private cursor = new ImpactCursor()
  private age = 1
  private resetId = -1
  private strength = 0
  private side = 0
  private fore = 0
  private up = 0
  reset(c: Car) {
    this.resetId = c.resetSerial
    this.cursor.reset(c)
    this.age = 1
  }
  sample(c: Car, dt: number, enabled: boolean, back: boolean, chase: boolean) {
    if (!enabled || c.resetSerial !== this.resetId) {
      this.reset(c)
      return
    }
    this.age += dt
    const hit = this.cursor.read(c)
    if (hit) {
      const k = hit.strength * (hit.kind === 'scrape' ? 0.43 : 1)
      if (k > this.strength * Math.exp(-9 * this.age)) {
        this.strength = k
        this.side = hit.side
        this.fore = hit.longitudinal
        this.up = hit.vertical
        this.age = 0
      }
    }
    if (this.age >= 0.65) return
    const t = this.age,
      dir = back ? -1 : 1
    const env = this.strength * Math.exp(-8 * t) * (chase ? 1 : 0.65)
    const kick = env * Math.sin(30 * t + 0.49)
    const chatter = env * Math.sin(69 * t + 0.22)
    const sway = dir * this.side * (kick + 0.19 * chatter)
    const plunge = dir * this.fore * kick
    return {
      lateral: (chase ? 0.32 : 0.048) * sway,
      forward: (chase ? 0.42 : 0.045) * plunge,
      height: (chase ? 0.137 : 0.039) * (chatter - this.up * kick),
      pitch: 0.043 * plunge + 0.022 * chatter + 0.033 * this.up * kick,
      yaw: 0.049 * sway,
      roll: -0.071 * sway + 0.011 * chatter,
    }
  }
}
