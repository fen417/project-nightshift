import type { CivilianState } from '../network'
import type { Car } from '../physics'
import type { Event, Run } from '../race'
import { angle, clamp, crossing, distance, random, roads } from '../roads'
import { closest } from '../roadGraph'
import { Unit } from './unit'
import type { Breakable, Block, Collapse } from './sites'

// Ordinary road competitions only. Hot contracts, time/score disciplines and
// district boss matches keep their own authored rules and fair timing lanes.
export const racePoliceEligible = (event: Event) =>
  !event.crown && !event.fork?.narrow &&
  ['sprint', 'circuit', 'highway', 'duel', 'knockout'].includes(event.kind)

export function racePolicePlan(event: Event, seed: number, forced = false) {
  if (!racePoliceEligible(event)) return
  const roll = random(Math.imul(seed ^ 0x5e9a31d, 0x9e3779b1))
  if (roll() >= 0.26 && !forced) return
  return { at: forced ? 3.5 + roll() * 4 : 12 + roll() * 10, extra: roll() < 0.65, forced }
}

type Plan = NonNullable<ReturnType<typeof racePolicePlan>>

/** A light, self-contained race incident. No bust/search/credit state, spikes,
 * dramatic cuts or global patrol population; the finish rules stay unchanged.
 * Only the authority calls before/after. Replicas have the same two model
 * slots, but neither plan nor AI, and take poses/duties from snapshots.
 */
export class RacePolice {
  readonly units: Unit[]
  readonly cars: Car[]
  // Shared visual response uses the same registered unit meshes. These
  // ordinary incidents do not instantiate destructible-world props.
  readonly objects: Breakable[] = []
  readonly fallen = new Map<number, Collapse>()
  readonly block?: Block
  readonly cut?: Collapse
  readonly lastFall?: Collapse
  readonly progress = 0
  now = 0
  private targets = new Map<Unit, number>()
  private dispatched = new Set<Unit>()
  private nextAttempt = 0
  private stopped = false
  constructor(
    public player: Car,
    readonly event: Event,
    private readonly plan?: Plan,
  ) {
    this.units = [0, 1].map((tier, i) => new Unit(player.world, player, i, tier))
    this.cars = this.units.map((u) => u.car)
  }
  get active() { return this.units.some((u) => u.siren) }
  get unitCount() { return this.units.filter((u) => u.siren).length }

  private available(runs: readonly Run[], racers: readonly Car[]) {
    return runs.map((r, i) => ({ r, i })).filter(({ r, i }) =>
      !r.done && !r.failed && racers[i]?.body.isEnabled())
  }
  private spawn(unit: Unit, runs: readonly Run[], cars: Car[]) {
    const active = this.available(runs, cars)
      .sort((a, b) => Number([...this.targets.values()].includes(a.i)) -
        Number([...this.targets.values()].includes(b.i)) || b.r.progress - a.r.progress)
    for (const { r, i } of active) {
      const target = cars[i]
      // Let a real field move clear of its starting grid before joining.
      if (!this.plan?.forced && (r.progress < 115 || r.progress > r.event.length - 95 || target.groundSpeed < 9)) continue
      const station = r.event.start + r.progress
      for (const delta of [44, 58, 74, 90]) {
        const s = station - delta
        if (!r.route.loop && s < 4) continue
        for (const lane of [unit.id ? -2.4 : 2.4, 0, unit.id ? 2.4 : -2.4]) {
          const p = r.route.at(s, lane)
          if (crossing(p, 5) || distance(p, target) < 37 || distance(p, target) > 120 ||
              cars.some((c) => c.body.isEnabled() && distance(c, p) < 16)) continue
          unit.place(p, clamp(target.groundSpeed + 5, 15, unit.spec.pace * 0.92), this.now, 'chase')
          this.dispatched.add(unit)
          this.targets.set(unit, i)
          return true
        }
      }
      if (this.plan?.forced) {
        // A stopped or blocked field still gets its opted-in incident. Use
        // the actual public road beneath the racer if the course has no
        // clear approach yet, and keep trying until the field has classified.
        const q = closest(target), road = roads[q.ri]
        const dir = Math.cos(target.yaw - road.at(q.s).yaw) >= 0 ? 1 : -1
        for (const delta of [44, 60, 78, 94, -48, -67, -88]) {
          const at = q.s - dir * delta
          if (!road.loop && (at < 5 || at > road.length - 5)) continue
          for (const lane of [dir * 2, 0, -dir * 2]) {
            const p = road.at(at, lane)
            if (dir < 0) p.yaw = angle(p.yaw + Math.PI)
            if (delta < 0) p.yaw = angle(p.yaw + Math.PI)
            if (crossing(p, 5) || distance(p, target) < 37 || distance(p, target) > 125 ||
                cars.some(c => c.body.isEnabled() && distance(c,p) < 16)) continue
            unit.place(p, clamp(target.groundSpeed + 3, 12, unit.spec.pace * .8), this.now, 'chase')
            this.dispatched.add(unit)
            this.targets.set(unit,i)
            return true
          }
        }
      }
    }
    return false
  }
  before(now: number, wet: number, runs: readonly Run[], cars: Car[]) {
    if (!this.plan || this.stopped) return
    this.now = now
    const active = this.available(runs, cars)
    if (!active.length) return this.stop(now)
    if (now >= this.nextAttempt && now >= this.plan.at && (this.plan.forced || now < this.plan.at + 22)) {
      this.nextAttempt = now + 0.5
      const slot = this.units.find((u) => !this.dispatched.has(u) &&
        (!u.id || (this.plan!.extra && runs.length >= 3 && now >= this.plan!.at + 5)))
      if (slot) this.spawn(slot, runs, cars)
    }
    const moving = cars.filter((c) => c.body.isEnabled())
    for (const u of this.units) {
      if (!u.siren) continue
      let target = active.find((a) => a.i === this.targets.get(u))
      if (!target) {
        target = active.sort((a, b) => distance(cars[a.i], u.car) - distance(cars[b.i], u.car))[0]
        this.targets.set(u, target.i)
      }
      const c = cars[target.i]
      if (now - u.since > 10 && distance(c, u.car) > 220) {
        u.set('reserve', now)
        this.targets.delete(u)
        continue
      }
      u.car.before(u.steer(now, c, Math.max(0, c.speed), moving, u.id), wet)
    }
  }
  after(now: number) {
    this.now = now
    for (const u of this.units) if (u.siren) u.car.after()
  }
  stop(now: number) {
    this.now = now
    this.stopped = true
    this.targets.clear()
    for (const u of this.units) if (u.duty !== 'reserve') u.set('reserve', now)
  }
  snapshot(): CivilianState[] {
    return this.cars.map((c) => {
      const v = c.body.linvel(), enabled = c.body.isEnabled()
      return { model: c.build.id, x: c.x, y: c.y, z: c.z, yaw: c.yaw,
        speed: c.speed, vx: enabled ? v.x : 0, vz: enabled ? v.z : 0,
        brake: c.braking, enabled }
    })
  }
  /** Updates sirens from the authoritative visibility bit, never runs AI. */
  sync(now: number) {
    this.now = now
    for (const u of this.units) {
      const active = u.car.body.isEnabled()
      if (active !== u.siren) u.set(active ? 'chase' : 'reserve', now)
    }
  }
}
