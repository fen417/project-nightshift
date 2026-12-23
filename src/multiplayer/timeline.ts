import type { Snapshot, State } from '../../shared/network'
import { angle, clamp, mix } from '../../shared/roads'

export const stamp = (f: Snapshot) => f.clock - f.countdown
const extrapolation = 0.065
export const discontinuity = (a: State, b: State) =>
  (a.tow !== undefined && b.tow !== undefined && a.tow !== b.tow) ||
  Math.hypot(a.x - b.x, a.z - b.z) > 3 + 0.12 * Math.max(Math.hypot(a.vx, a.vz), Math.hypot(b.vx, b.vz))

// A clock in host-simulation seconds, not an arrival-time lerp restarted by each packet.
export class RaceTimeline {
  private frames: Snapshot[] = []
  private cursor = 0
  private advanced = 0
  private received = 0
  clear() {
    this.frames.length = 0
  }
  push(f: Snapshot, now: number) {
    const prior = this.frames.at(-1),
      time = stamp(f)
    if (prior && time <= stamp(prior)) return false
    // A loading screen or hidden renderer may not call predict while the grid
    // is stationary. Advance time on countdown packets too; never drive a body.
    if (prior && prior.countdown > 0) this.advance(now)
    if (!prior || time - stamp(prior) > 0.55) {
      this.frames.length = 0
      this.cursor = time
      this.advanced = now
    }
    this.received = now
    this.frames.push(f)
    if (this.frames.length > 32) {
      this.frames.shift()
      // Ordered packets can arrive in one burst after suspension. Only if the
      // playhead's bracket no longer exists, rebuffer at normal delay instead
      // of visibly freezing against the oldest sample for several seconds.
      if (this.cursor < stamp(this.frames[0])) {
        this.cursor = Math.max(stamp(this.frames[0]), time - 0.085)
        this.advanced = now
      }
    }
    return true
  }
  advance(now: number) {
    const f = this.frames.at(-1)
    if (!f) return
    const dt = clamp((now - this.advanced) * 0.001, 0, 0.18)
    this.advanced = now
    const tail = stamp(f),
      goal = tail + clamp((now - this.received) * 0.001, 0, 0.17) - 0.085
    this.cursor = Math.min(
      tail + extrapolation,
      this.cursor + dt * clamp(1 + (goal - this.cursor - dt) * 5, 0.75, 1.25),
    )
  }
  // Near cars use a shorter playout delay, approaching actual contact time.
  // Distance-dependent lookahead is continuous; do not restart the history at impact.
  sample(id: string, lead = 0) {
    const frames = this.frames
    let i = 0
    const time = this.cursor + lead
    while (i + 1 < frames.length && stamp(frames[i + 1]) <= time) i++
    const f = frames[i],
      g = frames[i + 1]
    const a = f.states.find((s) => s.id === id)!
    if (!g) {
      const t = a.done ? 0 : clamp(time - stamp(f), 0, extrapolation)
      return {
        x: a.x + a.vx * t,
        y: a.y + (a.vy ?? 0) * t,
        z: a.z + a.vz * t,
        yaw: a.yaw + (a.yawRate ?? 0) * t,
        source: a,
      }
    }
    const b = g.states.find((s) => s.id === id)!
    const t =
      discontinuity(a, b) || stamp(g) - stamp(f) > 0.25 ? 0 : clamp((time - stamp(f)) / (stamp(g) - stamp(f)))
    return {
      x: mix(a.x, b.x, t),
      y: mix(a.y, b.y, t),
      z: mix(a.z, b.z, t),
      yaw: a.yaw + angle(b.yaw - a.yaw) * t,
      source: a,
    }
  }
}

// SAT contact is a *position guard* for the gap until the host confirms contact:
// hold this tick's inward travel, never apply another car's impulse, damage or yaw.
type Foot = { x: number; z: number; yaw: number; hx: number; hz: number }
export function inwardGuard(a: Foot, b: Foot, dx: number, dz: number) {
  const ax = Math.cos(a.yaw),
    az = -Math.sin(a.yaw),
    bx = Math.cos(b.yaw),
    bz = -Math.sin(b.yaw)
  const rx = a.x - b.x,
    rz = a.z - b.z
  let best = Infinity,
    nx = 0,
    nz = 0
  for (const [x, z] of [
    [ax, az],
    [-az, ax],
    [bx, bz],
    [-bz, bx],
  ]) {
    const dist = rx * x + rz * z
    const depth =
      a.hx * Math.abs(ax * x + az * z) +
      a.hz * Math.abs(ax * z - az * x) +
      b.hx * Math.abs(bx * x + bz * z) +
      b.hz * Math.abs(bx * z - bz * x) -
      Math.abs(dist)
    if (depth <= 0) return
    if (depth < best) {
      best = depth
      nx = x * (dist < 0 ? -1 : 1)
      nz = z * (dist < 0 ? -1 : 1)
    }
  }
  const cut = Math.min(best, Math.max(0, -(dx * nx + dz * nz)), 0.25)
  if (cut > 0) return { x: nx * cut, z: nz * cut }
}
