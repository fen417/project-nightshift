import type { Car, Input } from './physics'
import type { Event } from './race'
import type { ModeState } from './network'
import { angle, clamp } from './roads'
import { boxContact, resolveContact } from './police/contact'

export const convoy = {
  sweeper: { speed: 9.2, travel: 225, length: 5.5, width: 2.4 },
  hauler: { speed: 7, travel: 125, length: 9.4, width: 2.55 },
}
export type Carrier = keyof typeof convoy
export type Closure = { at: number; lanes: number[]; vehicle?: Carrier }

// The convoy is oncoming. Every driver, the HUD and the replay sample
// this same path, including a two second deceleration at the stop line.
export function obstruction(q: Closure, time: number) {
  if (!q.vehicle) return q.at
  const { travel, speed } = convoy[q.vehicle]
  const braking = travel / speed - 1
  if (time <= braking) return q.at - time * speed
  const left = Math.max(0, braking + 2 - time)
  return q.at - travel + (speed * left * left) / 4
}
const depth = (q: Closure) => (q.vehicle ? 2.2 + convoy[q.vehicle].length / 2 : 2.7)
export const remaining = (q: Closure, progress: number, time: number) =>
  obstruction(q, time) - progress - depth(q)
// Numbered left to right in the direction of travel.
export const strip = [-6, -2, 2, 6]
export const launchWindow = [3850, 5520] as const
export const shiftWindow = [6240, 7130] as const
export const inWindow = (rpm: number, w: readonly number[]) => rpm >= w[0] && rpm <= w[1]
export const gridLane = [2, 0, 3, 1]
const feedbacks = ['Идеальный старт','Пробуксовка','Слабый старт','Идеально','Рано','Поздно','Понижение','Перекрут'] as const
type Feedback = (typeof feedbacks)[number]
const failures = ['engine','barrier','traffic'] as const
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
    car.rpm = clamp(car.rpm + dt * (gas * 5550 - (1 - gas) * 3400), 900, 7510)
    car.gearbox.limiter = car.rpm >= 7500
  }
  recover(progress: number, time = 0) {
    this.index = 0
    while (this.closure && obstruction(this.closure, time) + depth(this.closure) < progress) this.index++
    this.penalty = 0
    this.messageTime = 0
    this.lastShift = this.lastTurn = 0
    this.staged = true
  }
  control(car: Car, input: Input, dt: number): Input {
    const box = car.gearbox,
      ratios = car.spec.gears
    box.manual = true
    if (!this.staged) {
      this.staged = true
      this.launch = inWindow(car.rpm, launchWindow)
      this.penalty = this.launch ? 0 : car.rpm > launchWindow[1] ? 0.93 : 0.58
      this.tell(this.launch ? 'Идеальный старт' : car.rpm > launchWindow[1] ? 'Пробуксовка' : 'Слабый старт')
    }
    this.messageTime = Math.max(0, this.messageTime - dt)
    const shift = input.shift ?? 0
    if (shift && shift !== this.lastShift && box.shifting <= 0) {
      if (shift > 0 && car.gear < ratios.length) {
        const perfect = inWindow(car.rpm, shiftWindow)
        this.shifts++
        if (perfect) this.perfect++
        this.tell(perfect ? 'Идеально' : car.rpm < shiftWindow[0] ? 'Рано' : 'Поздно')
        this.penalty = perfect ? 0 : 0.41
        box.change(1, perfect ? 0.082 : 0.24, car.build.mods.gearbox)
      } else if (shift < 0 && car.gear > 1) {
        const nextRpm = Math.abs(car.speed) * 112 * ratios[car.gear - 2]
        if (nextRpm > 7470) {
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
    const point = road.at(road.nearest(car).s + clamp(6 + speed * 0.49, 8, 42), strip[this.lane])
    const aim = angle(Math.atan2(point.x - car.x, point.z - car.z) - car.yaw)
    // Unwind the wheel while the chassis is still rotating into the new lane.
    const slip = Math.atan2(car.lateral, Math.max(9, speed))
    const steer = clamp(
      (aim - 0.24 * slip - 0.19 * car.body.angvel().y) * (1.21 + speed * speed * 0.0032),
      -1,
      1,
    )
    const limiter =
      car.gear < ratios.length &&
      box.shifting <= 0 &&
      input.gas > 0.5 &&
      Math.max(car.rpm, speed * 112 * ratios[car.gear - 1]) >= 7380
    if (this.heat < 1) this.heat = clamp(this.heat + dt * (limiter ? 0.72 : -0.19))
    if (this.heat >= 1) this.failure = 'engine'
    this.penalty = Math.max(0, this.penalty - dt)
    return { gas: input.gas * (this.penalty > 0 ? 0.57 : 1), brake: input.brake, hand: false, steer }
  }
  // Use the actual tyre line, not the button or the requested lane. A last
  // moment input still has to move the vehicle clear of the barricade.
  check(progress: number, lateral: number, time = 0, car?: Car) {
    const q = this.closure
    if (!q) return
    const delta = obstruction(q, time) - progress
    const range=depth(q)+(car?1.5:0)
    if (delta > range) return
    if (delta < -range) {
      this.index++
      return
    }
    if(car){
      const vehicle=q.vehicle && convoy[q.vehicle]
      for(const lane of q.lanes){
        const p=this.event.route!.at(this.event.start+obstruction(q,time),strip[lane])
        const hit=vehicle?boxContact(car,p,vehicle.width/2,vehicle.length/2,2.6)
          :boxContact(car,p,1.66,.21,1.06)
        if(!hit)continue
        this.failure=vehicle?'traffic':'barrier'
        resolveContact(car,hit,vehicle?5200:240,'drag:'+this.index)
        return
      }
      return
    }
    const clearance = q.vehicle ? 1.02 + convoy[q.vehicle].width / 2 : 2.42
    if (q.lanes.some((i) => Math.abs(lateral - strip[i]) < clearance))
      this.failure = q.vehicle ? 'traffic' : 'barrier'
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
      options.sort((a, b) => Math.abs(a - this.lane) - Math.abs(b - this.lane) || (index % 2 ? a - b : b - a))
      const escape = options.find((i) => !blocked?.(i) && !blocked?.(this.lane + Math.sign(i - this.lane)))
      if (escape === undefined) yieldLane = true
      else if (!this.lastTurn) steer = Math.sign(escape - this.lane)
    }
    const rpm = shiftWindow[0] + (shiftWindow[1] - shiftWindow[0]) * ([0.56, 0.22, 0.8][index] ?? 0.46)
    const shift = car.rpm >= rpm && car.gear < car.spec.gears.length ? 1 : 0
    // Longer online drags continue beyond the original straight. Give the AI
    // the same brake/shift controls as a driver, with a forward curvature
    // envelope so it won't insist on 230 km/h in an actual bend. The manual
    // player's control and all career drag races remain unchanged.
    let paceGas = clamp(pace), cornerBrake = 0
    if (this.event.networkEdition) {
      const road = this.event.route!, s = road.nearest(car).s
      let desired = Infinity
      for (let d = 0; d <= 180; d += 15) {
        const ahead = s + d
        const curvature = Math.abs(angle(road.at(ahead + 16).yaw - road.at(ahead - 16).yaw)) / 32
        const curveSpeed = Math.sqrt(7.8 / Math.max(.001, curvature))
        desired = Math.min(desired, Math.sqrt(curveSpeed * curveSpeed + 2 * 6.5 * d))
      }
      paceGas *= clamp((desired - car.groundSpeed + 2.5) / 7)
      cornerBrake = clamp((car.groundSpeed - desired) / 7)
    }
    return {
      gas: !yieldLane && time >= 0.09 * (index === 3 ? 0 : index + 1) ? paceGas : 0,
      brake: Math.max(yieldLane && car.speed > 5 ? 0.66 : 0, cornerBrake),
      hand: false,
      steer,
      shift,
    }
  }
}
