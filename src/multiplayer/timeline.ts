import type { Snapshot, State } from '../../shared/network'
import { angle, clamp, mix } from '../../shared/roads'

export const stamp = (f: Snapshot) => f.clock - f.countdown
const extrapolation = 0.065
const maximumDelay = 0.095,
  contactDelay = 0.014
// Use the delivery clock only for relative timing. This also works for peers whose
// clocks have unrelated origins, and does not treat a steady high RTT as jitter.
const quantile = (a: number[], q: number) => a[Math.floor((a.length - 1) * q)]
// Tangent-limited Hermite on calm horizontal spans. Stay between the two
// samples, even on a sudden stop; height/landing and close contact use the
// original linear interpolation. Derivatives are from host physics, not guesses.
function smoothAxis(a: number, b: number, va: number, vb: number, span: number, t: number, weight: number) {
  const d = b - a
  if (!weight || !d) return mix(a, b, t)
  const slopeA = clamp((va * span) / d, 0, 3)
  const slopeB = clamp((vb * span) / d, 0, 3)
  return a + d * (t + weight * t * (1 - t) * ((1 - t) * (slopeA - 1) - t * (slopeB - 1)))
}
// An authoritative tow is unambiguous, even over a short distance. Only
// infer a discontinuity for snapshots lacking a reset serial.
export const discontinuity = (a: State, b: State, span = b.time - a.time) =>
  a.tow !== undefined && b.tow !== undefined
    ? a.tow !== b.tow
    : Math.hypot(a.x - b.x, a.z - b.z) >
      3 + Math.max(0.12, span + 0.02) * Math.max(Math.hypot(a.vx, a.vz), Math.hypot(b.vx, b.vz))

// A clock in host-simulation seconds, not an arrival-time lerp restarted by each packet.
export class RaceTimeline {
  private frames: Snapshot[] = []
  private cursor = 0
  private contactClock = 0
  private projection = 0
  // Compare both cars at the same instant. Raw packet positions move in
  // 40 ms stairs and would modulate the playback delay even in formation.
  proximity(a: Pick<State, 'x' | 'z' | 'vx' | 'vz'>, player: {x: number; z: number}) {
    const dx = a.x + a.vx * this.projection - player.x
    const dz = a.z + a.vz * this.projection - player.z
    return clamp((20 - Math.hypot(dx, dz)) / 12)
  }
  private phase: number[] = []
  private availability: number[] = []
  private origin = 0
  private delay = 0.045
  private target = this.delay
  private lastHole = 0
  private lastBurst = -Infinity
  private spread?: number
  get delayMs() {
    return this.delay * 1000
  }
  get jitterMs() {
    return this.spread === undefined ? undefined : this.spread * 1000
  }
  private advanced = 0
  private received = 0
  // Ordered WebSocket bursts can have one late packet followed by several
  // perfectly current ones. Use a common buffered instant for all opponents.
  // A proximity-dependent clock would stretch the gap as the local car turns.
  private ordered = false
  setOrderedDelivery(value: boolean) {
    this.ordered = value
  }
  clear() {
    this.projection = 0
    this.frames.length = this.phase.length = this.availability.length = 0
    this.lastHole = 0
    this.lastBurst = -Infinity
    this.spread = undefined
    this.delay = this.target = 0.045
  }
  // Estimate when the *previous* snapshot ceased to cover the display clock.
  // This sees both loss and coalescing. A rare outlier is handled by bounded
  // extrapolation, not by adding a persistent network hop to every frame.
  private observe(time: number, previous: number, now: number) {
    const phase = now * 0.001 - time
    this.phase.push(phase)
    this.availability.push(now * 0.001 - previous)
    if (this.phase.length > 48) {
      this.phase.shift()
      this.availability.shift()
    }
    if (this.phase.length < 8) return
    const phases = this.phase.slice().sort((a, b) => a - b)
    const baseline = quantile(phases, 0.1)
    const age = Math.max(0, (now - this.received) * 0.001)
    // A few late frames on a busy peer can move the sliding percentile by
    // a whole render interval. Slew the clock instead of moving every car.
    const gap = baseline - this.origin
    this.origin += this.phase.length === 8 || Math.abs(gap) > 0.1 ? gap : clamp(gap, -age * 0.04, age * 0.04)
    this.spread = quantile(phases, 0.9) - baseline
    const coverage = this.availability.slice().sort((a, b) => a - b)
    // Hold evidence of a recent hole briefly: three consecutive missing
    // snapshots can fall outside P95 even when they recur every second.
    const hole = now * 0.001 - previous - baseline
    // Don't add a persistent 50 ms delay for one isolated loss. Consecutive
    // or periodic gaps still raise the target as soon as they recur.
    const recurring = now - this.lastBurst < 1800
    if (hole > 0.11) this.lastBurst = now
    this.lastHole = Math.max(this.lastHole - age * 0.018, recurring || hole <= 0.11 ? hole : 0)
    // Derive the low-jitter floor from observed coverage. Never assume the
    // peer negotiated a fast lane, or that its upload stays uncongested.
    const cadence = quantile(coverage, 0.5) - quantile(phases, 0.5)
    const minimumDelay = clamp(cadence + .004, .024, .045)
    const wanted = clamp(
      Math.max(quantile(coverage, 0.95) - baseline - 0.024, this.lastHole * 0.45),
      minimumDelay,
      this.ordered ? 0.075 : maximumDelay,
    )
    // A few milliseconds of timing noise do not merit a change of pace.
    if (wanted === minimumDelay || wanted === maximumDelay || Math.abs(wanted - this.target) > 0.004)
      this.target = wanted
  }
  push(f: Snapshot, now: number) {
    const prior = this.frames.at(-1),
      time = stamp(f)
    if (prior && time <= stamp(prior)) return false
    // A loading screen or hidden renderer may not call predict while the grid
    // is stationary. Advance time on countdown packets too; never drive a body.
    if (prior && prior.countdown > 0) this.advance(now)
    if (!prior || time - stamp(prior) > 0.55 || now - this.received > 1500) {
      this.clear()
      this.origin = now * 0.001 - time
      this.cursor = this.contactClock = time
      this.advanced = now
    } else this.observe(time, stamp(prior), now)
    this.received = now
    this.frames.push(f)
    if (this.frames.length > 32) {
      this.frames.shift()
      // Ordered packets can arrive in one burst after suspension. Only if the
      // playhead's bracket no longer exists, rebuffer at normal delay instead
      // of visibly freezing against the oldest sample for several seconds.
      const oldest = stamp(this.frames[0])
      if (this.cursor < oldest || this.contactClock < oldest) {
        if (this.cursor < oldest) this.cursor = Math.max(oldest, time - this.delay)
        if (this.contactClock < oldest) this.contactClock = Math.max(oldest, time - contactDelay)
        this.advanced = now
      }
    }
    return true
  }
  advance(now: number) {
    const f = this.frames.at(-1)
    if (!f || now <= this.advanced) return
    const dt = clamp((now - this.advanced) * 0.001, 0, 0.18)
    this.advanced = now
    const tail = stamp(f),
      hostTime = now * 0.001 - this.origin,
      contactGoal = hostTime - contactDelay
    // This estimate only selects the near/far blend, never the displayed
    // position. Keep it continuous through a short burst on either side
    // of a catch-up tick; actual poses still stop after 65 ms.
    this.projection = clamp(hostTime - tail, -0.18, 0.18)
    // Leave a small jitter reserve near contact. Use the filtered phase
    // instead of retiming the car on each individual packet arrival.
    const contactFade = now - this.received > 350 ? 0 : clamp((tail + extrapolation - this.contactClock) / .022)
    this.contactClock = Math.min(
      tail + extrapolation,
      this.contactClock + dt * contactFade * clamp(1 + (contactGoal - this.contactClock - dt) * 5, 0.75, 1.25),
    )
    this.delay += clamp(this.target - this.delay, -dt * 0.025, dt * 0.075)
    const goal = now * 0.001 - this.origin - this.delay
    // When no bracket remains, approach the extrapolation limit instead of
    // travelling at full speed into a hard freeze. Remain exactly still on
    // a genuinely stale connection; never extrapolate past the 65 ms horizon.
    const room = tail + extrapolation - this.cursor
    const fade = now - this.received > 350 ? 0 : clamp(room / 0.04)
    this.cursor = Math.min(
      tail + extrapolation,
      this.cursor + dt * fade * clamp(1 + (goal - this.cursor - dt) * 7, 0.8, 1.7),
    )
  }
  // Only compensate delivery jitter once. Packet age alone jumps back to
  // zero after a late arrival, pulling a predicted car back on every burst.
  predictionAge(now: number, age: number) {
    const latest = this.frames.at(-1)
    if (!latest || this.phase.length < 8) return age
    return clamp(now * .001 - this.origin - stamp(latest), age - .05, age + .09)
  }
  // Same adaptive playout clock as racers. Civilian bodies never predict
  // independent routes, and no extrapolation past the shared 65 ms horizon.
  sampleTraffic(slot: number, proximity = 0) {
    return this.sampleCivil('traffic', slot, proximity)
  }
  samplePolice(slot: number, proximity = 0) {
    return this.sampleCivil('police', slot, proximity)
  }
  private sampleCivil(kind: 'traffic' | 'police', slot: number, proximity: number) {
    const frames=this.frames
    const time=mix(this.cursor,this.contactClock,proximity)
    let i=frames.length-1
    while(i>0 && stamp(frames[i])>time) i--
    const f=frames[i], g=frames[i+1], a=f[kind]![slot]
    if (!g) {
      const t=a.enabled ? clamp(time-stamp(f),0,extrapolation):0
      return {x:a.x+a.vx*t,y:a.y,z:a.z+a.vz*t,yaw:a.yaw}
    }
    const b=g[kind]![slot], span=stamp(g)-stamp(f)
    if (a.enabled !== b.enabled) {
      const current = this.frames.at(-1)![kind]![slot]
      return { x: current.x, y: current.y, z: current.z, yaw: current.yaw }
    }
    if (kind === 'police' && this.frames.at(-1)!.police![slot].enabled !== a.enabled) {
      const current = this.frames.at(-1)!.police![slot]
      return { x: current.x, y: current.y, z: current.z, yaw: current.yaw }
    }
    const t=a.enabled && b.enabled &&
      Math.hypot(a.x-b.x,a.z-b.z)<7+span*Math.max(Math.hypot(a.vx,a.vz),Math.hypot(b.vx,b.vz))
      ? clamp((time-stamp(f))/span) : 0
    return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t),yaw:a.yaw+angle(b.yaw-a.yaw)*t}
  }
  // Near cars use a shorter playout delay, approaching actual contact time.
  // Distance-dependent lookahead is continuous; do not restart the history at impact.
  sample(id: string, proximity = 0, time = mix(this.cursor, this.contactClock, proximity), lead = 0) {
    const frames = this.frames
    let i = frames.length - 1
    while (i > 0 && stamp(frames[i]) > time) i--
    const f = frames[i],
      g = frames[i + 1]
    const a = f.states.find((s) => s.id === id)!
    if (!g) {
      // The shared cursor already stops 65 ms past the last accepted packet.
      // Add the same lookahead on either side of that packet to avoid a
      // backwards step when the next interpolation bracket arrives.
      const t = a.done ? 0 : clamp(time - stamp(f), 0, extrapolation) + lead
      return {
        x: a.x + a.vx * t,
        y: a.y + (a.vy ?? 0) * t,
        z: a.z + a.vz * t,
        yaw: a.yaw + (a.yawRate ?? 0) * t,
        // No angular derivative for suspension tilt: keep the last actual
        // attitude during loss/airtime rather than inventing a slope.
        pitch: a.pitch,
        roll: a.roll,
        source: a,
      }
    }
    const b = g.states.find((s) => s.id === id)!
    const span = stamp(g) - stamp(f)
    const t = discontinuity(a, b, span) ? 0 : clamp((time - stamp(f)) / span)
    const smooth =
      span <= 0.2 &&
      !a.done &&
      !b.done &&
      (a.impact ?? 0) < 0.05 &&
      (b.impact ?? 0) < 0.05 &&
      Math.hypot(b.vx - a.vx, b.vz - a.vz) < 4
        ? 1 - proximity
        : 0
    // Reconstruct the velocity at the buffered pose, then project by the
    // buffer duration plus the same small lead used for our own car. Never
    // project the old trajectory across a collision, tow or finish line.
    const ahead = lead && !a.done && !b.done && a.hitSerial === b.hitSerial && !discontinuity(a, b, span) ? lead : 0
    return {
      x: smoothAxis(a.x, b.x, a.vx, b.vx, span, t, smooth) + mix(a.vx, b.vx, t) * ahead,
      y: mix(a.y, b.y, t) + mix(a.vy ?? 0, b.vy ?? 0, t) * ahead,
      z: smoothAxis(a.z, b.z, a.vz, b.vz, span, t, smooth) + mix(a.vz, b.vz, t) * ahead,
      yaw: a.yaw + angle(b.yaw - a.yaw) * t + mix(a.yawRate ?? 0, b.yawRate ?? 0, t) * ahead,
      pitch: mix(a.pitch, b.pitch, t),
      roll: mix(a.roll, b.roll, t),
      source: a,
    }
  }

  sampleOrdered(latest: State, lead: number) {
    const sample = this.sample(latest.id, 0, this.cursor, this.delay + lead)
    if (sample.source.hitSerial !== latest.hitSerial || sample.source.tow !== latest.tow)
      return this.sample(latest.id, 0, stamp(this.frames.at(-1)!))
    return sample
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
  const cut = Math.min(best, Math.max(0, -(dx * nx + dz * nz)))
  if (cut > 0) return { x: nx * cut, z: nz * cut }
}
