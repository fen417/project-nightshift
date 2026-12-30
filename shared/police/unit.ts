import R from '#rapier'
import { stock } from '../catalog'
import { Car, step, type Input } from '../physics'
import { angle, clamp, distance, ground, mix, offset, roads, type Pose, type Road } from '../roads'
import { closest, directions } from '../roadGraph'
import { ahead, sideOf } from './sites'

import { divisions } from './fleet'
type Duty = 'reserve' | 'patrol' | 'chase' | 'block' | 'wreck' | 'return'
const registry = new WeakMap<Car, Unit>()
export const policeUnit = (c: Car) => registry.get(c)

// Curbs are the fixed, continuous wall mesh shared with vehicle collisions.
// Ignore moving traffic so passing behind one taxi can't end a pursuit.
export function lineOfSight(c: Car, p: Pose, range: number) {
  const d = distance(c, p)
  if (d > range) return false
  if (d < 4) return true
  const ray = new R.Ray(
    { x: c.x, y: c.y + 1.05, z: c.z },
    {
      x: (p.x - c.x) / d,
      y: (ground(p.x, p.z) - c.y) / d,
      z: (p.z - c.z) / d,
    },
  )
  return !c.world.castRay(ray, d - 0.25, true, R.QueryFilterFlags.ONLY_FIXED)
}
// Angles are measured from the vehicle's forward axis. The HUD draws
// the same union of a close circle and a forward sector used by scan().
export const patrolSensor = { radius: 88, near: 30, cosHalf: 0.06 }
export const coverRadius = 22
export function inPatrolField(car: Pose, point: Pose, d = distance(car, point)) {
  const { radius, near, cosHalf } = patrolSensor
  return d <= near || (d <= radius && ahead(car, point) >= d * cosHalf)
}

export class Unit {
  readonly car: Car
  readonly spec: (typeof divisions)[number]
  duty: Duty = 'reserve'
  since = 0
  health = 1
  seen = false
  lastHit = -10
  private path?: Road
  private routeAt = 0
  private direct = false
  private target: Pose
  private reverse = 0
  private stuck = 0
  private reverseSteer = 0
  private nextScan = 0
  private drift = 0
  private avoid = 0
  private trafficSpeed = Infinity
  private role = 0
  get siren() {
    return this.duty === 'chase' || this.duty === 'block'
  }
  constructor(
    world: R.World,
    initial: Pose,
    readonly id: number,
    readonly tier: number,
  ) {
    this.spec = divisions[tier]
    const b = stock(this.spec.model)
    b.paint = this.spec.paint
    b.plate = 'Л' + String(110 + id) + 'ДП'
    b.accent = this.spec.stripe
    b.vinyl = 1
    b.wing = 0
    b.tint = 2
    b.compound = 2
    b.mods.tires = tier > 2 ? 2 : 1
    b.mods.brakes = tier > 2 ? 2 : 1
    b.mods.engine = tier > 0 ? 1 : 0
    b.mods.gearbox = tier > 1 ? 2 : 1
    this.car = new Car(world, b, initial, 'Arcade')
    this.target = initial
    this.car.body.setEnabled(false)
    registry.set(this.car, this)
  }
  set(duty: Duty, t: number) {
    this.duty = duty
    this.since = t
    this.seen = false
    this.routeAt = this.nextScan = this.reverse = this.stuck = this.drift = this.avoid = 0
    this.path = undefined
    this.trafficSpeed = Infinity
    if (duty === 'reserve') this.car.body.setEnabled(false)
  }
  place(p: Pose, speed: number, t: number, duty: Duty) {
    this.set(duty, t)
    this.lastHit = -10
    this.health = 1
    const c = this.car
    c.body.setEnabled(true)
    c.reset(p)
    c.build.wear.fill(0)
    c.speed = speed
    c.freeRoll(0)
    c.body.setLinvel({ x: Math.sin(p.yaw) * speed, y: 0, z: Math.cos(p.yaw) * speed }, true)
  }
  // Avoid queued traffic. Pick a clear side before braking, but don't
  // steer into a different unit racing alongside us.
  private scan(cars: Car[], lane: number) {
    const c = this.car
    let clearL = true,
      clearR = true,
      limit = Infinity,
      obstacle = 0,
      nearest = Infinity
    for (const q of cars) {
      if (q === c || Math.abs(q.x - c.x) > 56 || Math.abs(q.z - c.z) > 56) continue
      const dz = ahead(c, q),
        dx = sideOf(c, q)
      if (dz < -5 || dz > 54 || Math.abs(dx) > 6.7) continue
      const lead = q.speed * Math.cos(q.yaw - c.yaw)
      if (dz > 0 && Math.abs(dx) < 2.48 && dz < nearest) {
        nearest = dz
        obstacle = dx
        limit = Math.sqrt(Math.max(0, 14 * (dz - 5.6)) + Math.max(0, lead) ** 2)
      }
      if (dz < 29) {
        if (dx < -1.45) clearL = false
        if (dx > 1.45) clearR = false
      }
    }
    if (nearest < Math.max(14, c.speed * 1.42)) {
      const left = clearL && lane > -3.1,
        right = clearR && lane < 3.1
      this.avoid = left && (!right || obstacle > 0) ? -3.42 : right ? 3.42 : 0
      this.trafficSpeed = this.avoid && nearest > 7 ? Infinity : limit
    } else {
      this.trafficSpeed = Infinity
      this.avoid = 0
    }
  }
  steer(t: number, point: Pose, speed: number, cars: Car[], role: number, searching = false, raceIntercept = false): Input {
    const c = this.car,
      v = Math.max(0, c.speed),
      d = distance(c, point)
    const chasing = this.duty === 'chase'
    if (t >= this.routeAt || role !== this.role) {
      this.role = role
      this.routeAt = t + 0.36 + (this.id % 4) * 0.039
      this.target = { x: point.x, z: point.z, yaw: point.yaw }
      this.direct = d < 37 && lineOfSight(c, point, 37)
      this.path = this.direct ? undefined : directions(closest(c), closest(point)).path
    }
    const path = this.path,
      loc = path?.nearest(c)
    const lane = role === 0 || !chasing ? 0 : role % 2 === 1 ? 2.45 : -2.45
    if (t >= this.nextScan) {
      this.nextScan = t + 0.114
      this.scan(cars, loc?.lane ?? 0)
    }
    this.drift += clamp(this.avoid - this.drift, -step * 7, step * 7)
    let target = searching ? 19 + this.tier * 1.7 : chasing ? this.spec.pace : 14
    if (raceIntercept && chasing && !searching) target = Math.min(76, Math.max(target, speed + 9))
    let aim: Pose
    const right = clamp(lane + this.drift, -4.7, 4.7)
    const crawl = chasing && !searching && Math.abs(speed) < 3
    // Close the last metres at walking pace. When a target has already
    // stopped, hold the perimeter instead of pushing the car down the road.
    if (crawl) {
      const gap = d - 4.8
      if (gap < 0.86) {
        this.stuck = this.reverse = 0
        return { gas: 0, brake: v > 0.25 ? 1 : 0, hand: true, steer: 0 }
      }
      target = Math.min(target, Math.sqrt(10.9 * gap), gap * 1.42)
    } else if (chasing && !searching && d < 29) {
      const leadSpeed = speed * Math.cos(point.yaw - c.yaw)
      const buffer = raceIntercept ? 12 : this.tier === 2 ? 7.8 : role === 0 ? 3.85 : 5.7
      target = Math.min(target, Math.max(0, leadSpeed) + buffer + Math.max(0, d - 5) * (raceIntercept ? .72 : .49))
    }
    if (path && loc && loc.s + 4 < path.length) {
      const s = loc.s
      aim = path.at(s + clamp(6.4 + v * 0.44, 7, 26), right)
      for (let i = 0; i < 7; i++) {
        const k = s + i * 12
        if (k + 3 >= path.length) break
        const curvature =
          Math.abs(angle(path.at(k + 17).yaw - path.at(k).yaw)) / Math.min(17, path.length - k)
        target = Math.min(target, Math.sqrt((6.5 * c.spec.grip) / Math.max(0.001, curvature) + i * 12 * 11))
      }
      if (loc.d > 7.3) target *= 0.72
    } else {
      const lead = clamp(speed * (this.tier === 2 ? 0.12 : role === 0 ? 0.24 : 0.48), -3, 12)
      const pointInSight = this.direct ? point : this.target
      const flank = role > 0 && d > 6 && !raceIntercept ? lane : 0
      aim = offset(pointInSight, flank + this.drift * clamp((d - 5) / 10), lead)
      if (!chasing) target = Math.min(target, Math.max(0, d - 5))
    }
    // An oncoming regular patrol holds the outside lane and turns in
    // behind the suspect. Only the armoured unit tries to meet it head-on.
    if (
      chasing &&
      !searching &&
      this.tier !== 2 &&
      !raceIntercept &&
      speed > 7 &&
      Math.cos(point.yaw - c.yaw) < -0.62 &&
      ahead(c, point) > 1.9 &&
      d < 92
    ) {
      const road = closest(c),
        r = roads[road.ri]
      const dir = Math.cos(r.at(road.s).yaw - c.yaw) > 0 ? 1 : -1
      const room = r.halfWidth - 2.24
      aim = r.at(road.s + dir * clamp(7 + v * 0.47, 8, 16), dir * clamp(4.45 + this.drift, 2.8, room))
      target = Math.min(target, clamp(6.5 + d * 0.137, 7, 15))
    }
    const error = angle(Math.atan2(aim.x - c.x, aim.z - c.z) - c.yaw)
    const steer = clamp((error - (0.2 * c.lateral) / Math.max(9, v)) * (1.12 + v * v * 0.00185), -1, 1)
    if (Math.abs(error) > 0.45) target = Math.min(target, mix(16, 5, clamp((Math.abs(error) - 0.45) * 1.5)))
    target = Math.min(target, this.trafficSpeed)
    // Back out under power after hitting a wall. Never move a live cruiser
    // to a different position to correct its steering or catch up.
    if (v < 1.5 && d > (crawl ? 6.5 : 5) && t >= this.reverse) this.stuck += step
    else this.stuck = 0
    if (this.stuck > 1.14 || (this.stuck > 0.19 && Math.abs(error) > 1.96)) {
      this.reverse = t + 1.27
      this.reverseSteer = Math.abs(steer) < 0.35 ? (this.id % 2 ? 1 : -1) : -Math.sign(steer)
      this.stuck = 0
    }
    if (t < this.reverse) return { gas: 0, brake: clamp(6 + c.speed), steer: this.reverseSteer, hand: false }
    return {
      gas: clamp((target - c.speed) * 0.52) * (0.86 + this.tier * 0.035),
      brake: clamp((v - target) * 0.27),
      hand: Math.abs(error) > 1.16 && v > 11 && v < 22,
      steer,
    }
  }
}
