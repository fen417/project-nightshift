import type { Car, Input } from './physics'
import { revScale } from './vehicle/character'
import type { Event } from './race'
import type { ModeState } from './network'
import { angle, clamp } from './roads'
import { boxContact, resolveContact } from './police/contact'

export const convoy = {
  compact: { speed: 12.5, length: 4.13, width: 1.73 },
  sedan: { speed: 11.2, length: 4.64, width: 1.9 },
  suv: { speed: 9.8, length: 4.68, width: 2.02 },
  sweeper: { speed: 9.2, length: 5.5, width: 2.4 },
  hauler: { speed: 7, length: 9.4, width: 2.55 },
}
export type Carrier = keyof typeof convoy
export type Closure = { at: number; lanes: number[] } & (
  { vehicle?: undefined } |
  { vehicle: Carrier; other?: Carrier; meet: number; travel: number }
)

// Only race time drives an oncoming vehicle. It approaches at cruising speed
// near the encounter and eases off at either end without ever reversing,
// respawning, or crossing the previous row. Replays and peers need no extra state.
export function obstruction(q: Closure, time: number) {
  if (!q.vehicle) return q.at
  const half = q.travel / 2
  const d = (time - q.meet) * convoy[q.vehicle].speed
  return q.at - half * (1 + d / Math.hypot(half, d))
}
const stagger = (q: Closure, lane: number) => q.vehicle && lane !== q.lanes[0] ? 4 : 0
export const carrierAt = (q: Closure, lane: number) =>
  q.vehicle && (lane === q.lanes[0] ? q.vehicle : q.other ?? q.vehicle)
export const obstaclePose = (event: Event, q: Closure, lane: number, time: number) =>
  event.route!.at(event.start + obstruction(q, time) + stagger(q, lane), strip[lane])
const depth = (kind?: Carrier) => kind ? 2.2 + convoy[kind].length / 2 : 2.7
const rear = (q: Closure) => {
  const lane = q.lanes[q.lanes.length - 1]
  return stagger(q, lane) + depth(carrierAt(q, lane))
}
export const remaining = (q: Closure, progress: number, time: number) =>
  obstruction(q, time) - progress - depth(q.vehicle)
// Numbered left to right in the direction of travel.
export const strip = [-6, -2, 2, 6]
export const launchWindow = [3850, 5520] as const
export const shiftWindow = [6240, 7130] as const
export const dragRpm = (car: Car) => car.rpm / revScale(car.spec.shape)
export const inWindow = (rpm: number, w: readonly number[]) => rpm >= w[0] && rpm <= w[1]
export const gridLane = [2, 0, 3, 1]
const feedbacks = ['Идеальный старт','Пробуксовка','Слабый старт','Идеально','Рано','Поздно','Понижение','Перекрут'] as const
type Feedback = (typeof feedbacks)[number]
const failures = ['engine','barrier','traffic'] as const
// The steering buttons request a lane, not a steering angle. Budget enough
// tyre grip for that lane change even in a bend. Work backwards once per
// strip so a tight turn cannot demand an instantaneous loss of speed.
// Both prediction and the host derive this from the same road stations.
const cornerSpeeds = new WeakMap<Event, Float32Array>()
const stride = 5
function speedProfile(event: Event) {
  const cached = cornerSpeeds.get(event)
  if (cached) return cached
  const road = event.route!
  const profile = new Float32Array(Math.ceil(event.length / stride) + 1)
  let next = Infinity
  for (let i = profile.length - 1; i >= 0; i--) {
    const s = event.start + i * stride
    const bend = Math.abs(angle(road.at(s + 16).yaw - road.at(s - 16).yaw)) / 32
    next = Math.min(7.8 / bend, next + 2 * 6.5 * stride)
    profile[i] = Math.sqrt(next)
  }
  cornerSpeeds.set(event, profile)
  return profile
}

export class Drag {
  lights = 0
  lane = gridLane[0]
  perfect = 0
  shifts = 0
  heat = 0
  feedback?: Feedback
  messageTime = 0
  failure?: 'engine' | 'barrier' | 'traffic'
  launch = false
  private penalty = 0
  private lastShift = 0
  private lastTurn = 0
  private index = 0
  private staged = false
  constructor(private event: Event) {}
  get closure() {
    return this.event.closures?.[this.index]
  }
  get following() {
    return this.event.closures?.[this.index + 1]
  }
  snapshot(): Partial<ModeState> {
    return {lane:this.lane,heat:this.heat,closure:this.index,
      feedback:this.feedback ? feedbacks.indexOf(this.feedback)+1 : 0,
      message:this.messageTime,failure:this.failure ? failures.indexOf(this.failure)+1 : 0,
      launch:+this.launch,perfect:this.perfect,shifts:this.shifts,penalty:this.penalty,
      lastShift:this.lastShift,lastTurn:this.lastTurn,staged:+this.staged}
  }
  receive(s: ModeState) {
    this.lane=s.lane;this.heat=s.heat;this.index=s.closure
    this.feedback=feedbacks[s.feedback-1];this.messageTime=s.message
    this.failure=failures[s.failure-1];this.launch=!!s.launch
    this.perfect=s.perfect;this.shifts=s.shifts;this.penalty=s.penalty
    this.lastShift=s.lastShift;this.lastTurn=s.lastTurn;this.staged=!!s.staged
  }
  private tell(message: Feedback) {
    this.messageTime = 1
    this.feedback = message
  }
  stage(car: Car, gas: number, dt: number) {
    // Free revs with the clutch open. No movement before the lights.
    const scale = revScale(car.spec.shape)
    car.rpm = clamp(car.rpm + dt * scale * (gas * 5550 - (1 - gas) * 3400), 900, 7510 * scale)
    car.gearbox.limiter = dragRpm(car) >= 7500
  }
  recover(progress: number, time = 0) {
    this.index = 0
    while (this.closure && obstruction(this.closure, time) + rear(this.closure) < progress) this.index++
    this.penalty = 0
    this.messageTime = 0
    this.lastShift = this.lastTurn = 0
    this.staged = true
  }
  control(car: Car, input: Input, dt: number): Input {
    const box = car.gearbox,
      ratios = car.spec.gears
    box.manual = true
    const rpm = dragRpm(car)
    if (!this.staged) {
      this.staged = true
      this.launch = inWindow(rpm, launchWindow)
      this.penalty = this.launch ? 0 : rpm > launchWindow[1] ? 0.93 : 0.58
      this.tell(this.launch ? 'Идеальный старт' : rpm > launchWindow[1] ? 'Пробуксовка' : 'Слабый старт')
    }
    this.messageTime = Math.max(0, this.messageTime - dt)
    const shift = input.shift ?? 0
    if (shift && shift !== this.lastShift && box.shifting <= 0) {
      if (shift > 0 && car.gear < ratios.length) {
        const perfect = inWindow(rpm, shiftWindow)
        this.shifts++
        if (perfect) this.perfect++
        this.tell(perfect ? 'Идеально' : rpm < shiftWindow[0] ? 'Рано' : 'Поздно')
        this.penalty = perfect ? 0 : 0.41
        box.change(1, perfect ? 0.082 : 0.24, car.build.mods.gearbox)
      } else if (shift < 0 && car.gear > 1) {
        const nextRpm = Math.abs(car.speed) * 112 * ratios[car.gear - 2]
        if (nextRpm > 7470 * revScale(car.spec.shape)) {
          this.heat = clamp(this.heat + 0.36)
          this.tell('Перекрут')
        } else {
          box.change(-1, 0.17, car.build.mods.gearbox)
          this.tell('Понижение')
        }
      }
    }
    this.lastShift = shift
    // A held button selects one lane. Recentre the stick to request another.
    const turn = Math.abs(input.steer) > 0.32 ? Math.sign(input.steer) : 0
    if (turn && turn !== this.lastTurn) this.lane = clamp(this.lane + turn, 0, strip.length - 1)
    this.lastTurn = turn
    const road = this.event.route!
    const speed = Math.abs(car.speed)
    const s = road.nearest(car).s
    const point = road.at(s + clamp(6 + speed * 0.49, 8, 42), strip[this.lane])
    const aim = angle(Math.atan2(point.x - car.x, point.z - car.z) - car.yaw)
    // Unwind the wheel while the chassis is still rotating into the new lane.
    const slip = Math.atan2(car.lateral, Math.max(9, speed))
    const steer = clamp(
      (aim - 0.24 * slip - 0.19 * car.body.angvel().y) * (1.21 + speed * speed * 0.0032),
      -1,
      1,
    )
    let gas = input.gas, brake = input.brake
    if (this.event.networkEdition || this.event.dragCourse === 'embankment' || this.event.dragCourse === 'ridge') {
      const profile = speedProfile(this.event)
      const desired = profile[clamp(Math.floor((s - this.event.start) / stride), 0, profile.length - 1)]
      gas *= clamp((desired - car.groundSpeed + 2.5) / 7)
      brake = Math.max(brake, clamp((car.groundSpeed - desired) / 7))
    }
    const limiter =
      car.gear < ratios.length &&
      box.shifting <= 0 &&
      gas > 0.5 &&
      Math.max(car.rpm, speed * 112 * ratios[car.gear - 1]) >= 7380 * revScale(car.spec.shape)
    if (this.heat < 1) this.heat = clamp(this.heat + dt * (limiter ? 0.72 : -0.19))
    if (this.heat >= 1) this.failure = 'engine'
    this.penalty = Math.max(0, this.penalty - dt)
    return { gas: gas * (this.penalty > 0 ? 0.57 : 1), brake, hand: false, steer }
  }
  // Use the actual tyre line, not the button or the requested lane. A last
  // moment input still has to move the vehicle clear of the barricade.
  check(progress: number, lateral: number, time = 0, car?: Car) {
    const q = this.closure
    if (!q) return
    const delta = obstruction(q, time) - progress
    const margin = car ? 1.5 : 0
    if (delta > depth(q.vehicle) + margin) return
    if (delta < -rear(q) - margin) {
      this.index++
      return
    }
    for (const lane of q.lanes) {
      const kind = carrierAt(q, lane)
      const vehicle = kind && convoy[kind]
      if (car) {
        const p = obstaclePose(this.event, q, lane, time)
        const hit = vehicle ? boxContact(car, p, vehicle.width / 2, vehicle.length / 2, 2.6)
          : boxContact(car, p, 1.66, 0.21, 1.06)
        if (!hit) continue
        resolveContact(car, hit, vehicle ? 5200 : 240, 'drag:' + this.index)
      } else {
        const clearance = vehicle ? 1.02 + vehicle.width / 2 : 2.42
        if (Math.abs(delta + stagger(q, lane)) > depth(kind) || Math.abs(lateral - strip[lane]) >= clearance)
          continue
      }
      this.failure = vehicle ? 'traffic' : 'barrier'
      return
    }
  }
  drive(
    car: Car,
    progress: number,
    time: number,
    index: number,
    pace: number,
    blocked?: (lane: number) => boolean,
  ): Input {
    const q = this.closure
    let steer = 0
    let yieldLane = false
    const approach = car.speed + (q?.vehicle ? convoy[q.vehicle].speed : 0)
    if (
      q &&
      obstruction(q, time) - progress < Math.max(118, approach * 3.55) &&
      q.lanes.includes(this.lane)
    ) {
      const options = strip.map((_, i) => i).filter((i) => !q.lanes.includes(i))
      const next = this.following?.lanes
      options.sort((a, b) =>
        Math.abs(a - this.lane) - Math.abs(b - this.lane) ||
        Number(next?.includes(a) ?? false) - Number(next?.includes(b) ?? false) ||
        (index % 2 ? a - b : b - a))
      const escape = options.find((i) => !blocked?.(i) && !blocked?.(this.lane + Math.sign(i - this.lane)))
      if (escape === undefined) yieldLane = true
      else if (!this.lastTurn) steer = Math.sign(escape - this.lane)
    }
    const rpm = shiftWindow[0] + (shiftWindow[1] - shiftWindow[0]) * ([0.56, 0.22, 0.8][index] ?? 0.46)
    const shift = dragRpm(car) >= rpm && car.gear < car.spec.gears.length ? 1 : 0
    return {
      gas: !yieldLane && time >= 0.09 * (index === 3 ? 0 : index + 1) ? clamp(pace) : 0,
      brake: yieldLane && car.speed > 5 ? 0.66 : 0,
      hand: false,
      steer,
      shift,
    }
  }
}
