import { step, type Car } from '../physics'
import { angle, clamp, crossing, distance, mod, offset, roads, type Pose } from '../roads'
import { closest, lanePose } from '../roadGraph'
import { laneCentre, stopLine } from '../traffic/paths'
import { overlap } from '../traffic/spacing'
import type { Traffic } from '../traffic'
import { Unit, coverRadius, inPatrolField, lineOfSight, patrolSensor, policeUnit } from './unit'
import { ContactPressure } from './contactPressure'
import { boxContact, hitProps, resolveContact, StreetPropIndex } from './contact'
import { divisions } from './fleet'
import { heading, Search } from './search'
import {
  ahead,
  sideOf,
  inYard,
  beamContact,
  reserved,
  puncture,
  structures,
  streetItems,
  type Collapse,
  type Structure,
  type Block,
  type Breakable,
} from './sites'

export type Dispatch =
  | 'speed'
  | 'crash'
  | 'damage'
  | 'identify'
  | 'dispatch'
  | 'level'
  | 'spotted'
  | 'search'
  | 'evade'
  | 'bust'
  | 'disabled'
  | 'collapse'
  | 'reckless'
  | 'mess'
  | 'contact'
  | 'block'
  | 'breach'
  | 'spikes'
  | 'flat'
  | 'slow'
export type Phase = 'quiet' | 'pursuit' | 'search'
export interface Outcome {
  busted: boolean
  cleanPass?: boolean
  level: number
  disabled: number
  seconds: number
  credits: number
}

const rosters = [[0], [1, 0], [2, 1, 0], [3, 2, 1, 1], [4, 3, 2, 2, 1]]
const home = [
  { ri: 0, s: 294, dir: -1 },
  { ri: 3, s: 710, dir: 1 },
  { ri: 4, s: 515, dir: -1 },
  { ri: 10, s: 872, dir: 1 },
  { ri: 14, s: 1130, dir: 1 },
  { ri: 15, s: 2310, dir: -1 },
  { ri: 16, s: 1420, dir: 1 },
  { ri: 17, s: 1800, dir: -1 },
]
const shotLength = 0.87
const escapeScale = 3
export class Pursuit {
  readonly units: Unit[]
  readonly objects = streetItems()
  readonly streetIndex = new StreetPropIndex(this.objects, (c) => this.traffic.contacts.activate(c))
  readonly fallen = new Map<number, Collapse>()
  readonly cars: Car[] = []
  block?: Block
  cut?: Collapse
  lastFall?: Collapse
  phase: Phase = 'quiet'
  heat = 0
  // Dormant, per-build reputation supplied only by local free roam.
  // Never contributes to the quiet offence accumulator or restarts a pursuit.
  personalHeat = 0
  limit = 60
  observed = false
  arrest = 0
  unseen = 0
  searching = 0
  hiding = false
  disabled = 0
  started = 0
  now = 0
  nearest?: Unit
  nearestDistance = Infinity
  lastSeen: Pose
  private sweep?: Pose
  private search?: Search
  private seenAt = 0
  private pendingTier = 0
  notice = ''
  transmission = ''
  readonly signals: Dispatch[] = []
  private hold = false
  readonly pressure = new ContactPressure()
  private cleanPass = false
  private approachedGap = false
  private crossed = false
  get canBuildPressure() { return this.active && this.heat < this.heatCeiling && this.level < 5 }
  get street() {
    return this.road.ri
  }
  private emit(event: Dispatch) {
    if (this.signals.length < 24) this.signals.push(event)
  }
  until = 0
  lastBreak = -100
  lastObject?: Breakable
  private lastLightDamage = -100
  lastFlat = -100
  lastCrash = -100
  outcome?: Outcome
  private respawn = 0
  private dispatchAt = 0
  private standByUntil = 0
  private barrierAt = 0
  private road: ReturnType<typeof closest>
  private recovery = 0
  private speeding = 0
  private observeAt = 0
  private offenceAt = -10
  private reportSpeed = 0
  private roadAt = 0
  private notifyAt = 0
  private side = 1
  private sight?: Unit
  private sent = 0
  private heatCeiling = 499
  private reported = false
  private moving: Car[] = []
  private readonly sceneryActors: Car[] = []
  private returnTo = new Map<Unit, Pose>()
  get active() {
    return this.phase !== 'quiet'
  }
  get level() {
    return this.active ? Math.min(5, 1 + Math.floor(this.heat / 100)) : 0
  }
  get progress() {
    return this.cut ? clamp((this.now - this.cut.at) / shotLength) : 0
  }
  get searchRadius() {
    return 64 + this.level * 4
  }
  get searchTime() {
    return escapeScale * (9 + this.level * 2)
  }
  get loseTime() {
    return escapeScale * (2.6 + this.level * 0.46 + (this.reported ? 2 : 0))
  }
  get searchRate() {
    return this.hiding ? 5 : 1
  }
  get remaining() {
    return Math.max(
      0,
      Math.ceil(
        this.phase === 'search'
          ? (this.searchTime - this.searching) / this.searchRate
          : this.loseTime - this.unseen,
      ),
    )
  }
  get unitCount() {
    return this.units.filter((u) => u.duty === 'chase' || u.duty === 'block').length
  }
  get elapsed() {
    return this.active ? this.now - this.started : 0
  }
  constructor(
    readonly player: Car,
    readonly traffic: Traffic,
    wanted = 0,
    private readonly raceCars?: Car[],
  ) {
    this.road = closest(player)
    this.limit = roads[this.road.ri].speedLimit
    this.lastSeen = { x: player.x, z: player.z, yaw: player.yaw }
    this.units = [...home.map(() => 0), 0, 0, 1, 1, 2, 2, 2, 3, 4].map(
      (tier, id) => new Unit(player.world, player, id, tier),
    )
    this.cars = this.units.map((u) => u.car)
    if (!this.raceCars) this.patrol()
    this.respawn = 5
    if (wanted > 0) {
      this.heat = clamp(wanted, 1, 499)
      this.start('Розыск возобновлён')
    }
  }
  skip() {
    this.cut = undefined
  }
  say(text: string, duration = 2.7) {
    this.notice = text
    this.until = this.now + duration
  }
  private freeOfTraffic(p: Pose, gap: number) {
    return (
      !this.raceCars?.some((car) => car.body.isEnabled() && distance(car, p) < gap) &&
      !this.traffic.drivers.some((d) => distance(d.c, p) < gap) &&
      !this.units.some((u) => u.duty !== 'reserve' && distance(u.car, p) < gap)
    )
  }
  private clear(p: Pose, gap = 9) {
    return distance(p, this.player) > gap && this.freeOfTraffic(p, gap)
  }
  private patrol() {
    for (const [id, post] of home.entries()) {
      const u = this.units[id]
      if (u.duty !== 'reserve' || (this.now < u.since + 12 && u.since > 0)) continue
      const { ri, dir } = post,
        r = roads[ri]
      for (let k = 0; k < 18; k++) {
        const s = mod(post.s + 19 * k + Math.floor(this.now * 4), r.length)
        const p = lanePose({ ri, s, dir }, laneCentre(ri))
        if (
          s < stopLine + 3 ||
          s > r.length - stopLine - 3 ||
          crossing(p, 7) ||
          distance(p, this.player) < 160 ||
          !this.clear(p, 14)
        )
          continue
        u.place(p, 6, this.now, 'patrol')
        this.traffic.patrol(u.car, ri, s, dir, 9273 + id * 374 + this.sent)
        break
      }
    }
  }
  private activate(u: Unit) {
    if (u.duty === 'patrol') this.traffic.dispatch(u.car)
    u.set('chase', this.now)
    u.seen = true
    this.dispatchAt = this.now + 2.8
  }
  private start(reason: string, witness?: Unit, call: Dispatch = 'identify') {
    this.pressure.reset()
    this.cleanPass = false
    this.started = this.now
    this.phase = 'pursuit'
    this.heat = Math.max(1, this.heat)
    this.outcome = undefined
    this.disabled = this.sent = this.unseen = this.searching = this.arrest = 0
    this.hold = false
    this.pendingTier = 0
    this.reported = !witness
    this.emit(witness ? call : 'dispatch')
    this.barrierAt = this.now + 6
    this.dispatchAt = this.now
    this.remember()
    if (witness) this.activate(witness)
    else this.reinforce()
    this.say(reason, 3.4)
  }
  // Only used by a local hot run when a real validated timing gate is crossed.
  gateReport(time: number, heat: number, reason: string, ceiling = 499) {
    this.heatCeiling = ceiling
    this.now = time
    this.recovery = 0
    if (!this.active) {
      this.heat = heat
      this.start(reason)
    } else {
      const old = this.level
      this.heat = Math.max(this.heat, heat)
      this.phase = 'pursuit'
      this.remember()
      this.reported = !this.observed
      this.unseen = this.searching = 0
      this.dispatchAt = time
      if (this.level > old) this.escalate()
      this.say(reason)
    }
  }
  private remember() {
    this.sweep = undefined
    this.search = undefined
    this.reportSpeed = this.player.speed
    this.seenAt = this.now
    const p = this.lastSeen
    p.x = this.player.x
    p.z = this.player.z
    p.yaw = this.player.yaw
  }
  // Once sight is broken the lead unit checks the last known direction of
  // travel. A turn behind cover still works. No target follows a hidden car.
  private extrapolate() {
    if (Math.abs(this.reportSpeed) < 6) return
    const { ri, s, dir } = heading(this.lastSeen, this.reportSpeed)
    const road = roads[ri]
    const along = s + dir * clamp(Math.abs(this.reportSpeed) * 3.2, 24, 135)
    this.sweep = road.at(road.loop ? mod(along, road.length) : clamp(along, 3, road.length - 3))
    if (dir < 0) this.sweep.yaw = angle(this.sweep.yaw + Math.PI)
  }
  private close(busted: boolean) {
    const level = this.level,
      seconds = Math.floor(this.elapsed)
    const credits = busted
      ? -(180 + level * 120)
      : Math.min(2450, 100 * level + Math.min(10, this.disabled) * 80 + Math.min(400, seconds * 2))
    this.emit(busted ? 'bust' : 'evade')
    this.outcome = { busted, level, disabled: this.disabled, seconds, credits, ...(this.cleanPass ? { cleanPass: true } : {}) }
    this.phase = 'quiet'
    this.heat = this.speeding = this.unseen = this.searching = this.arrest = 0
    this.hiding = this.observed = false
    this.search = undefined
    this.sight = this.nearest = undefined
    this.nearestDistance = Infinity
    this.until = 0
    this.recovery = this.now + (busted ? 24 : 15)
    for (const u of this.units) if (u.siren) u.set('return', this.now)
    this.block = undefined
    this.player.flats = 0
  }
  private offence(points: number, reason: string, call: Dispatch = 'damage', witness = this.sight) {
    if (this.now < this.recovery) return
    this.offenceAt = this.now
    const before = this.level
    this.heat = Math.min(this.heatCeiling, this.heat + points)
    if (!before) {
      if (witness || this.heat >= 66) {
        // A car must first meet the original evidence gate. Familiar plates can
        // increase response, but never spawn a level 4/5 pursuit on first notice.
        const notoriety = Number.isFinite(this.personalHeat) ? clamp(this.personalHeat, 0, 499) : 0
        this.heat = Math.max(this.heat, Math.min(this.heatCeiling, 249, this.heat + notoriety))
        this.start(witness ? reason : 'Вызов по рации · ' + reason, witness, call)
      } else this.say(reason + ' · есть свидетели', 2.3)
    } else {
      if (this.phase === 'search' && points >= 18) {
        this.phase = 'pursuit'
        this.reported = true
        this.remember()
        this.unseen = this.searching = 0
        this.dispatchAt = this.now
        this.say('Шум выдал позицию')
      }
      if (this.level > before) this.escalate()
    }
  }
  private escalate() {
    this.pendingTier = this.level - 1
    this.dispatchAt = this.now
    this.barrierAt = Math.min(this.barrierAt, this.now + 3.5)
  }
  private announce() {
    if (!this.pendingTier || !this.units.some((q) => q.duty === 'chase' && q.tier === this.pendingTier))
      return
    this.emit('level')
    this.say('Подкрепление · ' + divisions[this.pendingTier].name)
    this.pendingTier = 0
  }
  private reinforce() {
    const team = rosters[this.level - 1]
    this.dispatchAt = this.now + 1.5
    const origin = this.lastSeen
    // Keep witnesses and the nearest cars on duty. Multiple patrols can
    // join at L1, and former block crews can temporarily overfill a team.
    const live = this.units.filter((u) => u.duty === 'chase')
      .sort((a, b) => Number(b.seen) - Number(a.seen) || distance(a.car, origin) - distance(b.car, origin))
    const need = [...team]
    const surplus: Unit[] = []
    for (const q of live) {
      const k = need.indexOf(q.tier)
      if (k >= 0) need.splice(k, 1)
      else surplus.push(q)
    }
    // Depart under power. Only release a full team's last substitute
    // once its replacement has actually found a clear entry.
    const release = (count: number) => {
      while (count-- > 0 && surplus.length) surplus.pop()!.set('return', this.now)
    }
    release(live.length - Math.max(2, team.length))
    this.announce()
    if (!need.length) return
    const u = need.map((tier) => this.units.find((q) => q.tier === tier && q.duty === 'reserve')).find(Boolean)
    if (!u) return
    const { ri, s, dir } = heading(origin, this.reportSpeed),
      r = roads[ri]
    const lead = this.sent % 3 === 1 && this.level >= 2
    for (const delta of [0, 14, 31, 49, 66, 78, 94, 115]) {
      const interception = (lead || delta > 90) && delta < 105
      const along = interception ? 88 + delta : -(this.sent === 0 ? 43 : 61) - delta
      let at = s + dir * along
      if (!r.loop && (at < 12 || at > r.length - 12)) continue
      at = mod(at, r.length)
      const p = lanePose(
        { ri, s: at, dir: interception ? -dir : dir },
        laneCentre(ri) * (this.sent % 2 ? 1 : -0.3),
      )
      if (crossing(p, 3) || !this.clear(p, 12) || distance(p, this.player) < 37) continue
      const speed = interception ? 12 : clamp(Math.abs(this.reportSpeed) + 4, 14, u.spec.pace * 0.85)
      u.place(p, speed, this.now, 'chase')
      if (live.length >= team.length) release(1)
      this.announce()
      this.sent++
      this.dispatchAt = this.now + clamp(7.3 - this.level * 0.77, 2.8, 6.9)
      return
    }
    // A short street can have no free approach. Use an existing patrol
    // on a connecting street instead of spawning inside a junction.
    const cruiser = this.units
      .filter((q) => q.duty === 'patrol')
      .sort((a, b) => distance(a.car, origin) - distance(b.car, origin))[0]
    if (live.length < team.length && cruiser && distance(cruiser.car, origin) < 225) this.activate(cruiser)
  }
  private roadblock() {
    this.barrierAt = this.now + 1.2
    const age = this.now - this.seenAt
    const speed = Math.abs(this.reportSpeed)
    // A report expires. Only clearance checks below can use the actual
    // position of a hidden driver, never the direction or distance of travel.
    if (this.block || speed < 6 || age > 8) return
    const { ri, s, dir } = heading(this.lastSeen, this.reportSpeed),
      r = roads[ri],
      w = r.halfWidth
    const length = clamp(speed * (4.7 + age), 122, 375)
    const pool = this.units
      .filter((u) => u.duty === 'reserve' && u.tier < this.level)
      .sort((a, b) => Math.abs(a.tier - 2) - Math.abs(b.tier - 2))
    if (!pool.length) return
    // In the denser city, the original ten samples can all fall near a
    // junction or a reserved driveway. Search a bounded extra stretch of
    // the reported street; do not relax any safety or hidden-player veto.
    for (let k = 0; k < 20; k++) {
      let at = s + dir * (length + 13 * k)
      if (!r.loop && (at < 28 || at > r.length - 28)) break
      at = mod(at, r.length)
      const point = lanePose({ ri, s: at, dir })
      if (
        reserved(ri, at, 19) ||
        crossing(point, 15) ||
        Math.abs(angle(r.at(at + 12).yaw - r.at(at - 12).yaw)) > 0.28 ||
        !this.freeOfTraffic(point, 12)
      )
        continue
      // Select a site from the report first. The live player may veto an
      // unsafe spawn, but must not steer dispatch down a different route.
      if (distance(point, this.player) < 95) return
      const gap = this.side * (w - 2.95)
      this.side *= -1
      // Always leave a marked, spike-free shoulder wide enough for any build.
      // A single broken barricade is another way through.
      const sign = Math.sign(gap)
      const blocked = 2 * w - 5.6
      const count = blocked >= 10.3 && pool.length >= 2 ? 2 : 1
      for (let j = 0; j < count; j++) {
        const q = offset(point, sign * (-w + 2.86 + j * 5.01))
        q.yaw = angle(point.yaw + sign * (Math.PI / 2 - 0.22 + j * 0.45))
        pool[j].place(q, 0, this.now, 'block')
      }
      const traps: Breakable[] = []
      const left = blocked - 5.01 * count
      const n = Math.max(1, Math.ceil(left / 2.2))
      for (let i = 0; i < n; i++) {
        const p = offset(point, sign * (-w + 5.01 * count + (left * (i + 0.5)) / n), -0.48)
        traps.push({ point: p, kind: 'barrier', broken: -1, dir: 1 })
      }
      const spikes =
        this.level >= 3
          ? { point: offset(point, sign * (-w + blocked * 0.5), -5.25), width: blocked }
          : undefined
      this.emit(spikes ? 'spikes' : 'block')
      this.approachedGap = false
      this.crossed = false
      this.block = { ri, s: at, point, dir, gap, width: w, traps, spikes, at: this.now }
      this.say(spikes ? 'Впереди шипы' : 'Впереди заслон')
      this.barrierAt = this.now + Math.max(14, 37 - this.level * 4.6)
      return
    }
  }
  get warning() {
    const b = this.block
    if (
      !b ||
      b.ri !== this.road.ri ||
      ahead(b.point, this.player) > 4 ||
      Math.cos(this.player.yaw - b.point.yaw) < 0.12
    )
      return undefined
    return { meters: Math.round(distance(this.player, b.point)), right: b.gap > 0, spikes: !!b.spikes }
  }
  private checkBlock() {
    const b = this.block
    if (!b) return
    const d = distance(b.point, this.player),
      age = this.now - b.at
    if (
      age > 24 ||
      (this.observed && d > 44 && ahead(b.point, this.player) > 20) ||
      (this.observed && this.road.ri !== b.ri && age > 6 && d > 90)
    ) {
      for (const u of this.units)
        if (u.duty === 'block') u.set(this.phase === 'pursuit' ? 'chase' : 'return', this.now)
      this.block = undefined
      return
    }
    if (d > 22) return
    const along = ahead(b.point, this.player)
    const inGap = Math.abs(sideOf(b.point, this.player) - b.gap) < 1.5 &&
      Math.cos(this.player.yaw - b.point.yaw) > 0.65 && !this.player.flats && this.player.collision < 1.5
    if (!this.crossed && along < 0) this.approachedGap = inGap && along > -20
    if (this.approachedGap && !inGap) this.approachedGap = false
    if (!this.crossed && along > 3) {
      if (this.approachedGap && inGap) { this.cleanPass = true; this.say('Чистый проход · отметка после отрыва') }
      this.crossed = true
      this.emit('breach')
    }
    if (b.spikes && puncture(this.player, b.spikes)) {
      if (this.now - this.lastFlat > 1) {
        this.emit('flat')
        this.say('Прокол · потеря сцепления')
      }
      this.lastFlat = this.now
    }
    this.hitObjects(b.traps, true)
  }
  private hitObjects(items: Breakable[], heavy = false) {
    const count =
      items === this.objects
        ? this.streetIndex.hit(this.player, this.now)
        : hitProps(this.player, items, this.now, heavy)
    if (!count) return
    this.lastBreak = this.now
    const at = Math.fround(this.now)
    const id = heavy ? undefined : this.streetIndex.indices.find((i) => items[i].broken === at)
    this.lastObject = id === undefined ? undefined : items[id]
    const kind = this.lastObject?.kind
    // A taper of light cones or several flexible posts in a single slide
    // counts as one minor incident, never a sequence of heavy crashes.
    const light = kind === 'cone' || kind === 'bollard' || kind === 'board' || kind === 'tyres'
    if (light) {
      if (this.now - this.lastLightDamage < 1.25) return
      this.lastLightDamage = this.now
    }
    if (!heavy && this.active) this.emit('mess')
    this.offence(heavy ? 24 : light ? 7 : 23, heavy ? 'Прорыв заслона' : 'Повреждение имущества')
  }
  private hitSupport(q: Structure, c: Car) {
    if (Math.abs(c.x - q.point.x) > 17 || Math.abs(c.z - q.point.z) > 17) return false
    for (const [foot, p] of q.feet.entries()) {
      const hit = boxContact(c, p, 0.54, 0.72, 1.64, undefined, step)
      if (!hit) continue
      if (!c.body.isDynamic()) this.traffic.contacts.activate(c)
      const broken = 0.5 * c.spec.kg * Math.max(0, hit.closing) ** 2 >= 26000
      resolveContact(c, hit, broken ? 375 : Infinity, 'support:' + q.id)
      if (!broken) continue
      const impact = {
        site: q,
        side: foot === 0 ? -1 : 1,
        dir: Math.sign(c.speed * Math.cos(c.yaw - q.point.yaw)) || 1,
        at: this.now,
      }
      this.fallen.set(q.id, impact)
      this.lastFall = impact
      if (c === this.player) {
        this.cut = impact
        this.lastBreak = this.now
        this.lastObject = undefined
        this.emit('collapse')
        this.offence(72, 'Обрушение конструкции')
      }
      return true
    }
    return false
  }
  private structures() {
    const c = this.player
    for (const q of structures) {
      const fall = this.fallen.get(q.id)
      if (fall) {
        const age = this.now - fall.at
        if (age > 100 && distance(c, q.point) > 170) this.fallen.delete(q.id)
        else if (age < 6.5) {
          const obstruct = (car: Car) => {
            const contact = beamContact(car, fall, age)
            if (!contact) return
            const unit = policeUnit(car)
            if (unit?.siren) {
              this.disable(unit, true)
              return
            }
            if (!car.body.isDynamic()) this.traffic.contacts.activate(car)
            resolveContact(car, contact, Infinity, 'gantry:' + q.id)
          }
          obstruct(c)
          for (const car of this.sceneryActors) obstruct(car)
        }
        continue
      }
      if (!this.hitSupport(q, c))
        for (const car of this.sceneryActors) if (this.hitSupport(q, car)) break
    }
    if (this.cut && this.progress >= 1) this.skip()
  }
  private disable(u: Unit, crushed: boolean) {
    u.health = 0
    u.set('wreck', this.now)
    const v = u.car.body.linvel(),
      loss = crushed ? 0.12 : 0.54
    u.car.body.setLinvel({ x: v.x * loss, y: 0, z: v.z * loss }, true)
    u.car.body.setAngvel({ x: 0, y: crushed ? 0.65 : 2.3, z: 0 }, true)
    u.car.build.wear[0] = 1
    this.disabled++
    this.emit('disabled')
    this.lastCrash = this.now
    this.standByUntil = Math.max(this.standByUntil, this.now + (crushed ? 6.3 : 3.7))
    this.offence(39, 'Разбит экипаж')
    this.say((crushed ? 'Под завалом' : 'Экипаж выведен') + ' · ×' + this.disabled)
  }
  private collisions() {
    const c = this.player
    let rammed = false
    for (const u of this.units) {
      if (!u.siren && u.duty !== 'patrol') continue
      const q = u.car
      if (this.now - u.lastHit < 0.53) continue
      const hit = (c.collision > 1.85 || q.collision > 1.85) && overlap(c, q, 0.34)
      if (hit && this.now >= this.recovery) {
        if (u.duty === 'patrol') {
          if (!this.active) this.start('Столкновение с патрулём', u)
          else this.activate(u)
        }
        rammed = true
        if (Math.hypot(c.speed, c.lateral) > 3.65 || c.collision > 6) {
          this.emit('reckless')
          this.offence(24, 'Таран')
        }
      }
      if (!u.siren) continue
      // A side hit is more damaging than an armoured head-on contact.
      // A police car can also wreck itself on a wall or in traffic.
      const side = Math.abs(Math.sin(c.yaw - q.yaw))
      const damage = hit
        ? Math.max(c.collision * 0.72, q.collision) * (1.05 + side * 0.85)
        : Math.max(0, q.collision - 3.6) * 0.68
      if (damage < 1.12) continue
      u.lastHit = this.now
      u.health -= damage / u.spec.armor
      if (u.health <= 0) this.disable(u, false)
      else if (hit) this.say('Таран · прочность экипажа ' + Math.round(u.health * 100) + '%', 1.45)
    }
    if (!rammed && c.collision > 2.75 && this.now - this.notifyAt > 0.72) {
      this.notifyAt = this.now
      const civilian = this.traffic.drivers.some((d) => !policeUnit(d.c) && overlap(c, d.c, 0.36))
      if (civilian && this.active) this.emit('contact')
      this.offence(
        Math.min(54, (civilian ? 19 : 8) + c.collision * 1.33),
        civilian ? 'ДТП' : 'Авария',
        'crash',
      )
    }
  }
  private scan() {
    const c = this.player
    this.observeAt = this.now + 0.1
    this.sight = this.nearest = undefined
    this.nearestDistance = Infinity
    this.hiding = this.active && Math.hypot(c.speed, c.lateral) < 3.35 && !!inYard(c)
    for (const u of this.units) {
      u.seen = false
      if (!u.siren && u.duty !== 'patrol') continue
      const d = distance(c, u.car),
        watch = u.duty === 'patrol'
      if (u.siren && d < this.nearestDistance) {
        this.nearest = u
        this.nearestDistance = d
      }
      if (this.hiding && d > coverRadius) continue
      const range = watch ? patrolSensor.radius : this.phase === 'search' ? this.searchRadius : 94 + this.level * 8
      if (d > range || (watch && !inPatrolField(u.car, c, d))) continue
      if (!lineOfSight(u.car, c, range)) continue
      u.seen = true
      if (this.active && watch && this.unitCount < Math.max(2, divisions[this.level - 1].count)) this.activate(u)
      if (!this.sight || d < distance(this.sight.car, c)) this.sight = u
    }
    this.observed = !!this.sight && this.now >= this.recovery
    if (this.nearestDistance <= coverRadius) this.hiding = false
  }
  private updateAlert() {
    const c = this.player
    const speed = Math.hypot(c.speed, c.lateral) * 3.6
    if (this.now >= this.roadAt) {
      this.roadAt = this.now + 0.16
      this.road = closest(c, this.road.ri)
      this.limit = roads[this.road.ri].speedLimit
    }
    const scanned = this.now >= this.observeAt
    if (scanned) this.scan()
    if (!this.active) {
      if (this.now - this.offenceAt > 6) this.heat = Math.max(0, this.heat - step * 2.85)
      this.speeding = this.observed && speed > this.limit + 12 ? this.speeding + step : 0
      if (this.speeding > 0.36)
        this.offence(
          clamp((speed - this.limit) * 0.58, 15, 72),
          'Превышение · ' + Math.round(speed) + ' / ' + this.limit + ' км/ч',
          'speed',
        )
      return
    }
    if (this.sight?.seen) {
      // Between sensor samples steer using the report, even when a
      // driver rounds a corner before the next line-of-sight check.
      if (scanned) this.remember()
      if (this.reported) this.emit('identify')
      this.reported = false
      if (this.phase === 'search') {
        this.emit('spotted')
        this.say('Снова в поле зрения')
      }
      this.phase = 'pursuit'
      this.unseen = this.searching = 0
      const before = this.level
      this.heat = Math.min(this.heatCeiling, this.heat + step * (1.53 + clamp((speed - this.limit) / 36, 0, 3.6)))
      if (this.canBuildPressure) {
        const beat = this.pressure.step(step, true, speed)
        if (beat) {
          this.heat = Math.min(this.heatCeiling, this.heat + beat.heat)
          this.say(beat.label + ' · давление розыска +' + beat.heat, 3)
        }
      }
      if (before < this.level) this.escalate()
    } else {
      this.sight = undefined
      if (this.unseen === 0) this.extrapolate()
      this.unseen += step
      if (this.phase === 'pursuit' && this.unseen >= this.loseTime) {
        this.phase = 'search'
        this.search = new Search(this.lastSeen, this.reportSpeed)
        this.emit('search')
        this.say('Оторвался · спрячься под зелёной крышей')
      }
    }
    const detained = speed < 7 && this.nearestDistance < 6.65 && !!this.nearest?.seen
    this.arrest = clamp(this.arrest + step * (detained ? 1 / 3.7 : -0.62))
    if (!this.hold && this.arrest > 0.17) {
      this.hold = true
      this.emit('slow')
    }
    if (this.arrest === 0) this.hold = false
    if (this.arrest >= 1) {
      this.close(true)
      return
    }
    if (this.phase === 'search') {
      this.searching += step * this.searchRate
      if (this.searching >= this.searchTime) this.close(false)
    } else if (this.observed || this.reported || this.unseen < 0.32) {
      if (this.now >= this.dispatchAt && this.now >= this.standByUntil) this.reinforce()
      if (this.level >= 2 && this.now >= this.barrierAt && this.now >= this.standByUntil) this.roadblock()
    }
  }
  before(wet: number) {
    this.moving.length = this.traffic.obstacles.length = 0
    for (const d of this.traffic.drivers) this.moving.push(d.c)
    for (const car of this.raceCars ?? []) if (car.body.isEnabled()) this.moving.push(car)
    for (const u of this.units) {
      if (u.duty === 'reserve' || u.duty === 'patrol') continue
      this.moving.push(u.car)
      if (u.duty === 'block' || u.duty === 'wreck' || Math.abs(u.car.speed) < 3)
        this.traffic.obstacles.push(u.car)
    }
    let role = 0
    for (const u of this.units) {
      const c = u.car
      if (u.duty === 'reserve' || u.duty === 'patrol') continue
      if (u.duty === 'block' || u.duty === 'wreck') {
        c.before({ gas: 0, steer: 0, hand: true, brake: Math.abs(c.speed) > 0.2 ? 1 : 0 }, wet)
      } else if (u.duty === 'return') {
        let dest = this.returnTo.get(u)
        if (!dest || distance(dest, c) < 8) {
          const loc = closest(c),
            r = roads[loc.ri]
          dest = r.at(loc.s + (Math.cos(c.yaw - r.at(loc.s).yaw) > 0 ? 85 : -85))
          this.returnTo.set(u, dest)
        }
        c.before(u.steer(this.now, dest, 10, this.moving, 0), wet)
      } else {
        const waypoint = this.search?.target(u, this.now)
        const target = waypoint ?? (!this.sight && role % 2 === 0 && this.sweep ? this.sweep : this.lastSeen)
        c.before(u.steer(this.now, target, this.sight ? this.reportSpeed : 0, this.moving, role++, !!waypoint), wet)
      }
    }
  }
  after(time: number) {
    this.now = time
    for (const u of this.units) {
      if (u.duty === 'reserve' || u.duty === 'patrol') continue
      u.car.after()
      const d = distance(u.car, this.player),
        age = time - u.since
      if (
        (u.duty === 'return' && (d > 175 || (age > 16 && d > 35 && !lineOfSight(u.car, this.player, 175)))) ||
        (u.duty === 'wreck' && (age > 9 || d > 130)) ||
        (u.duty === 'chase' && this.observed && d > 174 && age > 4)
      ) {
        this.returnTo.delete(u)
        u.set('reserve', time)
      }
    }
    this.updateAlert()
    this.collisions()
    this.hitObjects(this.objects)
    // Rivals, police and nearby ambient drivers interact with the same prop
    // instance. Their incidents are not the player's property-damage crime.
    const actors = this.sceneryActors
    actors.length = 0
    for (const c of this.raceCars ?? []) if (c !== this.player && c.body.isEnabled()) actors.push(c)
    for (const u of this.units)
      if (u.duty !== 'reserve' && u.duty !== 'patrol' && u.car.body.isEnabled()) actors.push(u.car)
    for (const d of this.traffic.drivers) {
      const c = d.c
      if (Math.abs(c.x - this.player.x) < 150 && Math.abs(c.z - this.player.z) < 150 && c.body.isEnabled())
        actors.push(c)
    }
    for (const c of actors) this.streetIndex.hit(c, time)
    this.structures()
    this.checkBlock()
    if (this.now >= this.respawn) {
      if (!this.active && !this.raceCars) this.patrol()
      this.respawn = this.now + 5
      for (const o of this.objects)
        if (o.broken >= 0 && this.now - o.broken > 75 && distance(o.point, this.player) > 160) o.broken = -1
    }
  }
}
