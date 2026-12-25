import R from '#rapier'
import { waterDepth } from './weather'
import { localWet } from './shelter'
import type { HumanTurnSignal, TurnSide } from './vehicle/turnSignal'
import { nitroRules, stepNitro } from './vehicle/nitro'
import { advanceRack, rackLimit, rackYawDamping, streetCorner, sweepingCorner } from './vehicle/steeringRack'
import { Tire, ackermann } from './vehicle/tire'
import { Transmission } from './vehicle/transmission'
import { character } from './vehicle/character'
import { chassis, splitTorque, suspensionLoad } from './vehicle/chassis'
import { bodyDatum, LandingContacts } from './vehicle/landing'
import { CityContactWorld } from './vehicle/contactWorld'
import { pavementLift } from './vehicle/roadSkin'
import { lumenBendArcs } from './lumen'
import { sidewalkBoundary } from './sidewalks'
import { alleyBoundaryCurbs } from './curbs'
import { angle, clamp, ground, offset, type Pose } from './roads'
import { dimensions, tune, wheelRadius, wheelSites, type Build, type Model } from './catalog'
export const step = 1 / 100
export interface Input {
  shift?: -1 | 0 | 1
  nitro?: boolean
  turnIntent?: TurnSide
  gas: number
  brake: number
  steer: number
  hand: boolean
}
export const idle: Input = { gas: 0, brake: 0, steer: 0, hand: false }
export const rotation = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
export function worldForCity() {
  const world = new CityContactWorld({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  // These faces mark the edge of the playable street, not a physical launch ramp.
  // Continue the same lateral boundary across a crest or compressed suspension;
  // real intersections/driveways are still cut out of curbs before tessellation.
  const below = 6,
    above = 12
  // One fixed trimesh keeps the number of broad-phase pairs independent of street length.
  const vertices: number[] = [],
    indices: number[] = []
  for (const section of [...sidewalkBoundary(), lumenBendArcs, alleyBoundaryCurbs])
    for (const { a, b } of section) {
      const start = vertices.length / 3
      const y = ground(a.x, a.z),
        h = ground(b.x, b.z)
      vertices.push(a.x, y - below, a.z, b.x, h - below, b.z, b.x, h + above, b.z, a.x, y + above, a.z)
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
    }
  world.createCollider(
    // Weld adjacent faces and use their surface normals, from either side. A
    // raw diagonal inside a coplanar quad can otherwise act like a ramp in CCD.
    R.ColliderDesc.trimesh(
      new Float32Array(vertices),
      new Uint32Array(indices),
      R.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED,
    )
      .setFriction(0.02)
      .setRestitution(0.025),
  )
  return world
}
export { wheelSites } from './catalog'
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
  get groundSpeed() {
    return Math.hypot(this.speed, this.lateral)
  }
  turnSignal?: HumanTurnSignal
  nitroCharge = 1
  nitroHeld = false
  nitroLevel = 0
  nitroDelay = 0
  get nitroActive() {
    return this.nitroLevel > 0
  }
  steering = 0
  readonly gearbox = new Transmission()
  readonly tires = [new Tire(), new Tire(), new Tire(), new Tire()]
  get rpm() {
    return this.gearbox.rpm
  }
  set rpm(v: number) {
    this.gearbox.rpm = v
  }
  get gear() {
    return this.gearbox.gear
  }
  set gear(g: number) {
    this.gearbox.gear = g
  }
  get abs() {
    return this.tires.some((t) => t.abs)
  }
  get tcs() {
    return this.tires.some((t) => t.tcs)
  }
  slip = 0
  impact = 0
  // Instantaneous collision delta, independent of the fading audiovisual cue.
  collision = 0
  flats = 0
  braking = false
  accel = 0
  wheels = [0, 0, 0, 0]
  loads = [0, 0, 0, 0]
  water = [0, 0, 0, 0]
  private readonly landing = new LandingContacts()
  private pv = 0
  private rv = 0
  private axleSpeeds = [0, 0, 0, 0]
  private readonly stroke = new Float64Array(4)
  private prevX = 0
  private prevZ = 0
  constructor(
    public world: R.World,
    public build: Build,
    p: Pose,
    public mode: Assist = 'Balanced',
  ) {
    this.spec = tune(build)
    for (const tire of this.tires) tire.radius = wheelRadius(this.spec.shape)
    this.body = world.createRigidBody(
      R.RigidBodyDesc.dynamic().enabledRotations(false, true, false).setCanSleep(false).setCcdEnabled(true),
    )
    const [widthFactor, lengthFactor] = dimensions[this.spec.shape]
    world.createCollider(
      R.ColliderDesc.cuboid(
        0.94 * widthFactor,
        0.51,
        (this.spec.shape === 'yarix' ? 1.97 : 2.13) * lengthFactor,
      )
        .setTranslation(0, 0, this.spec.shape === 'yarix' ? 0.12 : 0)
        .setMass(this.spec.kg)
        .setFriction(0.12)
        // A hard bumper hit sheds normal energy rather than rebounding like a
        // rubber ball. Preserve mass transfer and the glancing slide in the solver.
        .setRestitution(0.04),
      this.body,
    )
    this.reset(p)
  }
  // Consumers of interpolated local poses must cut, even for a short tow.
  resetSerial = 0
  reset(p: Pose) {
    this.resetSerial++
    this.turnSignal?.reset()
    this.nitroHeld = false
    this.nitroLevel = 0 // A tow cuts thrust but never refills the reservoir or skips its cooldown.
    this.x = p.x
    this.z = p.z
    this.yaw = p.yaw
    this.y = ground(p.x, p.z) + pavementLift(p.x, p.z)
    this.body.setTranslation({ x: p.x, y: this.y + bodyDatum, z: p.z }, true)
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
      this.collision =
      this.impact =
      this.slip =
      this.accel =
        0
    this.gearbox.reset()
    this.braking = false
    this.wheels.fill(0)
    this.loads.fill(0)
    this.water.fill(0)
    this.tires.forEach((t) => t.reset())
    this.axleSpeeds.fill(0)
  }
  // Replicated and ambient vehicles receive a trajectory from their owner.
  freeRoll(distance: number, steer = this.steering) {
    this.steering = steer
    const [sx, sz] = dimensions[this.spec.shape]
    for (let i = 0; i < 4; i++) {
      const tire = this.tires[i]
      tire.steer = i < 2 ? ackermann(steer, wheelSites[i][0] * sx, sz * 2.68) : 0
      tire.speed = this.speed
      tire.roll(distance)
    }
  }
  before(input: Input, wet: number) {
    const car = this.spec,
      kg = car.kg,
      b = this.body
    const v = b.linvel(),
      w = b.angvel().y
    if (this.world instanceof CityContactWorld)
      this.world.noteDriver(this.x, this.y + bodyDatum, this.z, v.x, v.z)
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw)
    const speed = Math.abs(this.speed)
    const assist = this.mode === 'Arcade' ? 1 : this.mode === 'Balanced' ? 0.55 : 0
    const cfg = chassis[car.shape],
      setup = character[car.shape]
    const [sx, sz] = dimensions[car.shape]
    const wheelbase = 2.68 * sz,
      offsetZ = (cfg.front - 0.5) * wheelbase
    this.steering = advanceRack(this.steering, input.steer, this.speed, cfg.steering, step, assist)
    const corner = streetCorner(this.speed, input.steer, this.lateral, assist, input.hand)
    const sweep =
      this.speed > 22 && assist && !input.hand
        ? sweepingCorner(
            this.speed,
            this.steering,
            rackLimit(speed, cfg.steering),
            this.lateral,
            assist,
            input.hand,
          )
        : 0
    // In a committed assisted sweeper, give the rear axle enough lateral
    // capacity to follow the nose. Extra front grip alone rotates the body
    // into excessive slip while the trajectory continues almost straight.
    const arcade = clamp((assist - 0.55) / 0.45)
    const sweepFront = 1.25 - 0.2025 * arcade
    const sweepRear = cfg.sweeperRear + (car.drive === 'FWD' ? 0.7425 : 0.5175) * arcade
    let drivenSpeed = 0
    for (let i = 0; i < 4; i++) {
      const speed = (this.axleSpeeds[i] = this.tires[i].speed)
      if (car.drive === 'AWD') drivenSpeed += speed * 0.25
      else if ((car.drive === 'FWD') === i < 2) drivenSpeed += speed * 0.5
    }
    const motor = this.gearbox.torque(step, car, this.build.mods.gearbox, this.speed, drivenSpeed, input)
    this.nitroHeld = !!input.nitro
    const rolling = this.speed >= nitroRules.minimumSpeed && !this.gearbox.manual && this.gear > 0
    const drive =
      motor *
      stepNitro(this, step, this.nitroHeld, rolling, input.gas > 0.55 && input.brake < 0.08 && !input.hand)
    const brake = this.gear > 0 ? input.brake : input.gas
    this.braking = brake > 0.05 || input.hand
    this.prevX = v.x
    this.prevZ = v.z
    const spring = car.spring * 1000
    const downforce = cfg.aero * speed * speed
    const tireGrip = car.grip * (1 + 0.12 * assist)
    const waterSensitivity = [0.245, 0.312, 0.168][this.build.compound] * setup.tires.wetSensitivity
    const bodyY = b.translation().y
    let heave = -downforce,
      pitchT = 0,
      rollT = 0,
      totalX = 0,
      totalZ = 0,
      slip = 0,
      gradeX = 0,
      gradeZ = 0
    const hillHold = speed < 0.48 && Math.abs(this.lateral) < 0.5 && (!drive || this.braking)
    // Sample both ends of each anti-roll bar before solving either side. No extra terrain samples.
    for (let i = 0; i < 4; i++) {
      const x = wheelSites[i][0] * sx,
        z = wheelSites[i][1] * sz
      const h =
        this.landing.tireSurface(
          i,
          this.x,
          this.z,
          this.yaw,
          car.shape,
          this.x + cos * x + sin * z,
          this.z - sin * x + cos * z,
        ) - this.y
      this.stroke[i] = h - this.roll * x + this.pitch * z - ((this.flats & (1 << i)) !== 0 ? 0.073 : 0)
    }
    for (let i = 0; i < 4; i++) {
      const [wx, wz] = wheelSites[i],
        x = wx * sx,
        z = wz * sz,
        arm = z - offsetZ
      const front = i < 2
      const p = offset(this, x, z)
      const flat = (this.flats & (1 << i)) !== 0
      const share = (front ? cfg.front : 1 - cfg.front) * 0.5
      // Sample the broad slope separately from the small asphalt irregularities.
      const gradientX = ground(p.x + 0.5, p.z) - ground(p.x - 0.5, p.z)
      const gradientZ = ground(p.x, p.z + 0.5) - ground(p.x, p.z - 0.5)
      const vertical = v.y + this.rv * x - this.pv * z
      const closing = gradientX * v.x + gradientZ * v.z - vertical
      const load = (this.loads[i] = suspensionLoad(
        kg,
        spring,
        share,
        this.stroke[i],
        closing,
        setup.ride,
        this.stroke[i ^ 1],
      ))
      heave += load
      pitchT -= load * arm
      rollT += load * x
      if (!hillHold) {
        gradeX -= gradientX * load
        gradeZ -= gradientZ * load
      }
      const tire = this.tires[i]
      const steer = (tire.steer = front ? ackermann(this.steering, x, wheelbase) : 0)
      const c = Math.cos(steer),
        s = Math.sin(steer)
      const vx = this.lateral + w * arm,
        vz = this.speed - w * x
      const along = c * vz + s * vx,
        side = c * vx - s * vz
      const diff = this.build.mods.diff
      const powered = splitTorque(car.drive, front, diff, this.axleSpeeds[i ^ 1] - this.axleSpeeds[i], drive)
      const rearLock = !front && input.hand
      const bias = clamp(cfg.front + 0.14, 0.59, 0.7)
      const stopping = brake * car.brake * kg * (front ? bias : 1 - bias) * 0.5 + (rearLock ? kg * 5 : 0)
      const reference = kg * 9.81 * share
      const moisture = localWet(p.x, p.z, wet)
      const mu = tireGrip * (1 - waterSensitivity * moisture)
      const pool = (this.water[i] = waterDepth(p.x, p.z, moisture))
      const film = pool * clamp((Math.abs(along) - 9) / 29) * (this.build.compound === 2 ? 0.062 : 0.13)
      const contactMu =
        mu * (flat ? 0.49 : 1) * (1 - film) * clamp(1 - 0.067 * (load / reference - 1), 0.85, 1.08)
      tire.solve(
        step,
        load,
        contactMu,
        along,
        side,
        powered,
        stopping,
        rearLock,
        front ? 11.4 * setup.tires.front : 12.8 * setup.tires.rear,
        assist,
        cfg.inertia,
        setup.tires.slideLoss,
        1 + corner * (front ? 0.65 : 0.56) + sweep * (front ? sweepFront : sweepRear),
      )
      slip = Math.max(slip, tire.slip)
      const tx = tire.fy * c + tire.fx * s,
        tz =
          tire.fx * c -
          tire.fy * s -
          (flat ? clamp(vz, -1, 1) * load * (0.068 + Math.min(0.25, speed * 0.005)) : 0)
      totalX += tx
      totalZ += tz
      b.applyImpulseAtPoint(
        { x: (tx * cos + tz * sin) * step, y: 0, z: (tz * cos - tx * sin) * step },
        { x: p.x - sin * offsetZ, y: bodyY, z: p.z - cos * offsetZ },
        true,
      )
    }
    // Garage stance lowers the body and centre of mass. Wheel travel and
    // the collision hull stay stock so all builds clear the same roads.
    const cg = cfg.height - this.build.height * 0.024
    this.pv += ((pitchT - totalZ * cg) / (kg * 1.62 * sz * sz)) * step
    this.rv += ((rollT + totalX * cg) / (kg * 0.65 * sx * sx)) * step
    this.pitch = clamp(this.pitch + this.pv * step, -0.21, 0.21)
    this.roll = clamp(this.roll + this.rv * step, -0.17, 0.17)
    const contact = clamp((heave + downforce) / (kg * 9.81))
    const drag = car.drag * speed * speed + contact * kg * (drive ? 0.105 : 0.39)
    const resist = clamp(this.speed * 10, -1, 1) * drag
    const stabilize = input.hand ? 0 : clamp(this.lateral * 0.9, -4, 4) * kg * assist * contact
    b.applyImpulse(
      {
        x: (gradeX - resist * sin - stabilize * cos) * step,
        y: heave * step,
        z: (gradeZ - resist * cos + stabilize * sin) * step,
      },
      true,
    )
    b.setAngularDamping(
      contact *
        rackYawDamping(speed, input.steer, this.lateral, assist, input.hand) *
        (1 - 0.42 * corner) *
        (1 - (0.39 - 0.0585 * arcade) * sweep),
    )
    this.slip += (clamp(slip) - this.slip) * 0.12
  }
  // Re-sample road support after any accepted replica pose correction too.
  // This only resolves real contact and updates wheels; it never records another impact.
  acceptSupport(v = this.body.linvel()) {
    const p = this.body.translation(),
      q = this.body.rotation()
    this.x = p.x
    this.z = p.z
    this.yaw = angle(2 * Math.atan2(q.y, q.w))
    const contact = this.landing
    contact.solve(
      p,
      this.yaw,
      v,
      this.body.angvel().y,
      this.pitch,
      this.roll,
      this.pv,
      this.rv,
      this.spec,
      this.build.height,
      this.flats,
      this.wheels,
    )
    this.y = contact.y
    // LandingContacts already resolves the nonpenetrating normal impulse.
    // Preserve these rates even at a saturated render angle: the dampers
    // need them on steep grades to maintain the axle loads.
    this.pv = contact.pv
    this.rv = contact.rv
    if (this.y > p.y - bodyDatum) this.body.setTranslation({ x: p.x, y: this.y + bodyDatum, z: p.z }, true)
    if (contact.vy !== v.y) this.body.setLinvel({ x: v.x, y: contact.vy, z: v.z }, true)
  }
  after() {
    const v = this.body.linvel()
    this.acceptSupport(v)
    const cos = Math.cos(this.yaw),
      sin = Math.sin(this.yaw)
    const dx = v.x - this.prevX,
      dz = v.z - this.prevZ,
      dv = Math.hypot(dx, dz)
    // The camera and g-meter should feel actual acceleration, not the
    // change in longitudinal speed caused solely by rotating into a slide.
    this.accel += 0.1 * (clamp((dx * sin + dz * cos) / step, -18, 18) - this.accel)
    this.speed = sin * v.x + cos * v.z
    this.lateral = v.x * cos - v.z * sin
    this.impact = Math.max(this.impact - step * 2.6, 0)
    this.collision = dv > 1.65 ? dv : 0
    if (this.collision) {
      const along = dx * sin + dz * cos,
        side = dx * cos - dz * sin
      const zone = Math.abs(along) > Math.abs(side) ? (along < 0 ? 0 : 1) : side > 0 ? 2 : 3
      const wear = this.build.wear
      wear[zone] = clamp(wear[zone] + dv * 0.034)
      this.impact = clamp(dv / 9)
    }
  }
}
