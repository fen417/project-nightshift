import { clamp } from '../roads'

export class Tire {
  radius = 0.34
  // Contact patch velocity of the tread, in m/s. Positive at forward rotation.
  speed = 0
  rotation = 0
  steer = 0
  ratio = 0
  slipAngle = 0
  fx = 0
  fy = 0
  limit = 0
  slip = 0
  abs = false
  tcs = false
  reset() {
    this.speed =
      this.rotation =
      this.steer =
      this.ratio =
      this.slipAngle =
      this.fx =
      this.fy =
      this.limit =
      this.slip =
        0
    this.abs = this.tcs = false
  }
  roll(ds: number) {
    // Keep full turns for slow motion. At speed, a wheel can rotate more
    // than half a turn between two replay samples.
    this.rotation += ds / this.radius
  }
  solve(
    dt: number,
    load: number,
    mu: number,
    along: number,
    side: number,
    drive: number,
    brake: number,
    hand: boolean,
    cornering: number,
    assist: number,
    inertia: number,
    slideLoss = 0.19,
    lateralScale = 1,
    lateralBudget = Infinity,
    brakeBite = 1,
  ) {
    const contact = load > 1
    const v = Math.max(4, Math.abs(along))
    const limit = contact ? load * mu : 0
    const axis = Math.min(limit * lateralScale, lateralBudget)
    const longitudinalLimit = limit * brakeBite
    this.limit = Math.max(axis, longitudinalLimit)
    this.slipAngle = Math.atan2(side, v)
    // Estimate each demand independently. A locked tread loses lateral
    // authority progressively as the brake winds down wheel speed.
    const magnitude = Math.abs(this.slipAngle)
    const slide = 1 - slideLoss * clamp((magnitude - 0.19) / 0.52)
    const lateral = limit > 0 ? -limit * Math.tanh((this.slipAngle * cornering) / mu) * slide : 0
    // Apply service-brake bite to the longitudinal axis only. ABS and TCS
    // estimate the same projection at their respective target slip ratios.
    const scale = (fx: number) => limit / Math.max(1, limit, Math.hypot(fx / brakeBite, lateral))
    // Solve longitudinal slip implicitly. The speed difference is evaluated
    // at the end of the step, avoiding sign oscillation at walking speeds.
    const mass = inertia / (this.radius * this.radius)
    const k = dt / mass
    const stiffness = (load * 13 * brakeBite) / v
    const available = 1 + stiffness * k
    const corner = limit > 0 ? (lateral / limit) ** 2 : 0
    const brakeSlip = 0.135 * (1 - 0.62 * corner)
    const brakeGrip = load * 13 * brakeBite * brakeSlip
    const absLimit = Math.max(
      0,
      brakeGrip * scale(brakeGrip) + (Math.sign(along) * this.speed - Math.abs(along) * (1 - brakeSlip)) / k,
    )
    this.abs = contact && !hand && brake > absLimit && Math.abs(along) > 2
    if (this.abs) brake = absLimit
    const slipControl = Math.max(mu / 13, 0.065 + (1 - assist) * 0.16) * (1 - 0.65 * corner)
    const direction = Math.sign(drive)
    const overflow = (this.speed - along) * direction - v * slipControl
    const driveGrip = load * 13 * slipControl
    const control = Math.max(0, driveGrip * scale(driveGrip) - overflow / k)
    this.tcs = contact && assist > 0 && Math.abs(drive) > control
    if (this.tcs) drive = direction * control
    // The airborne hub still has bearing and driveline losses. An unloaded
    // driven wheel must coast back down after the limiter cuts torque.
    const free = this.speed * (contact ? 1 : 1 / (1 + dt * 0.85)) + k * drive
    const predicted = (free + along * stiffness * k) / available
    const locked = Math.abs(predicted) <= (k * brake) / available
    const rolling = locked ? 0 : predicted - (Math.sign(predicted) * k * brake) / available
    const requested = (rolling - along) * stiffness
    const combined = scale(requested)
    // Keep the peak across the normal ABS/TCS window, then smoothly lose
    // friction as the contact patch slides. The demand used for the projection
    // still includes the original slip, so lock-up costs lateral authority.
    const excess = clamp((Math.abs(this.speed - along) / v - Math.max(0.16, mu / 13)) / 0.48)
    const slideGrip = 1 - slideLoss * 0.8 * excess * excess * (3 - 2 * excess)
    this.fx = requested * combined * slideGrip
    // The assisted reserve changes stiffness, but the ellipse's lateral
    // intercept is bounded by this wheel's share of the chassis budget.
    const room =
      axis < limit * lateralScale ? axis * Math.sqrt(Math.max(0, 1 - (this.fx / longitudinalLimit) ** 2)) : Infinity
    // In deep longitudinal slip only the longitudinal coefficient falls here.
    // Lateral demand already has its own slip-angle falloff. Project it
    // against the reduced longitudinal demand rather than penalising it
    // twice and keeping the rear axle sliding after a handbrake release.
    // Both components remain inside the wheel's force ellipse: fx uses
    // the smaller pre-slide projection; fy uses the kinetic projection.
    const sideProjection = excess > 0 ? scale(requested * slideGrip) : combined
    this.fy = clamp(lateral * sideProjection * lateralScale, -room, room)
    const tread = free - k * this.fx
    this.speed = clamp(tread - clamp(tread, -k * brake, k * brake), -120, 120)
    this.roll(dt * this.speed)
    this.ratio = (this.speed - along) / v
    this.slip = contact
      ? clamp(
          Math.max((Math.abs(this.ratio) - 0.066) * 2.1, (magnitude - 0.06) * 3.3) *
            clamp((Math.abs(side) + Math.abs(along) + Math.abs(this.speed)) / 10),
        )
      : 0
  }
}

export function ackermann(steer: number, side: number, wheelbase: number) {
  const tan = Math.tan(steer)
  return Math.atan((wheelbase * tan) / (wheelbase - side * tan))
}
