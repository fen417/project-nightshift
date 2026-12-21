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
  ) {
    const contact = load > 1
    const v = Math.max(4, Math.abs(along))
    const limit = (this.limit = contact ? load * mu : 0)
    this.slipAngle = Math.atan2(side, v)
    // The lateral brush saturates gradually. Once the rear is locked, more of
    // the available friction acts along the wheel's direction of travel.
    const magnitude = Math.abs(this.slipAngle)
    const slide = 1 - 0.19 * clamp((magnitude - 0.19) / 0.52)
    const lateral =
      limit > 0 ? -limit * Math.tanh((this.slipAngle * cornering) / mu) * slide * (hand ? 0.21 : 1) : 0
    const traction = Math.sqrt(Math.max(0, limit * limit - lateral * lateral))
    // Solve longitudinal slip implicitly. The speed difference is evaluated
    // at the end of the step, avoiding sign oscillation at walking speeds.
    const mass = inertia / (this.radius * this.radius)
    const k = dt / mass
    const stiffness = (load * 13) / v
    const available = 1 + stiffness * k
    const absLimit = Math.max(0, traction + (Math.sign(along) * this.speed - Math.abs(along) * 0.865) / k)
    this.abs = contact && !hand && brake > absLimit && Math.abs(along) > 2
    if (this.abs) brake = absLimit
    const slipControl = assist > 0 ? 0.065 + (1 - assist) * 0.16 : 0.46
    const direction = Math.sign(drive)
    const overflow = (this.speed - along) * direction - v * slipControl
    const control = traction + Math.max(0, -overflow / k)
    this.tcs = contact && assist > 0 && Math.abs(drive) > control
    if (this.tcs) drive = direction * control
    const free = this.speed + k * drive
    const predicted = (free + along * stiffness * k) / available
    const locked = Math.abs(predicted) <= (k * brake) / available
    const rolling = locked ? 0 : predicted - (Math.sign(predicted) * k * brake) / available
    const requested = (rolling - along) * stiffness
    this.fx = clamp(requested, -traction, traction)
    const remaining = Math.sqrt(Math.max(0, limit * limit - this.fx * this.fx))
    this.fy = clamp(lateral, -remaining, remaining)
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
