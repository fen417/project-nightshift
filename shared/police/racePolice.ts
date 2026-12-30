import { racePoliceTiers, type CivilianState } from '../network'
import type { Car } from '../physics'
import type { Event, Run } from '../race'
import { angle, clamp, crossing, distance, offset, random, roads, type Pose } from '../roads'
import { closest } from '../roadGraph'
import { connectingApproaches } from './search'
import { hitProps } from './contact'
import { raceCordon, type CordonState } from './raceCordon'
import { Unit } from './unit'
import { reserved, type Breakable, type Block, type Collapse } from './sites'

// Ordinary road competitions only. Hot contracts, time/score disciplines and
// district boss matches keep their own authored rules and fair timing lanes.
// Online circuits use only the primary route, so a career-only narrow fork must not disable them.
export const racePoliceEligible = (event: Event, online = false) =>
  !event.crown &&
  (!event.fork?.narrow || (online && event.kind === 'circuit')) &&
  ['sprint', 'circuit', 'highway', 'duel', 'knockout'].includes(event.kind)

export function racePolicePlan(event: Event, seed: number, forced = false, online = false) {
  if (!racePoliceEligible(event, online)) return
  const roll = random(Math.imul(seed ^ 0x5e9a31d, 0x9e3779b1))
  if (roll() >= 0.26 && !forced) return
  return {
    at: forced ? 3.5 + roll() * 4 : 12 + roll() * 10,
    extra: roll() < 0.65,
    forced,
    side: roll() < 0.5 ? -1 : 1,
  }
}
type Plan = NonNullable<ReturnType<typeof racePolicePlan>>
const blockStart = 2
const braking = { gas: 0, brake: 1, hand: true, steer: 0 }
const empty = { gas: 0, brake: 0, hand: true, steer: 0 }

/** Race-only incident. Four fixed slots are never entrants. Authority is the
 * sole caller of the AI and placement code. Guests take the same fixed slots
 * from compact snapshots; a reserved block cannot be simulated on a guest. */
export class RacePolice {
  readonly units: Unit[]
  readonly cars: Car[]
  readonly objects: Breakable[] = []
  readonly fallen = new Map<number, Collapse>()
  block?: Block
  readonly cut?: Collapse
  readonly lastFall?: Collapse
  readonly progress = 0
  now = 0
  private legStart = 0
  private nextAttempt = 0
  private nextBlock = 0
  private blockProgress = 0
  private stopped = false
  private dispatched = new Set<Unit>()
  private target = -1
  private cordons = 0
  private cordon?: CordonState
  private assignments = [-1, -1]
  constructor(
    public player: Car,
    readonly event: Event,
    private readonly plan?: Plan,
  ) {
    this.units = racePoliceTiers.map((tier, i) => new Unit(player.world, player, i, tier))
    this.cars = this.units.map((u) => u.car)
  }
  get active() {
    return this.units.some((u) => u.siren)
  }
  get unitCount() {
    return this.units.filter((u) => u.siren).length
  }
  get leader() {
    return this.target
  }
  get blockActive() {
    return this.units.slice(blockStart).some((u) => u.siren)
  }

  private available(runs: readonly Run[], racers: readonly Car[]) {
    return runs
      .map((r, i) => ({ r, i }))
      .filter(({ r, i }) => !r.done && !r.failed && racers[i]?.body.isEnabled())
      .sort((a, b) => b.r.progress - a.r.progress || b.r.gate - a.r.gate || a.i - b.i)
  }
  // Reserve-to-live transitions always test *every* entrant, including a
  // finished player who is still coasting. Clearance scales with closing
  // velocity; a safe-looking 70 m at rest isn't safe at 230 km/h.
  private clearSpawn(p: Pose, speed: number, cars: Car[], entrantCount: number) {
    return cars.every((c, i) => {
      if (!c.body.isEnabled()) return true
      const dx = p.x - c.x,
        dz = p.z - c.z,
        d = Math.hypot(dx, dz)
      if (i >= entrantCount) return d >= 13
      const v = c.body.linvel()
      const closing =
        ((v.x - speed * Math.sin(p.yaw)) * dx + (v.z - speed * Math.cos(p.yaw)) * dz) / Math.max(d, 1)
      return d >= Math.max(110, 18 + 2.25 * Math.max(0, closing))
    })
  }
  private spawn(unit: Unit, r: Run, target: Car, cars: Car[], entrantCount: number) {
    const station = r.event.start + r.progress
    if (
      !this.plan?.forced &&
      (r.progress < 115 || r.progress > r.event.length - 95 || target.groundSpeed < 9)
    )
      return
    const tryPose = (p: Pose, meeting: boolean) => {
      const speed = meeting
        ? clamp(target.groundSpeed * 0.42, 11, 20)
        : clamp(target.groundSpeed + 12, 18, unit.spec.pace * 0.95)
      if (crossing(p, 5) || distance(p, target) > 350 || !this.clearSpawn(p, speed, cars, entrantCount))
        return false
      unit.place(p, speed, this.now, 'chase')
      this.dispatched.add(unit)
      return true
    }
    const moving = target.groundSpeed > 7 && r.progress > 45
    // A following car pulls in from the rear; a meeting car starts far
    // enough ahead for approaching players to see and react to the lights.
    for (const delta of moving && unit.id === 0
      ? [195, 230, 270, -125, -170, -215, 310]
      : [-125, -155, -200, -245, 195, 245, 295]) {
      const at = station + delta
      if (
        (!r.route.loop && (at < 4 || at > r.route.length - 5)) ||
        (delta > 0 && r.progress + delta > r.event.length - 55)
      )
        continue
      for (const lane of [unit.id % 2 ? -2.4 : 2.4, 0, unit.id % 2 ? 2.4 : -2.4]) {
        const p = r.route.at(at, lane)
        if (delta > 0) p.yaw = angle(p.yaw + Math.PI)
        if (tryPose(p, delta > 0)) return
      }
    }
    // A stage can start at a dead end. Never reduce clearance to force
    // a dispatch: use a connecting street, or wait and retry.
    if (this.plan?.forced)
      for (const p of connectingApproaches(target, target.speed)) if (tryPose(p, true)) return
  }
  private deployBlock(r: Run, target: Car, cars: Car[], entrantCount: number) {
    if (r.progress < 55 || r.event.length - r.progress < 255 || target.groundSpeed < 7) return false
    const start = clamp(135 + target.groundSpeed * 2.2, 165, 300)
    // On short urban blocks sparse sampling misses nearly every eligible
    // stretch. Search contiguous stretches, while excluding junctions.
    for (let j = 0; j < 18; j++) {
      const lead = start + 13 * j,
        progress = r.progress + lead
      if (progress > r.event.length - 78) break
      const laps = r.event.laps ?? 1,
        lap = r.event.length / laps
      if (laps > 1 && Math.min(progress % lap, lap - (progress % lap)) < 85) continue
      const at = r.event.start + progress,
        point = r.route.at(at)
      const q = closest(point),
        road = roads[q.ri],
        width = road.halfWidth
      if (
        q.d > 2.2 ||
        width < 5.8 ||
        reserved(q.ri, q.s, 20) ||
        crossing(point, 13) ||
        Math.abs(angle(r.route.at(at + 11).yaw - r.route.at(at - 11).yaw)) > 0.28
      )
        continue
      const dir = Math.cos(point.yaw - road.at(q.s).yaw) >= 0 ? 1 : -1
      const side = this.plan!.side * (this.cordons % 2 ? -1 : 1)
      const state = { ri: q.ri, s: Math.fround(q.s), dir, side, broken: 0 }
      const block = raceCordon(state, this.now)
      const space = width * 2 - 5.8
      const poses = [0.31, 0.7].map((fraction, i) => {
        const p = offset(block.point, side * (-width + space * fraction), 2.8 + 5.1 * i)
        p.yaw = angle(p.yaw + side * (i ? -0.68 : 0.9))
        return p
      })
      if (
        ![...poses, ...block.traps.map((o) => o.point)].every((p) =>
          this.clearSpawn(p, 0, cars, entrantCount),
        )
      )
        continue
      for (let i = 0; i < poses.length; i++) this.units[blockStart + i].place(poses[i], 0, this.now, 'block')
      this.blockProgress = progress
      this.block = block
      this.cordon = state
      this.cordons++
      return true
    }
    return false
  }
  before(now: number, wet: number, runs: readonly Run[], cars: Car[]) {
    if (!this.plan || this.stopped) return
    this.now = now
    const active = this.available(runs, cars)
    if (!active.length) return this.stop(now)
    const leader = active[0].i
    this.target = leader
    const top = active.slice(0, 2).map(({ i }) => i)
    // Keep the two marked cars under pressure through a close overtake
    // without making both cruisers zigzag between the same pair of drivers.
    const first = top.includes(this.assignments[0])
      ? this.assignments[0]
      : (top.find((i) => i !== this.assignments[1]) ?? leader)
    this.assignments[0] = first
    this.assignments[1] = top.find((i) => i !== first) ?? first
    const arrival = this.legStart + this.plan.at
    if (
      now >= this.nextAttempt &&
      now >= arrival &&
      (this.plan.forced || now < arrival + 22 || this.dispatched.size)
    ) {
      this.nextAttempt = now + 0.48
      for (const u of this.units.slice(0, blockStart)) {
        if (u.siren || (u.id && now < arrival + 2.1)) continue
        const i = this.assignments[u.id]
        this.spawn(u, runs[i], cars[i], cars, runs.length)
      }
    }
    if (
      now >= this.nextBlock &&
      now >= arrival + (this.plan.forced ? 6 : 13) &&
      !this.blockActive &&
      this.dispatched.size
    ) {
      this.nextBlock = now + 1.5
      this.deployBlock(runs[leader], cars[leader], cars, runs.length)
    }
    const entrants = cars.slice(0, runs.length)
    for (const u of this.units.slice(0, blockStart)) {
      if (!u.siren) continue
      const c = cars[this.assignments[u.id]]
      if (
        now - u.since > 12 &&
        distance(c, u.car) > 250 &&
        entrants.every((a) => !a.body.isEnabled() || distance(a, u.car) > 155)
      ) {
        u.set('reserve', now)
        continue
      }
      const obstacles = cars.filter((other) => other.body.isEnabled() && (other !== c || c.groundSpeed < 4))
      u.car.before(u.steer(now, c, Math.max(0, c.speed), obstacles, u.id, false, true), wet)
    }
    if (this.blockActive) {
      const point = this.block?.point
      const clear =
        point &&
        entrants.every((c) => !c.body.isEnabled() || distance(c, point) > 125) &&
        (active.every(({ r }) => r.progress > this.blockProgress + 105) ||
          (runs[leader].progress > this.blockProgress + 170 && now - this.block!.at > 28))
      if (clear) {
        for (const u of this.units.slice(blockStart)) u.set('reserve', now)
        this.block = undefined
        this.cordon = undefined
        this.nextBlock = now + 24
      } else
        for (const u of this.units.slice(blockStart))
          if (u.siren) u.car.before(Math.abs(u.car.speed) > 0.25 ? braking : empty, wet)
    }
  }
  after(now: number, cars: Car[], entrants: number) {
    this.now = now
    for (const u of this.units) if (u.siren) u.car.after()
    if (this.block && this.cordon) {
      for (let i = 0; i < entrants; i++)
        if (cars[i].body.isEnabled() && distance(cars[i], this.block.point) < this.block.width + 8)
          hitProps(cars[i], this.block.traps, now, true)
      this.cordon.broken = this.block.traps.reduce(
        (bits, o, i) => (o.broken >= 0 ? bits | (1 << i) : bits),
        0,
      )
    }
  }
  stop(now: number) {
    this.now = now
    this.stopped = true
    this.target = -1
    this.block = undefined
    this.cordon = undefined
    this.assignments.fill(-1)
    for (const u of this.units) if (u.duty !== 'reserve') u.set('reserve', now)
  }
  restart(now: number) {
    this.stop(now)
    this.legStart = now
    this.stopped = false
    this.nextAttempt = this.nextBlock = now
    this.blockProgress = 0
    this.cordons = 0
    this.dispatched.clear()
  }
  cordonFrame() {
    return this.cordon && { ...this.cordon }
  }
  snapshot(): CivilianState[] {
    return this.cars.map((c) => {
      const v = c.body.linvel(),
        enabled = c.body.isEnabled()
      return {
        model: c.build.id,
        x: c.x,
        y: c.y,
        z: c.z,
        yaw: c.yaw,
        speed: c.speed,
        vx: enabled ? v.x : 0,
        vz: enabled ? v.z : 0,
        brake: c.braking,
        enabled,
      }
    })
  }
  /** The slot identity encodes the role. Replicas retain cruiser poses and
   * sirens from authority snapshots; only the host runs collisions and AI. */
  sync(now: number, state?: CordonState) {
    this.now = now
    for (const u of this.units) {
      const active = u.car.body.isEnabled()
      if (active !== u.siren) u.set(active ? (u.id >= blockStart ? 'block' : 'chase') : 'reserve', now)
    }
    if (!state || !this.blockActive) {
      this.block = undefined
      this.cordon = undefined
      return
    }
    const old = this.cordon
    if (
      !this.block ||
      !old ||
      old.ri !== state.ri ||
      old.s !== state.s ||
      old.dir !== state.dir ||
      old.side !== state.side
    )
      this.block = raceCordon(state, now)
    this.cordon = state
    for (const [i, o] of this.block.traps.entries()) {
      if (!(state.broken & (1 << i))) o.broken = -1
      else if (o.broken < 0) o.broken = 0 // no replay of a past impact on joining a room
    }
  }
}
