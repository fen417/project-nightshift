import { autopilot, type Run } from '../shared/race'
import type { Car } from '../shared/physics'
import { angle as headingDelta, clamp } from '../shared/roads'

// Input-only driving for CLI and headless tours. Release on reaching the
// desired angle or changing direction. Leave room for the chassis to settle.
// The reference driver has to drive the Simulation preset, not silently turn
// TCS back on in the vehicle. Feather the *pedal*, using the driven wheels and
// the upcoming road yaw to prevent acceleration oversteer on a wet exit.
const pedals = new WeakMap<Run, { gas: number; reset: number }>()
const pulls = new WeakMap<Run, { end: number; sign: number }>()
const assisted = { pace: 1.02, entry: 0.09, angle: 11, duration: 0.46, gap: 1, gain: 1.55 }
// A short intentional pulse in a narrow city street should survive the
// first opposing correction from the line follower. Let physical slip end
// the pull instead, maintaining a small turn-in until the handbrake releases.
const urban = { pace: 1.02, entry: 0.1, angle: 12, duration: 0.45, gap: 1, gain: 1.5 }
const ring = { pace: 0.92, entry: 0.11, angle: 8, duration: 0.35, gap: 1.58, gain: 1.35 }
const technical = { pace: 0.92, entry: 0.12, angle: 7, duration: 0.28, gap: 2.2, gain: 1.2 }
const descent = { pace: 1.065, entry: 0.07, angle: 13, duration: 0.65, gap: 0.85, gain: 1.9 }

export function raceDriver(c: Car, r: Run, frame: number, pace = 1.065) {
  if (r.event.kind !== 'drift') {
    const input = autopilot(c, r, 3, pace)
    if (r.drag && frame < 300) input.gas = frame >= 226 ? 1 : 0
    if (c.mode === 'Simulation' && !r.drag) {
      const v = Math.max(0, c.speed)
      const spin = Math.max(
        ...c.tires.flatMap((t, i) =>
          c.spec.drive === 'AWD' || (c.spec.drive === 'FWD') === i < 2
            ? [(t.speed - v) / Math.max(7, v)]
            : [],
        ),
      )
      let pedal = pedals.get(r)
      if (!pedal || pedal.reset !== r.resets) pedals.set(r, (pedal = { gas: 0, reset: r.resets }))
      const slipBudget = 0.1 - 0.06 * Math.abs(input.steer)
      pedal.gas = clamp(pedal.gas + 0.01 * clamp((slipBudget - spin) * 12, -18, 2.5), 0, input.gas)
      input.gas = pedal.gas
      const pos = r.route.nearest(c).s
      const cornerYaw = (v * headingDelta(r.route.at(pos + 12).yaw - r.route.at(pos - 8).yaw)) / 20
      const slip = Math.atan2(c.lateral, Math.max(5, v))
      input.steer = clamp(input.steer - 0.25 * (c.body.angvel().y - cornerYaw) + 0.48 * slip, -1, 1)
    }
    return input
  }
  const cityDrift = c.mode !== 'Simulation' && !!r.event.lumen
  const profile =
    c.mode !== 'Simulation' ? (cityDrift ? urban : assisted) : !r.event.route ? ring : r.event.area === 2 ? descent : technical
  const input = autopilot(c, r, 3, profile.pace)
  const angle = (Math.atan2(Math.abs(c.lateral), Math.abs(c.speed)) * 180) / Math.PI
  const distance = cityDrift ? r.route.nearest(c).d : 0
  let pull = pulls.get(r)
  if (!pull) pulls.set(r, (pull = { end: 0, sign: 0 }))
  if (
    r.time > pull.end + profile.gap &&
    Math.abs(input.steer) > profile.entry &&
    c.speed > (cityDrift ? 11 : 13) &&
    c.speed < (cityDrift ? 35 : 32) &&
    angle < (cityDrift ? 5 : 6) &&
    (!cityDrift || distance < 2.4) &&
    input.brake < 0.24
  ) {
    pull.sign = Math.sign(input.steer)
    pull.end = r.time + profile.duration
  }
  if (r.time < pull.end) {
    if (
      angle >= profile.angle ||
      c.speed < (cityDrift ? 9 : 10) ||
      (cityDrift ? distance > 4 : pull.sign * input.steer < -0.05)
    ) pull.end = r.time
    else {
      input.hand = true
      input.steer = cityDrift
        ? pull.sign * clamp(pull.sign * input.steer * profile.gain, 0.18, 0.9)
        : clamp(input.steer * profile.gain, -1, 1)
      input.gas = 0
    }
  }
  if (angle > 7) input.gas *= 0.2
  return input
}
