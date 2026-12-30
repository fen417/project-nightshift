import { coachwork, hullSize, RoadHull } from './vehicle/hull'
import R from '#rapier'
import { waterDepth } from './weather'
import { localWet } from './shelter'
import type { HumanTurnSignal, TurnSide } from './vehicle/turnSignal'
import { nitroRules, stepNitro } from './vehicle/nitro'
import { stepSlipstream } from './vehicle/slipstream'
import { advanceRack, driftRecovery, rackLimit, rackYawDamping, streetCorner, sweepingCorner } from './vehicle/steeringRack'
import { Tire, ackermann } from './vehicle/tire'
import { driftHandling } from './vehicle/drift'
import { Transmission } from './vehicle/transmission'
import { character } from './vehicle/character'
import { chassis, splitTorque, suspensionLoad } from './vehicle/chassis'
import { bodyDatum, LandingContacts } from './vehicle/landing'
import { CityContactWorld } from './vehicle/contactWorld'
import { pavementLift } from './vehicle/roadSkin'
import { sidewalkPosts } from './sidewalkPosts'
import { cityBoundary, crossedWall } from './cityBoundary'
import { angle, clamp, ground, offset, type Pose } from './roads'
import { dimensions, serviceBrakeGain, tune, wheelRadius, wheelSites, type Build, type Model } from './catalog'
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
  // all intersections and driveways are part of the same closed surface.
  const below = 6,
    above = 12
  // One fixed trimesh keeps the number of broad-phase pairs independent of street length.
  const vertices: number[] = [],
    indices: number[] = []
  for (const { a, b } of cityBoundary()) {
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
  // The envelope permits driving on sidewalks. Only the visible supports
  // inside it need finite, oriented contacts of their own.
  for (const [x, y, z, w, h, d, yaw] of sidewalkPosts) {
    const post = R.ColliderDesc.cuboid(w / 2000, h / 2000, d / 2000)
      .setTranslation(x / 1000, y / 1000, z / 1000)
      .setRotation(rotation(yaw / 100000))
      .setFriction(0.1)
      .setRestitution(0.035)
    world.sidewalkFixtures.add(world.createCollider(post).handle)
  }
  return world
}
export { wheelSites } from './catalog'
const zero = { x: 0, y: 0, z: 0 }
// A weak registry distinguishes a vehicle from scenery without retaining disposed worlds.
const carBodies = new WeakSet<R.RigidBody>()
export type Assist = 'Arcade' | 'Balanced' | 'Simulation'
interface Contact {pair:string;x:number;z:number;nx:number;nz:number;ny?:number;dv:number;scrape:boolean}
export interface HitEvent extends Contact {serial:number;zone:number;impulse:number;kind:'bumper'|'scrape'|'vertical'}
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
  slipstream = 0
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
  private readonly gradientX = new Float64Array(4)
  private readonly gradientZ = new Float64Array(4)
  private prevX = 0
  private prevZ = 0
  constructor(
    public world: R.World,
    public build: Build,
    p: Pose,
    public mode: Assist = 'Balanced',
    public discipline: 'road' | 'drift' = 'road',
  ) {
    this.spec = tune(build)
    for (const tire of this.tires) tire.radius = wheelRadius(this.spec.shape)
    this.body = world.createRigidBody(
      R.RigidBodyDesc.dynamic().enabledRotations(false, true, false).setCanSleep(false).setCcdEnabled(true),
    )
    carBodies.add(this.body)
    world.createCollider(coachwork(this.spec),this.body)
    this.reset(p)
  }
  // Consumers of interpolated local poses must cut, even for a short tow.
  resetSerial = 0
  reset(p: Pose) {
    this.resetSerial++
    this.observing=false
    this.wallTouched = false
    this.wallApproach = this.wallIncoming = 0
    this.pairs.clear()
    this.pending.clear()
    this.lastHit=undefined
    this.turnSignal?.reset()
    this.nitroHeld = false
    this.slipstream = 0
    this.nitroLevel = 0 // A tow cuts thrust but never refills the reservoir or skips its cooldown.
    this.x = p.x
    this.z = p.z
    this.yaw = p.yaw
    this.y = ground(p.x, p.z) + pavementLift(p.x, p.z)
    this.body.setTranslation({ x: p.x, y: this.y + bodyDatum, z: p.z }, true)
    this.body.setRotation(rotation(p.yaw), true)
    this.alignHull()
    this.body.setLinvel(zero, true)
    this.body.setAngvel(zero, true)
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
    // The support model uses tangent slopes as vertical offsets per metre.
    // Initialise at rest on the road, even after towing onto a steep grade.
    const gx = ground(p.x + .5, p.z) - ground(p.x - .5,p.z)
    const gz = ground(p.x,p.z + .5) - ground(p.x,p.z - .5)
    this.pitch = -gx * Math.sin(p.yaw) - gz * Math.cos(p.yaw)
    this.roll = gx * Math.cos(p.yaw) - gz * Math.sin(p.yaw)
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
  before(input: Input, wet: number, laneKeeping = false, field?: readonly Car[]) {
    const car = this.spec,
      kg = car.kg,
      b = this.body
    const v = b.linvel(),
      w = b.angvel().y
    if (this.world instanceof CityContactWorld)
      this.world.noteDriver(this,this.x, this.y + bodyDatum, this.z, v.x, v.z)
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw)
    const speed = Math.abs(this.speed)
    // A drag driver selects a lane and cannot countersteer. Stabilise the
    // automatic rack even in Simulation, without changing the player's preset
    // or enabling assistance in any event with direct steering.
    const assist = this.mode === 'Arcade' ? 1 : laneKeeping || this.mode === 'Balanced' ? 0.55 : 0
    const cfg = chassis[car.shape],
      setup = character[car.shape]
    const [sx, sz] = dimensions[car.shape]
    const wheelbase = 2.68 * sz,
      offsetZ = (cfg.front - 0.5) * wheelbase
    // Short-wheelbase and quick-rack cars need a slightly more progressive
    // motorway key press. This does not change full lock or the parking rack.
    const axleResponse = cfg.steering * setup.tires.front / Math.sqrt(sz)
    const motorway = clamp((speed - 32) / 20)
    // Balance a short correction against the available grip and aerodynamic
    // axle load. A planted sports car needs less gain; heavy, low-downforce
    // cars need an earlier bite. Full lock and city turn-in stay untouched.
    const aeroLoad = cfg.aero * speed * speed / (kg * 9.81)
    const precision = clamp(axleResponse, 0.94, 1.19) *
      (1 + motorway * clamp(1.05 * (aeroLoad - 0.075) + 0.42 * (car.grip - 1.17), -0.09, 0.17))
    const trim = stepSlipstream(this, field, input, step)
    const drift = this.discipline === 'drift' && !laneKeeping ? driftHandling(this.speed, this.lateral, input, car.drive) : undefined
    const slideMode = drift?.active ?? 0
    // At 160+ km/h a narrow rack and an aggressively damped chassis could
    // aim the nose into the bend without enough lateral tyre authority to
    // follow it. Fade in the extra motorway range above 130 km/h. Parking,
    // drag lane keeping, deliberate slides and the drift discipline keep
    // their own calibration.
    const motorwayBand = this.discipline === 'road' && !laneKeeping && !input.hand
      ? clamp((this.speed - 36) / 14) : 0
    const fast = motorwayBand * motorwayBand * (3 - 2 * motorwayBand)
    const committed = clamp((Math.abs(input.steer) - 0.075) / 0.65)
    const fastTurn = fast * committed * clamp((0.23 - Math.abs(this.lateral) / Math.max(10, speed)) / 0.15)
    const rack = drift && slideMode > 0
      ? cfg.steering * drift.rackGeometry
      : cfg.steering * (1 + fast * (assist ? 0.58 : 0.34))
    this.steering = advanceRack(this.steering, (drift?.rackDemand ?? input.steer) + (laneKeeping ? 0 : trim), this.speed, rack, step, assist, precision * (1 - 0.22 * fast))
    const corner = streetCorner(this.speed, input.steer, this.lateral, assist, input.hand) * (1 - slideMode)
    const catchSlide = driftRecovery(this.speed,this.lateral,input.steer,assist,input.hand) * (1 - slideMode)
    const sweep =
      this.speed > 22 && assist && !input.hand
        ? sweepingCorner(
            this.speed,
            this.steering,
            rackLimit(speed, cfg.steering),
            this.lateral,
            assist,
            input.hand,
          ) * (1 - slideMode)
        : 0
    // In a committed assisted sweeper, give the rear axle enough lateral
    // capacity to follow the nose. Extra front grip alone rotates the body
    // into excessive slip while the trajectory continues almost straight.
    const arcade = clamp((assist - 0.55) / 0.45)
    const sweepFront = 1.25 - 0.2025 * arcade + 0.45 * fast
    const sweepRear = cfg.sweeperRear + 0.32 * (1 - arcade) + (car.drive === 'FWD' ? 0.7425 : 0.5175) * arcade + 0.52 * fast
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
      gradeZ = 0,
      inclineX = 0,
      inclineZ = 0
    // Sample both ends of each anti-roll bar before solving either side. No extra terrain samples.
    for (let i = 0; i < 4; i++) {
      const x = wheelSites[i][0] * sx,
        z = wheelSites[i][1] * sz,
        wx = this.x + cos * x + sin * z,
        wz = this.z - sin * x + cos * z
      const gx = this.gradientX[i] = ground(wx + .5, wz) - ground(wx - .5, wz)
      const gz = this.gradientZ[i] = ground(wx, wz + .5) - ground(wx, wz - .5)
      inclineX += gx * .25
      inclineZ += gz * .25
      const h =
        this.landing.tireSurface(
          i,
          this.x,
          this.z,
          this.yaw,
          car.shape,
          wx,
          wz,
        ) - this.y
      this.stroke[i] = h - this.roll * x + this.pitch * z - ((this.flats & (1 << i)) !== 0 ? 0.073 : 0)
    }
    // Solve all four loads before clutch engagement, so an unloading axle
    // cannot keep an AWD engine at cut-off while the other still has grip.
    let coupling = 0, drivenSpeed = 0
    for (let i = 0; i < 4; i++) {
      const [wx, wz] = wheelSites[i],
        x = wx * sx,
        z = wz * sz,
        arm = z - offsetZ
      const front = i < 2
      const share = (front ? cfg.front : 1 - cfg.front) * 0.5
      // Sample the broad slope separately from the small asphalt irregularities.
      const gradientX = this.gradientX[i]
      const gradientZ = this.gradientZ[i]
      const vertical = v.y + this.rv * x - this.pv * z
      const closing = gradientX * (v.x + w * (cos*z - sin*x)) + gradientZ * (v.z - w*(sin*z+cos*x)) - vertical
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
      gradeX -= gradientX * load
      gradeZ -= gradientZ * load
      this.axleSpeeds[i] = this.tires[i].speed
      if (car.drive === 'AWD' || (car.drive === 'FWD') === front) {
        const coupled = clamp(load / (kg * 9.81 * share * .3))
        drivenSpeed += this.axleSpeeds[i] * coupled
        coupling += coupled
      }
    }
    // With neither driven wheel loaded there is no grounded reference. Use
    // average hub speed so free revs still reach the limiter over a jump.
    if (coupling > 0) drivenSpeed /= coupling
    else for(let i=0;i<4;i++){
      if(car.drive==='AWD')drivenSpeed+=this.axleSpeeds[i]*.25
      else if((car.drive==='FWD')===(i<2))drivenSpeed+=this.axleSpeeds[i]*.5
    }
    const motor = this.gearbox.torque(step, car, this.build.mods.gearbox, this.speed, drivenSpeed, input)
    this.nitroHeld = !!input.nitro
    const rolling = this.speed >= nitroRules.minimumSpeed && !this.gearbox.manual && this.gear > 0
    const drive =
      motor *
      stepNitro(this, step, this.nitroHeld, rolling, input.gas > 0.55 && input.brake < 0.08 && !input.hand)
    const brake = this.gear > 0 ? input.brake : input.gas
    this.braking = brake > 0.05 || input.hand
    if (speed < 0.48 && Math.abs(this.lateral) < 0.5 && (!drive || this.braking)) gradeX = gradeZ = 0
    const weight = kg*9.81
    // The centre clutch retains the stock 46:54 split until one axle falls
    // below 55% of its resting load, then transfers torque to the other axle.
    const frontGrip = .46 * clamp((this.loads[0]+this.loads[1])/(weight*cfg.front*.55))
    const rearGrip = .54 * clamp((this.loads[2]+this.loads[3])/(weight*(1-cfg.front)*.55))
    const frontSplit = frontGrip+rearGrip>0?frontGrip/(frontGrip+rearGrip):.46
    const supported = heave + downforce
    // Do not multiply arcade grip again when a bump compresses all springs.
    // Leave margin for the longitudinal force at steering lock and yaw assist.
    const lateralCap = assist ? (2.02 + .28*arcade + .38*fastTurn) * weight / Math.max(weight,supported) : Infinity
    for (let i=0;i<4;i++) {
      const [wx,wz]=wheelSites[i], x=wx*sx,z=wz*sz,arm=z-offsetZ
      const front = i<2
      const share = (front ? cfg.front : 1 - cfg.front) * 0.5
      const p = offset(this, x, z)
      const flat = (this.flats & (1 << i)) !== 0
      const load = this.loads[i]
      const tire = this.tires[i]
      const steer = (tire.steer = front ? ackermann(this.steering, x, wheelbase) : 0)
      const c = Math.cos(steer),
        s = Math.sin(steer)
      const vx = this.lateral + w * arm,
        vz = this.speed - w * x
      const along = c * vz + s * vx,
        side = c * vx - s * vz
      const diff = this.build.mods.diff
      const powered = splitTorque(car.drive, front, diff, this.axleSpeeds[i ^ 1] - this.axleSpeeds[i], drive, frontSplit)
      const rearLock = !front && input.hand
      const bias = clamp(cfg.front + 0.14, 0.59, 0.7)
      const stopping = brake * car.brake * kg * (front ? bias : 1 - bias) * 0.5 + (rearLock ? kg * 5 : 0)
      const reference = kg * 9.81 * share
      const moisture = localWet(p.x, p.z, wet)
      const surfaceGrip = this.landing.grip[i] * (1 - waterSensitivity * moisture)
      const mu = tireGrip * surfaceGrip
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
        assist * (1 - 0.55 * slideMode),
        cfg.inertia,
        setup.tires.slideLoss,
        (1 + corner * (front ? 0.65 : 0.56) + (sweep * (front ? sweepFront : sweepRear) + (front ? 0 : .48 * catchSlide)) * surfaceGrip) * (drift ? (front ? drift.frontScale : drift.rearScale) : 1),
        assist ? load * lateralCap * surfaceGrip : Infinity,
        // Spend the extra longitudinal reserve only under the service pedal,
        // not on launch, an unloaded/flat wheel or a handbrake slide.
        !input.hand && !flat && stopping > Math.abs(powered)
          ? 1 + (serviceBrakeGain - 1) * brake * (1 - Math.abs(powered) / stopping)
          : 1,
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
    // Progressive anti-roll support limits sprung load transfer before the
    // inside tyres lift. The wheel forces and their yaw moment are unchanged.
    const rollBudget = weight * .83 * sx * .72
    const transfer = assist ? rollBudget * Math.tanh(totalX * cg / rollBudget) : totalX * cg
    this.rv += ((rollT + transfer) / (kg * 0.65 * sx * sx)) * step
    const supportPitch = -(sin * inclineX + cos * inclineZ)
    const supportRoll = cos * inclineX - sin * inclineZ
    // Stops bound dynamic lean relative to the support plane. In flight
    // preserve angular momentum independently of the terrain underneath.
    this.pitch = clamp(this.pitch + this.pv * step, -.48,.48)
    this.roll = clamp(this.roll + this.rv * step, -.44,.44)
    if (supported > weight * .05) {
      this.pitch = clamp(this.pitch, supportPitch-.21, supportPitch+.21)
      this.roll = clamp(this.roll, supportRoll-.17,supportRoll+.17)
    }
    const contact = clamp(supported / weight)
    const air = car.drag * speed * speed
    const saving = Math.min(air * 0.42, kg * 0.36) * this.slipstream * contact * input.gas
    const drag = air - saving + contact * kg * (drive ? 0.105 : 0.39)
    const resist = clamp(this.speed * 10, -1, 1) * drag
    // The gentler Balanced rack otherwise yaws ahead of its path after a
    // short motorway correction. Catch incipient sideslip only, not a drift,
    // a handbrake turn, the parking rack or an airborne chassis. Arcade
    // already has a stronger rear sweep reserve. Manual Simulation has no assist.
    const sideSpeed = Math.abs(this.lateral)
    const highway = assist && !arcade && !input.hand && this.speed > 32
      ? clamp((speed - 32) / 20) * clamp((sideSpeed - 1.15) / 1.2) *
        (1 - clamp((sideSpeed / speed - 0.14) / 0.09))
      : 0
    const direction = Math.sign(this.lateral)
    const correction = Math.min(sideSpeed * (0.9 + 2.5 * highway), 4 + 3 * highway) * kg * assist * contact
    // Spend only the lateral budget not already used by the four tyres.
    // It never subtracts their force, nor reserves a guaranteed floor for
    // an assist in a fully loaded corner.
    const availableSide = Math.max(0, weight * (2.24 + 0.29 * arcade) + direction * totalX)
    const stabilize = input.hand ? 0 : direction * Math.min(correction, availableSide) * (1 - slideMode)
    const arrestYaw = w * this.lateral < 0
      ? 2.5 * Math.sqrt(assist) * highway * clamp((sideSpeed - 0.55) / 2) * (1 - 0.62 * fastTurn) + 6 * catchSlide
      : 0
    b.applyImpulse(
      {
        x: (gradeX - resist * sin - stabilize * cos) * step,
        y: heave * step,
        z: (gradeZ - resist * cos + stabilize * sin) * step,
      },
      true,
    )
    if (drift && slideMode > 0 && contact > 0.05) {
      // A bounded yaw moment assists the attitude WITHOUT moving the car or
      // replacing its velocity. Derive the path's turn from tyre force so the
      // nose can lead the velocity through a curve rather than spin past it.
      const pathRate = ((totalX - stabilize) * this.speed - (totalZ - resist) * this.lateral) /
        (kg * Math.max(25, this.speed ** 2 + this.lateral ** 2))
      const target = pathRate + 5.6 * (drift.slip - drift.wanted)
      const adjustment = clamp((target - b.angvel().y) * 10, -6.6, 6.6)
      b.applyTorqueImpulse({ x: 0, y: adjustment * b.principalInertia().y * contact * slideMode * step, z: 0 }, true)
    }
    b.setAngularDamping(
      contact *
        (rackYawDamping(speed, input.steer, this.lateral, assist, input.hand) + arrestYaw) *
        (1 - 0.42 * corner) *
        (1 - (0.39 - 0.0585 * arcade) * sweep) * (1 - 0.27 * fastTurn) * (drift?.damping ?? 1),
    )
    this.slip += (clamp(slip) - this.slip) * 0.12
    this.beginContacts(input, inclineX, inclineZ)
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
  private readonly hull = new RoadHull()
  private readonly pairs = new Map<string, { at: number; nx: number; ny: number; nz: number }>()
  private clock = 0
  private contactVX = 0
  private contactVZ = 0
  private contactYawRate = 0
  private contactVY = 0
  // Aggregate the wall contact over the whole controller tick, even when a
  // car-to-car CCD subdivision exposes the same fixed boundary repeatedly.
  private wallTouched = false
  private wallApproach = 0
  private wallIncoming = 0
  private supportDX = 0
  private supportDZ = 0
  private roadNearby = false
  private observing = false
  private exitSteer = 0
  private readonly pending = new Map<string, Contact>()
  hitSerial = 0
  hitPeak = 0
  lastHit?: HitEvent
  // Presentation reads the same tyre footprints and live manifold as the solver.
  get looseSurface() {
    let loose = 0, total = 0
    for (let i = 0; i < 4; i++) {
      const grip = this.landing.grip[i]
      if (!grip) continue
      loose += this.loads[i] * clamp((0.92 - grip) / 0.135)
      total += this.loads[i]
    }
    return total > 0 ? loose / total : 0
  }
  // Client reconciliation consumes this exact resolved tick, not the
  // audiovisual hit episode (which may outlive contact by several frames).
  get wallRubbing() {
    return this.wallTouched && Math.hypot(this.prevX, this.prevZ) > 2
  }
  get scraping() {
    const h = this.lastHit
    return !!h?.scrape && h.serial === this.hitSerial && this.clock - (this.pairs.get(h.pair)?.at ?? -Infinity) <= 4
  }
  alignHull() {
    this.hull.align(this.body.collider(0), this)
  }
  private beginContacts(input: Input, gx: number, gz: number) {
    this.clock++
    for (const [key, episode] of this.pairs) if (this.clock - episode.at > 12) this.pairs.delete(key)
    this.pending.clear()
    this.wallTouched = false
    this.wallApproach = 0
    const v = this.body.linvel()
    this.wallIncoming = Math.hypot(v.x, v.z)
    this.contactVX = v.x
    this.contactVZ = v.z
    this.contactYawRate = this.body.angvel().y
    this.contactVY = v.y
    this.supportDX = gx
    this.supportDZ = gz
    this.roadNearby = this.loads.some((load) => load > 0) || this.y - ground(this.x, this.z) < 0.25
    this.exitSteer =
      this.mode !== 'Simulation' &&
      input.gas > 0.5 &&
      !input.hand &&
      !input.brake &&
      Math.abs(input.steer) > 0.5 &&
      this.groundSpeed < 2
        ? input.steer
        : 0
    this.observing = true
    // Reuse the four wheel stations' sampled road plane. In true flight
    // retain the launch orientation instead of following terrain below.
    if (this.roadNearby) this.hull.align(this.body.collider(0), this, gx, gz)
  }
  // Read impulses from actual manifolds. Drive, ABS, landing and network
  // reconciliation cannot manufacture a bumper event by changing speed.
  captureContact() {
    if (!this.observing) return
    const body = this.body,
      v = body.linvel(),
      incomingX = this.contactVX,
      incomingZ = this.contactVZ,
      dx = v.x - incomingX,
      dz = v.z - incomingZ
    const previousYaw = this.contactYawRate,
      dy = v.y - this.contactVY
    this.contactVY = v.y
    this.contactYawRate = body.angvel().y
    this.contactVX = v.x
    this.contactVZ = v.z
    const dv = Math.hypot(dx, dz)
    // A persistent scrape often changes linear speed by less than the hit
    // reporting threshold. Inspect real manifolds while moving; the damage
    // episode logic below retains its old thresholds.
    if (dv < 0.15 && Math.abs(dy) < 1.65 && !this.exitSteer && !this.pairs.size &&
        Math.hypot(v.x, v.z) < 2) return
    const own = body.collider(0)
    let wall = false,
      central = 1,
      slopeBumper = false
    this.world.contactPairsWith(own, (other) => {
      const otherBody = other.parent(),
        fixed = !otherBody || otherBody.isFixed(),
        id = String(other.handle)
      let recovered = false
      this.world.contactPair(own, other, (m, flipped) => {
        if (!m.numContacts()) return
        const n = m.normal(),
          sign = flipped ? 1 : -1,
          nx = n.x * sign,
          nz = n.z * sign
        const vertical = Math.abs(n.y) > 0.7, ny = vertical ? n.y * sign : 0
        // Springs/landing control the road support and cannot emit a hit.
        // An actual second vehicle under/over this one is a different case.
        if (vertical && (!otherBody || !carBodies.has(otherBody))) return
        // City walls and race barriers are body-less fixed meshes.
        // Sidewalk fixtures (columns/posts), curb support and other cars are
        // not a continuous friction surface. Ignore speculative neighbours.
        if (!otherBody && this.world instanceof CityContactWorld &&
            !this.world.sidewalkFixtures.has(other.handle) && Math.abs(n.y) < 0.5) {
          const approach = Math.max(0, -nx * incomingX - nz * incomingZ)
          const normalDelta = nx * dx + nz * dz
          for (let i = 0; i < m.numContacts(); i++) {
            const gap = m.contactDist(i)
            if (gap > 0.006 && (gap >= 0.025 || (normalDelta <= 0.002 && m.contactImpulse(i) <= 0))) continue
            this.wallTouched = true
            this.wallApproach = Math.max(this.wallApproach, approach)
            break
          }
        }
        const episode = this.pairs.get(id)
        // Continued physical contact keeps its original episode even when its
        // weak scrape impulses fall below the damage threshold for many ticks.
        if (episode && episode.nx * nx + episode.ny * ny + episode.nz * nz > 0.55) {
          for (let i = 0; i < m.numContacts(); i++)
            if (m.contactDist(i) < 0.025) {
              episode.at = this.clock
              break
            }
        }
        wall ||= fixed
        if (otherBody && !fixed && !vertical && dv > 1) {
          if (
            this.roadNearby &&
            dv > 6 &&
            Math.abs(this.supportDX) + Math.abs(this.supportDZ) > 0.1 &&
            Math.abs(n.y - this.supportDX * n.x - this.supportDZ * n.z) < 0.12
          )
            slopeBumper = true
          const a = body.translation(),
            b = otherBody.translation(),
            q = otherBody.rotation()
          const s = Math.sin(this.yaw),
            c = Math.cos(this.yaw)
          const theirYaw = 2 * Math.atan2(q.y, q.w)
          const off = Math.abs((b.x - a.x) * c - (b.z - a.z) * s)
          // Two almost coaxial bumpers should exchange linear momentum.
          // A finite solver manifold can choose one edge of the flat nose
          // first, generating yaw even for an exactly centred approach.
          if (
            Math.abs(Math.cos(theirYaw - this.yaw)) > 0.985 &&
            Math.abs(nx * s + nz * c) > 0.94 &&
            off < 0.36
          )
            central = Math.min(central, 0.035 + 0.965 * clamp(off / 0.36))
        }
        // A grounded driver holding throttle and steering into a blind
        // wall may pivot out along its tangent; never move the position.
        if (fixed && this.exitSteer && nx * Math.sin(this.yaw) + nz * Math.cos(this.yaw) < -0.65) {
          const turn = this.exitSteer
          const push = (this.mode === 'Arcade' ? 9.2 : 7.9) * step * this.spec.kg
          body.applyImpulse(
            { x: (-nz * turn + 0.42 * nx) * push, y: 0, z: (nx * turn + 0.42 * nz) * push },
            true,
          )
          body.applyTorqueImpulse({ x: 0, y: turn * push * 1.32, z: 0 }, true)
          this.exitSteer = 0
        }
        if (vertical ? Math.abs(dy) < 0.6 : dv < 0.15) return
        let force = 0
        for (let i = 0; i < m.numContacts(); i++) force += m.contactImpulse(i)
        let x = 0,
          z = 0
        if (force > 0 && m.numSolverContacts()) {
          for (let i = 0; i < m.numSolverContacts(); i++) {
            const p = m.solverContactPoint(i)!
            x += p.x
            z += p.z
          }
          x /= m.numSolverContacts()
          z /= m.numSolverContacts()
        } else {
          // CCD can leave a geometric manifold after its solver contacts
          // have been discarded. Project only this solver step's velocity
          // change onto its actual normal, once per collider (mesh seams).
          const normalDelta = nx * dx + ny * dy + nz * dz
          if (recovered || normalDelta <= 0) return
          recovered = true
          force = normalDelta * this.spec.kg
          const pos = own.translation(),
            q = own.rotation()
          for (let i = 0; i < m.numContacts(); i++) {
            const r = (flipped ? m.localContactPoint2(i) : m.localContactPoint1(i))!
            const tx = 2 * (q.y * r.z - q.z * r.y),
              ty = 2 * (q.z * r.x - q.x * r.z),
              tz = 2 * (q.x * r.y - q.y * r.x)
            x += r.x + q.w * tx + q.y * tz - q.z * ty
            z += r.z + q.w * tz + q.x * ty - q.y * tx
          }
          x = pos.x + x / m.numContacts()
          z = pos.z + z / m.numContacts()
        }
        const delta = force / this.spec.kg
        const existing = this.pending.get(id)
        if (existing) {
          const part = delta / (existing.dv + delta)
          existing.x += (x - existing.x) * part
          existing.z += (z - existing.z) * part
          existing.dv += delta
        } else {
          const speed = Math.hypot(this.prevX, this.prevZ)
          const scrape = fixed && speed > 5 && Math.abs(nx * this.prevX + nz * this.prevZ) < speed * 0.33
          this.pending.set(id, { pair: id, x, z, nx, ny, nz, dv: delta, scrape })
        }
      })
    })
    if (slopeBumper && this.pending.size) {
      // A road-tangent bumper impulse should not add energy perpendicular
      // to the incline. Trim only the solver's excess heave this microstep,
      // preserving spring/landing velocity, genuine airborne contacts and
      // all exchanged horizontal momentum. Do not pin position to terrain.
      const excess = dy - this.supportDX * dx - this.supportDZ * dz
      const corrected = v.y - (excess - clamp(excess, -0.22, 0.22))
      if (Math.abs(corrected - v.y) > 0.005) {
        body.setLinvel({ x: v.x, y: corrected, z: v.z }, true)
        this.contactVY = corrected
      }
    }
    if (dv > 1 && this.pending.size) {
      // Bleed extreme solver yaw without replacing linear momentum.
      const w = previousYaw + (body.angvel().y - previousYaw) * central,
        limit = wall ? 3.2 : 2.85
      const capped =
        Math.abs(w) <= 1.4
          ? w
          : Math.sign(w) * (1.4 + (limit - 1.4) * Math.tanh((Math.abs(w) - 1.4) / (limit - 1.4)))
      if (capped !== this.contactYawRate) body.setAngvel({ x: 0, y: capped, z: 0 }, true)
      this.contactYawRate = capped
    }
  }
  recordHit(pair: string, x: number, z: number, nx: number, nz: number, dv: number, scrape = false, ny = 0) {
    if (!(dv > (Math.abs(ny) > .7 ? 3 : 1.65))) return
    const prior = this.pairs.get(pair)
    // Adjacent perpendicular faces of the single city trimesh are distinct
    // impacts; repeated microsteps of a single face are not.
    if (prior && prior.nx * nx + prior.ny * ny + prior.nz * nz > 0.55) {
      prior.at = this.clock
      return
    }
    this.pairs.set(pair, { at: this.clock, nx, ny, nz })
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw)
    const along = (x - this.x) * s + (z - this.z) * c,
      side = (x - this.x) * c - (z - this.z) * s
    const { width, front, rear } = hullSize(this.spec.shape)
    const nose = Math.abs(along) / (along > 0 ? front : rear) + 0.45 * Math.abs(nx * s + nz * c)
    const door = Math.abs(side) / width + 0.45 * Math.abs(nx * c - nz * s)
    const zone = nose > door ? (along >= 0 ? 0 : 1) : side < 0 ? 2 : 3
    this.collision = Math.max(this.collision, dv)
    this.hitPeak = clamp(dv / (scrape ? 22 : 9))
    this.impact = Math.max(this.impact, this.hitPeak)
    const vertical = Math.abs(ny) > 0.7
    if (vertical) {
      // Save/wire compatibility: four legacy panels share only the part of a
      // roof/floor blow near them. No mount/tow/teleport changes wear.
      const f = clamp(.5 + .5*along/(along>0?front:rear)), r = clamp(.5 + .5*side/width)
      const weights=[f,1-f,1-r,r]
      for(let i=0;i<4;i++)this.build.wear[i]=clamp(this.build.wear[i]+.012*dv*weights[i])
    } else this.build.wear[zone] = clamp(this.build.wear[zone] + dv * (scrape ? 0.007 : 0.034))
    this.lastHit = {
      pair,
      kind: vertical ? 'vertical' : scrape ? 'scrape' : 'bumper',
      ny,
      x,
      z,
      nx,
      nz,
      dv,
      scrape,
      serial: ++this.hitSerial,
      zone,
      impulse: dv * this.spec.kg,
    }
  }
  after() {
    this.captureContact()
    if (this.observing && this.world instanceof CityContactWorld) {
      const p = this.body.translation()
      const hit = crossedWall(this, p)
      if (hit) {
        // Keep the previous horizontal position and preserve tangent speed.
        const dx = hit.b.x - hit.a.x,
          dz = hit.b.z - hit.a.z
        const v = this.body.linvel()
        const t = (v.x * dx + v.z * dz) / (dx * dx + dz * dz)
        this.body.setTranslation({ x: this.x, y: p.y, z: this.z }, true)
        this.body.setLinvel({ x: dx * t, y: v.y, z: dz * t }, true)
        this.wallTouched = true
        this.wallApproach = Math.max(this.wallApproach, Math.abs(v.x * dz - v.z * dx) / Math.hypot(dx, dz))
      }
    }
    if (this.observing && this.wallTouched) {
      // The solver resolves the normal impulse/restitution first. A
      // stationary wall cannot donate horizontal energy, and scraping a
      // wall under throttle must cost speed instead of acting as a guide
      // rail. Limit the remaining planar kinetic speed once per 100 Hz
      // tick, preserving the resolved direction and vertical response.
      const v = this.body.linvel()
      const speed = Math.hypot(v.x, v.z)
      const entry = Math.hypot(this.prevX, this.prevZ)
      // Fade scraping drag at crawling speed to leave the existing
      // reverse/pivot-out recovery available after a head-on stop.
      const rubbing = clamp((entry - 2) / 5)
      if (rubbing > 0 && speed > 0.001) {
        const drag = rubbing * (3.0 + 0.08 * entry) * step
        const blow = rubbing * 0.25 * Math.max(0, this.wallApproach - 0.8)
        const limit = Math.max(0, Math.min(entry, this.wallIncoming) - drag - blow)
        if (speed > limit) {
          const f = limit / speed
          this.body.setLinvel({ x: v.x * f, y: v.y, z: v.z * f }, true)
        }
      }
    }
    this.observing=false
    const v = this.body.linvel()
    this.acceptSupport(v)
    const cos = Math.cos(this.yaw),
      sin = Math.sin(this.yaw)
    const dx = v.x - this.prevX,
      dz = v.z - this.prevZ
    // The camera and g-meter should feel actual acceleration, not the
    // change in longitudinal speed caused solely by rotating into a slide.
    this.accel += 0.1 * (clamp((dx * sin + dz * cos) / step, -18, 18) - this.accel)
    this.speed = sin * v.x + cos * v.z
    this.lateral = v.x * cos - v.z * sin
    this.impact = Math.max(this.impact - step * 2.6, 0)
    this.collision=0
    for(const h of this.pending.values())this.recordHit(h.pair,h.x,h.z,h.nx,h.nz,h.dv,h.scrape,h.ny)
    this.pending.clear()
  }
}
