import R from '#rapier'
import { CivilianContacts } from './traffic/contact'
import type { CivilianState } from './network'
import { stock } from './catalog'
import { Car, rotation, step } from './physics'
import { angle, clamp, distance, mod, random, type Road } from './roads'
import { followRoad } from './traffic/attitude'

export type StreetPattern = 'highway' | 'freight' | 'airport'
type Slot = { at: number; dir: number; pace: number; cars: number[]; service?: 'taxi' | 'maintenance' }
const patterns: Record<StreetPattern, Slot[]> = {
  highway: [
    { at: 0.18, dir: 1, pace: 11.4, cars: [3, 8, 9] },
    { at: 0.81, dir: -1, pace: 10.5, cars: [8, 7, 1] },
  ],
  freight: [
    { at: 0.17, dir: 1, pace: 10.6, cars: [4, 8], service: 'maintenance' },
    { at: 0.43, dir: -1, pace: 12.8, cars: [9, 3], service: 'taxi' },
    { at: 0.79, dir: 1, pace: 15.6, cars: [0, 2, 1] },
  ],
  airport: [
    { at: 0.23, dir: -1, pace: 12.5, cars: [3, 9], service: 'taxi' },
    { at: 0.51, dir: 1, pace: 9.3, cars: [8, 4], service: 'maintenance' },
    { at: 0.76, dir: -1, pace: 14, cars: [1, 0] },
  ],
}

// Sparse, seeded ambient traffic. No in-view recycling, lane teleport or
// random tick decisions; actual racers and civilians share one Rapier world.
export class RaceTraffic {
  private vehicles
  private frame = 0
  constructor(
    world: R.World,
    private route: Road,
    start: number,
    length: number,
    seed: number,
    pattern: StreetPattern = 'highway',
    online?: { lane: number; grid: readonly Car[] },
  ) {
    const rand = random(seed + 6443)
    this.vehicles = patterns[pattern].flatMap((slot) => {
      const dir = slot.dir
      const lane = dir * (online?.lane ?? (4.6 + rand() * 0.65))
      const span = online ? Math.min(length, route.length, 2500) : length
      let s = start + span * slot.at + 35 * rand()
      let pose = route.at(s, lane)
      if (online) {
        // No civilian parked on or immediately beyond a start (including a
        // folded route that loops back spatially). Same frozen grid, same slots.
        for (let i = 0; i < 12 && online.grid.some((c) => distance(c, pose) < 120); i++) {
          s += 65
          pose = route.at(s, lane)
        }
        if (online.grid.some((c) => distance(c, pose) < 120) || (!route.loop && s >= route.length - 20))
          return []
      }
      if (dir < 0) pose.yaw = angle(pose.yaw + Math.PI)
      const build = stock(slot.cars[Math.floor(rand() * slot.cars.length)])
      if (slot.service) build.service = slot.service
      const c = new Car(world, build, pose)
      c.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
      const cruise = slot.pace * (0.9 + 0.2 * rand())
      c.speed = cruise
      return [{ c, dir, s, lane, cruise, target: cruise }]
    })
  }
  get cars() {
    return this.vehicles.map((a) => a.c)
  }
  snapshot(): CivilianState[] {
    return this.vehicles.map(({ c }) => {
      const enabled = c.body.isEnabled(), v = c.body.linvel()
      return { model: c.build.id, x: c.x, y: c.y, z: c.z, yaw: c.yaw, speed: c.speed,
        vx: enabled ? v.x : 0, vz: enabled ? v.z : 0, brake: c.braking, enabled }
    })
  }
  private contacts = new CivilianContacts()
  after() {
    this.contacts.after()
  }
  tick(cars: Car[] = [], wet = 0) {
    this.contacts.prepare(cars)
    const plan = this.frame++ % 10 === 0
    for (const a of this.vehicles) {
      const { c, dir, lane } = a
      if (!c.body.isEnabled()) continue
      if (this.contacts.canResume(c)) {
        const station = this.route.nearest(c).s
        const p = this.route.at(station, lane)
        if (dir < 0) p.yaw = angle(p.yaw + Math.PI)
        const parked = this.contacts.parked(c)
        // Keep a wreck in its real position for nearby racers. Resume from
        // rest only when neither end of an offscreen recovery is visible and
        // no ambient driver occupies the destination. Near misses never tow.
        const safe = parked
          ? this.contacts.awayFromMovers(c, p) && this.vehicles.every(
              (o) => o.c === c || !o.c.body.isEnabled() || distance(o.c, p) > 10,
            )
          : distance(c, p) < 0.08 && Math.abs(angle(c.yaw - p.yaw)) < 0.05
        if (safe) {
          this.contacts.resume(c)
          a.s = station
          if (parked) c.reset(p)
        }
      }
      if (this.contacts.drive(c, wet)) continue
      if (plan) {
        const turn = Math.abs(angle(this.route.at(a.s + dir * 32).yaw - this.route.at(a.s + dir * 3).yaw))
        a.target = Math.min(a.cruise, Math.sqrt((3.8 * 29) / Math.max(0.001, turn)))
        for (const other of cars) {
          if (other === c || !other.body.isEnabled() || distance(c, other) > 36) continue
          const p = this.route.nearest(other)
          const raw = (p.s - a.s) * dir
          const gap = this.route.loop
            ? mod(raw + this.route.length / 2, this.route.length) - this.route.length / 2
            : raw
          if (gap <= 0 || gap > 36 || Math.abs(p.lane - lane) > 2.4) continue
          const forward = Math.max(0, other.speed * Math.cos(other.yaw - this.route.at(p.s).yaw) * dir)
          a.target = Math.min(a.target, Math.sqrt(forward ** 2 + 9 * Math.max(0, gap - 6.2)))
        }
      }
      c.braking = a.target < c.speed - 0.75
      c.speed += clamp(a.target - c.speed, -5.1 * step, 1.65 * step)
      const delta = c.speed * step
      a.s += delta * dir
      if (!this.route.loop && (a.s <= 0 || a.s >= this.route.length)) {
        c.body.setEnabled(false)
        continue
      }
      const p = this.route.at(a.s, lane)
      if (dir < 0) p.yaw = angle(p.yaw + Math.PI)
      c.freeRoll(
        delta,
        delta > 1e-4 ? clamp(Math.atan((2.68 * angle(p.yaw - c.yaw)) / delta), -0.63, 0.63) : 0,
      )
      c.x = p.x
      c.z = p.z
      c.yaw = p.yaw
      followRoad(c)
      c.body.setNextKinematicTranslation({ x: c.x, y: c.y + 0.59, z: c.z })
      c.body.setNextKinematicRotation(rotation(c.yaw))
    }
  }
}

// Only opt in public courses with a measured safe lane for ambient traffic.
export const publicTrafficPattern = (event: number): { pattern: StreetPattern; lane: number } | undefined => {
  // Keep wing mirrors inside the tighter junctions on the inner-city routes.
  if ([0, 4, 9].includes(event)) return { pattern: 'highway', lane: 3.65 }
  // The northern highway stays on the three 16 m roads around the forest.
  if ([6, 20, 21, 26, 28, 43, 44, 65].includes(event)) return { pattern: 'highway', lane: 4.6 }
  if (event === 12) return { pattern: 'highway', lane: 4.1 }
  // Mirage's outer freight lanes avoid head-on encounters among the six-car
  // grid at the waterfront bends. The road edge remains at least 1.78 m away
  // on the 2 m lane-envelope sampling pass.
  if (event === 17) return { pattern: 'freight', lane: 6.3 }
  if (event === 23) return { pattern: 'airport', lane: 4.6 }
  if (event === 31) return { pattern: 'highway', lane: 4.1 }
  if (event === 32) return { pattern: 'highway', lane: 3.6 }
}
