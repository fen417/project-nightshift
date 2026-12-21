import R from '#rapier'
import { angle, clamp, crossing, ground, offset, roads, surface, width, type Pose } from './roads'
import { dimensions, tune, type Build, type Model } from './catalog'
export const step = 1 / 100
export interface Input {
  gas: number
  brake: number
  steer: number
  hand: boolean
}
export const idle: Input = { gas: 0, brake: 0, steer: 0, hand: false }
export const rotation = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
export function worldForCity() {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  for (const road of roads) {
    const n = Math.ceil(road.length / 5)
    for (let i = 0; i < n; i++)
      for (const side of [-1, 1]) {
        const a = road.at((road.length * i) / n, width * side),
          b = road.at((road.length * (i + 1)) / n, width * side)
        const x = (a.x + b.x) / 2,
          z = (a.z + b.z) / 2
        if (
          roads.some((r) => r !== road && r.nearest({ x, z, yaw: 0 }).d < width + 1.14) &&
          crossing({ x, z, yaw: 0 }, 15)
        )
          continue
        world.createCollider(
          R.ColliderDesc.cuboid(0.22, 2, Math.hypot(a.x - b.x, a.z - b.z) / 2 + 0.13)
            .setTranslation(x, ground(x, z) + 0.7, z)
            .setRotation(rotation(Math.atan2(b.x - a.x, b.z - a.z)))
            .setFriction(0.02)
            .setRestitution(0.12),
        )
      }
  }
  return world
}
export const wheelSites = [
  [-0.83, 1.34],
  [0.83, 1.34],
  [-0.83, -1.34],
  [0.83, -1.34],
]
const zero = { x: 0, y: 0, z: 0 }
export type Assist = 'Arcade' | 'Balanced' | 'Simulation'
export class Car implements Pose {
  body: R.RigidBody
  spec: Model
  x = 0
  z = 0
  yaw = 0
  y = 0
  pitch = 0
  roll = 0
  speed = 0
  lateral = 0
  steering = 0
  rpm = 900
  gear = 1
  spin = 0
  slip = 0
  impact = 0
  braking = false
  accel = 0
  wheels = [0, 0, 0, 0]
  loads = [0, 0, 0, 0]
  private pv = 0
  private rv = 0
  private shift = 0
  private prevX = 0
  private prevZ = 0
  constructor(
    public world: R.World,
    public build: Build,
    p: Pose,
    public mode: Assist = 'Balanced',
  ) {
    this.spec = tune(build)
    this.body = world.createRigidBody(
      R.RigidBodyDesc.dynamic().enabledRotations(false, true, false).setCanSleep(false).setCcdEnabled(true),
    )
    const [widthFactor, lengthFactor] = dimensions[this.spec.shape]
    world.createCollider(
      R.ColliderDesc.cuboid(0.94 * widthFactor, 0.51, 2.13 * lengthFactor)
        .setMass(this.spec.kg)
        .setFriction(0.12)
        .setRestitution(0.15),
      this.body,
    )
    this.reset(p)
  }
  reset(p: Pose) {
    this.x = p.x
    this.z = p.z
    this.yaw = p.yaw
    this.y = ground(p.x, p.z)
    this.body.setTranslation({ x: p.x, y: this.y + 0.59, z: p.z }, true)
    this.body.setRotation(rotation(p.yaw), true)
    this.body.setLinvel(zero, true)
    this.body.setAngvel(zero, true)
    this.pitch =
      this.roll =
      this.pv =
      this.rv =
      this.speed =
      this.lateral =
      this.prevX =
      this.prevZ =
      this.steering =
      this.shift =
      this.slip =
      this.accel =
        0
    this.gear = 1
    this.rpm = 900
    this.wheels.fill(0)
  }
  private engine(speed: number, input: Input) {
    const m = this.spec,
      gears = m.gears
    let g = this.gear
    if (input.brake > 0.1 && this.speed < 0.25 && !input.gas) g = -1
    if (input.gas && this.speed > -0.25 && g < 0) g = 1
    const rpmAt = (i: number) => speed * 112 * (gears[i - 1] ?? 3.05)
    if (g > 0 && this.shift <= 0) {
      if (rpmAt(g) > 6900 && g < gears.length) g++
      else if (g > 1 && rpmAt(g) < 3500) g--
    }
    if (g !== this.gear) {
      this.gear = g
      this.shift = 0.16 - this.build.mods.gearbox * 0.025
    }
    this.shift = Math.max(0, this.shift - step)
    const pedal = g < 0 ? input.brake : input.gas
    const limit = g < 0 ? 13 : m.max / 3.6
    this.rpm += (clamp(Math.max(900 + pedal * 1700, rpmAt(g)), 850, 7600) - this.rpm) * 0.14
    const torque = m.nm * (0.98 - 0.3 * ((this.rpm - 4400) / 3500) ** 2)
    const drive = Math.min(torque * (gears[g - 1] ?? 2) * 10.2, (m.hp * 700) / Math.max(speed, 1))
    return (
      drive *
      pedal *
      (g < 0 ? -0.7 : 1) *
      (this.shift ? 0.18 : 1) *
      clamp((limit - speed) / 3) *
      (this.rpm < 7550 ? 1 : 0)
    )
  }
  before(input: Input, wet: number) {
    const car = this.spec,
      kg = car.kg,
      b = this.body,
      v = b.linvel(),
      w = b.angvel().y
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw),
      speed = Math.abs(this.speed)
    const assist = this.mode === 'Arcade' ? 1 : this.mode === 'Balanced' ? 0.55 : 0
    const target = input.steer * (0.56 / (1 + 0.0029 * speed ** 2) + 0.025)
    this.steering += clamp(target - this.steering, -step * 1.85, step * 1.85)
    const drive = this.engine(speed, input),
      brake = this.gear > 0 ? input.brake : input.gas
    this.braking = brake > 0.05 || input.hand
    this.prevX = v.x
    this.prevZ = v.z
    const spring = car.spring * 1000,
      damper = 2 * Math.sqrt((spring * kg) / 4) * 0.71
    let heave = 0,
      pitchT = 0,
      rollT = 0,
      totalX = 0,
      totalZ = 0,
      slip = 0
    for (let i = 0; i < 4; i++) {
      const [wx, wz] = wheelSites[i],
        [sx, sz] = dimensions[car.shape],
        x = wx * sx,
        z = wz * sz,
        front = i < 2,
        p = offset(this, x, z)
      const h = surface(p.x, p.z) - this.y
      this.wheels[i] = h
      const stroke = h - this.roll * x + this.pitch * z
      const vertical = v.y + this.rv * x - this.pv * z
      const load = clamp((kg * 9.81) / 4 + spring * stroke - damper * vertical, 0, kg * 12)
      this.loads[i] = load
      heave += load
      pitchT -= load * z
      rollT += load * x
      if (load === 0) continue
      const steer = front ? this.steering : 0,
        c = Math.cos(steer),
        s = Math.sin(steer)
      const vx = this.lateral + w * z,
        vz = this.speed - w * x,
        along = c * vz + s * vx,
        side = c * vx - s * vz
      const diff = this.build.mods.diff,
        powered = car.drive === 'AWD' ? 0.25 : (car.drive === 'FWD') === front ? 0.5 : 0
      const mu = car.grip * (1 - [0.245, 0.312, 0.168][this.build.compound] * wet) * (1 + 0.12 * assist)
      const grip = load * mu
      const stopping = brake * car.brake * kg * (front ? 0.31 : 0.19) + (!front && input.hand ? kg * 4 : 0)
      const fx = drive * powered - clamp(along * kg * 12, -stopping, stopping)
      const fy = -Math.atan2(side, Math.max(4, Math.abs(along))) * load * (front ? 10 : 11 + diff)
      const longitudinal = clamp(fx, -grip, grip)
      const margin = grip * Math.sqrt(Math.max(0.09, 1 - 0.79 * (longitudinal / grip) ** 2))
      const lateral = clamp(fy, -margin, margin) * (!front && input.hand ? 0.22 : 1)
      slip = Math.max(slip, Math.abs(side) * 0.18, (Math.abs(fx - longitudinal) / kg) * 0.18)
      const tx = lateral * c + longitudinal * s,
        tz = longitudinal * c - lateral * s
      totalX += tx
      totalZ += tz
      b.applyImpulseAtPoint(
        { x: (tx * cos + tz * sin) * step, y: 0, z: (tz * cos - tx * sin) * step },
        { x: p.x, y: b.translation().y, z: p.z },
        true,
      )
    }
    const cg = 0.43 - this.build.height * 0.024
    this.pv += ((pitchT - totalZ * cg) / (kg * 1.62)) * step
    this.rv += ((rollT + totalX * cg) / (kg * 0.65)) * step
    this.pitch = clamp(this.pitch + this.pv * step, -0.21, 0.21)
    this.roll = clamp(this.roll + this.rv * step, -0.17, 0.17)
    const drag = car.drag * speed * speed + kg * (input.gas ? 0.105 : 0.39)
    const resist = clamp(this.speed * 10, -1, 1) * drag
    const stabilize = input.hand ? 0 : clamp(this.lateral * 0.9, -4, 4) * kg * assist
    b.applyImpulse(
      {
        x: (-resist * sin - stabilize * cos) * step,
        y: heave * step,
        z: (-resist * cos + stabilize * sin) * step,
      },
      true,
    )
    b.setAngularDamping(input.hand ? 0.7 : 1.35 + assist * 2)
    this.slip += (clamp(slip) - this.slip) * 0.12
    this.spin += step * (this.speed / 0.35 + Math.sign(drive) * this.slip * input.gas * 14)
  }
  after() {
    const p = this.body.translation(),
      q = this.body.rotation(),
      v = this.body.linvel()
    this.x = p.x
    this.y = p.y - 0.59
    this.z = p.z
    this.yaw = angle(2 * Math.atan2(q.y, q.w))
    const cos = Math.cos(this.yaw),
      sin = Math.sin(this.yaw)
    const speed = sin * v.x + cos * v.z
    this.accel += 0.1 * (clamp((speed - this.speed) / step, -18, 18) - this.accel)
    this.speed = speed
    this.lateral = v.x * cos - v.z * sin
    const dx = v.x - this.prevX,
      dz = v.z - this.prevZ,
      dv = Math.hypot(dx, dz)
    this.impact = Math.max(this.impact - step * 2.6, 0)
    if (dv > 1.65) {
      const along = dx * sin + dz * cos,
        side = dx * cos - dz * sin
      const zone = Math.abs(along) > Math.abs(side) ? (along < 0 ? 0 : 1) : side > 0 ? 2 : 3
      const wear = this.build.wear
      wear[zone] = clamp(wear[zone] + dv * 0.034)
      this.impact = clamp(dv / 9)
    }
  }
}
