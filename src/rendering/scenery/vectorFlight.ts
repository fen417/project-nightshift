// A single civilian ambient aircraft. The full circuit crosses the runway
// twice: departure, remote pattern offscreen, flare, rollout, then turnback.
// No scene allocations or gameplay actors. Metres / seconds.
const approachSpeed = 62
const taxi = 2.6
const radius = 7
const touchdownZ = 622
const startZ = -727
const rollout = (2 * (touchdownZ - startZ)) / (approachSpeed + taxi)
const turn = (Math.PI * radius) / taxi
export const vectorFlightDuration = 87 + rollout + turn
const sat = (n: number) => Math.max(0, Math.min(n, 1))
const ease = (n: number) => {
  const t = sat(n)
  return t * t * (3 - 2 * t)
}

// The fuselage rotates about the main axle while the tyres are on the runway.
// Offset its centre of mass by the amount the axle would otherwise sink.
export const mainAxle = -3.33
export const axleDrop = 3.66
export const wheelRadius = 0.5
export const parkedHeight = axleDrop + wheelRadius
export function axleCorrection(pitch: number) {
  return Math.sin(pitch) * mainAxle - axleDrop * (1 - Math.cos(pitch))
}

export function vectorFlight(t: number) {
  const u = ((t % vectorFlightDuration) + vectorFlightDuration) % vectorFlightDuration
  if (u < 48) {
    const d = taxi * u + 1.55 * u * u,
      rise = Math.max(0, u - 17),
      // Ease out of the initial rotation into a sustained climb instead
      // of accelerating vertically for the whole departure.
      height = rise < 14 ? rise * rise * 0.48 : (rise - 7) * 13.44,
      lane = sat(d / 328)
    return {
      x: 1425 - 14 * ease(d / 328),
      z: startZ + d,
      height,
      yaw: Math.atan((-84 * lane * (1 - lane)) / 328),
      pitch: -0.145 * ease((u - 16) / 4),
      gear: 1 - ease((rise - 2.6) / 4.3),
      flaps: 0.17 * (1 - ease((rise - 5) / 8)),
      visible: startZ + d < 2450,
    }
  }
  if (u < 87) {
    const d = (87 - u) * approachSpeed,
      height = (0.057 * d * d) / (d + 41)
    return {
      x: 1411,
      z: touchdownZ + d,
      height,
      yaw: Math.PI,
      pitch: -0.015 - 0.055 * (1 - ease(d / 230)),
      gear: 1 - ease((height - 51) / 20),
      flaps: 0.38 * (1 - ease((height - 32) / 35)),
      visible: u >= 55 && touchdownZ + d < 2450,
    }
  }
  const q = u - 87
  if (q < rollout) {
    return {
      x: 1411,
      z: touchdownZ - approachSpeed * q + (0.5 * (approachSpeed - taxi) * q * q) / rollout,
      height: 0,
      yaw: Math.PI,
      pitch: -0.07 * (1 - ease(q / 4)),
      gear: 1,
      flaps: 0.38 * (1 - ease((q - 4) / 7)),
      visible: true,
    }
  }
  const a = Math.PI * sat((q - rollout) / turn)
  return {
    x: 1411 + radius * (1 - Math.cos(a)),
    z: startZ - radius * Math.sin(a),
    height: 0,
    yaw: Math.PI + a,
    pitch: 0,
    gear: 1,
    flaps: 0.17 * ease(a / Math.PI),
    visible: true,
  }
}
