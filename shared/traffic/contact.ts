import R from '#rapier'
import { idle, step, type Car } from '../physics'
import { distance, ground, offset, type Pose } from '../roads'
import { overlap } from './spacing'

// Only replace the lane controller on a projected contact. Keep the exact
// body, collider, mass, collision groups and CCD state on both transitions.
export class CivilianContacts {
  private active = new Map<Car, number>()
  private stopped = new Set<Car>()
  private struck = new Set<Car>()
  private movers: Car[] = []

  prepare(cars: readonly Car[]) {
    this.movers.length = 0
    for (const c of cars)
      if (c.body.isEnabled() && c.body.isDynamic() && !this.active.has(c)) this.movers.push(c)
    for (const c of this.active.keys()) this.movers.push(c)
  }
  forget(c: Car) {
    this.stopped.delete(c)
    this.struck.delete(c)
    return this.active.delete(c)
  }
  private near(c: Car) {
    for (const q of this.movers) {
      if (c === q || Math.abs(q.x - c.x) > 8 || Math.abs(q.z - c.z) > 8) continue
      const v = q.body.linvel()
      // A jump or overpass is not a contact threat. Remove the terrain's
      // rise between bumpers before rejecting the pair: bodies nose-to-nose
      // on a 28% grade can have very different centre heights.
      const dy = q.y - c.y
      const verticalReach = 1.28 + (Math.abs(v.y) + Math.abs(c.speed) * 0.32) * step
      if (
        Math.abs(dy) > verticalReach &&
        Math.abs(dy - (ground(q.x, q.z) - ground(c.x, c.z))) > verticalReach
      )
        continue
      // One fixed step including both vehicles, plus a margin for yaw.
      const p = offset(c, 0, step * c.speed)
      if (overlap(c, q, 0) || overlap(p, { x: q.x + v.x * step, z: q.z + v.z * step, yaw: q.yaw }, 0.04))
        return true
    }
    return false
  }
  activate(c: Car) {
    if (this.active.has(c)) return
    this.stopped.delete(c)
    const f = offset(c, 0, 0.5),
      r = offset(c, 0, -0.5)
    const grade = ground(f.x, f.z) - ground(r.x, r.z)
    c.body.setBodyType(R.RigidBodyType.Dynamic, true)
    c.body.setLinvel({ x: Math.sin(c.yaw) * c.speed, y: grade * c.speed, z: Math.cos(c.yaw) * c.speed }, true)
    c.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    c.pitch = -grade
    c.freeRoll(0)
    this.active.set(c, 0)
    this.movers.push(c)
  }
  // Let a clean near-miss resume its original route without a tow. A real
  // collision must first settle, and recovery is only allowed off screen.
  awayFromMovers(c: Car, pose: Pose) {
    return this.movers.every((q) => q === c || distance(pose, q) > 170)
  }
  canResume(c: Car) {
    return this.stopped.has(c)
      ? this.awayFromMovers(c, c)
      : this.active.has(c) && !this.struck.has(c) && !this.near(c)
  }
  resume(c: Car) {
    this.forget(c)
    c.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    c.lateral = 0
    c.pitch = c.roll = 0
    c.wheels.fill(0)
  }
  parked(c: Car) {
    return this.stopped.has(c)
  }

  // A driver brakes after reacting. Holding a stopped car in place is cheap
  // until a new contact wakes it. Never send a displaced body back to a spline.
  drive(c: Car, wet: number) {
    if (!this.active.has(c) && this.near(c)) this.activate(c)
    const age = this.active.get(c)
    if (age === undefined) return this.stopped.has(c)
    if (
      age > 1 &&
      c.groundSpeed < 0.15 &&
      Math.abs(c.body.angvel().y) < 0.12 &&
      !this.movers.some((q) => q !== c && !this.active.has(q) && distance(c, q) < 9)
    ) {
      this.active.delete(c)
      this.stopped.add(c)
      this.struck.delete(c)
      c.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
      c.body.setNextKinematicTranslation(c.body.translation())
      c.body.setNextKinematicRotation(c.body.rotation())
      c.speed = c.lateral = c.collision = c.impact = 0
      c.braking = true
      return true
    }
    this.active.set(c, age + step)
    const braking = age > 0.35
    c.before(braking ? { ...idle, brake: c.speed > 0.4 ? 0.75 : 0, hand: c.speed <= 0.4 } : idle, wet)
    return true
  }
  after() {
    for (const c of this.active.keys()) {
      c.after()
      if (c.collision > 0) this.struck.add(c)
    }
  }
}
