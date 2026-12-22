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

export function vectorFlight(t: number) {
  const u = ((t % vectorFlightDuration) + vectorFlightDuration) % vectorFlightDuration
  if (u < 48) {
    const d = taxi * u + 1.55 * u * u,
      rise = Math.max(0, u - 17)
    return {
      x: 1425 - 14 * ease(d / 328),
      z: startZ + d,
      height: rise * rise * 0.48,
      yaw: 0,
      pitch: -0.145 * ease((u - 16) / 4),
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
    visible: true,
  }
}
