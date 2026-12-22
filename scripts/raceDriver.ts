import { autopilot, type Run } from '../shared/race'
import type { Car, Assist } from '../shared/physics'

// Input-only driving for CLI and headless tours. Use a lighter pull with
// less stability assistance. Presets specify entry steering, pull length,
// spacing, steering gain and timing offset (time in 100 Hz steps).
type Pull = [number, number, number, number, number]
const first: Pull = [0.12, 55, 174, 1.35, 32]
const soft: Pull = [0.135, 58, 271, 1.52, 42]
const late: Pull = [0.083, 46, 145, 1.49, 15]
const long: Pull = [0.095, 47, 153, 1.51, 46]
const patterns: Record<Assist, Pull[]> = {
  Balanced: [first, long, [0.09, 41, 133, 1.32, 51], late],
  Arcade: [first, first, [0.09, 45, 142, 1.49, 72], late],
  Simulation: [long, soft, soft, soft],
}
export function raceDriver(c: Car, r: Run, frame: number, pace = 1.065) {
  const drift = r.event.kind === 'drift'
  const route = r.event.route ? (r.event.area === 1 ? 1 : r.event.area === 3 ? 2 : 3) : 0
  const assisted = drift && ((route === 0 && c.mode === 'Simulation') || (route === 2 && c.mode === 'Arcade'))
  const input = autopilot(c, r, 3, assisted ? (route === 0 ? 0.896 : 1.13) : pace)
  if (r.drag && frame < 300) input.gas = frame >= 226 ? 1 : 0
  if (drift) {
    const profile = patterns[c.mode][route],
      [arm, duration, period, multiplier, bias] = profile
    const early = profile === first || profile === soft
    if (
      Math.abs(input.steer) > arm &&
      (frame + bias) % period < duration &&
      c.speed > 12 &&
      c.speed < 32 &&
      (early ? !input.brake : input.brake < 0.27) &&
      Math.abs(c.lateral) < (early ? 4.6 : 4.3)
    ) {
      input.hand = true
      input.steer = Math.min(1, Math.max(-1, input.steer * multiplier))
    }
  }
  return input
}
