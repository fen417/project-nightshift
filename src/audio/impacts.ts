import type { RaceFurniture } from '../../shared/raceFurniture'
import type { Breakable } from '../../shared/police/sites'
import type { Car } from '../../shared/physics'
import type { Pursuit } from '../../shared/police/pursuit'
import { clamp } from '../../shared/roads'
import { ImpactCursor } from '../impact'
import { relative } from './city'
import { decode, RoadLoop } from './recordings'
import { filter, smooth, type Mixer } from './mixer'

const takes = ['dent-a', 'dent-b', 'crush-a', 'crush-b', 'shards', 'latch', 'jounce'] as const
type Take = (typeof takes)[number]

export class ImpactAudio {
  private samples = new Map<Take, AudioBuffer>()
  private cursor = new ImpactCursor()
  private nextAxle = 0
  private nextFlat = 0
  private airborneAt?: number
  private grounded = false
  private landingUntil = -1
  private onBridge?: boolean
  private lastBreak = -100
  private lastRoadside = -100
  private readonly slots: number[] = []
  private lastCrash = -100
  private lastFlat = -100
  private lastFall = -100
  private alternate = false
  private body
  private drag
  private side
  private nextHit = 0
  private previous = 0
  private signal = 0
  private nearby = new WeakMap<Car, number>()
  private nextDistant = 0
  constructor(private m: Mixer) {
    this.body = filter(m.buses.world, 13500)
    this.side = m.ctx.createStereoPanner()
    this.side.connect(this.body)
    this.drag = new RoadLoop(m, this.side, 'rattle', 250, 0.24)
    this.drag.prepare()
    for (const name of takes)
      void decode(m, name).then((b) => {
        if (b && !m.requests.signal.aborted) this.samples.set(name, b)
      })
  }
  reset(c?: Car) {
    this.cursor.reset(c)
    this.signal = c?.turnSignal?.lit ?? 0
    this.nearby = new WeakMap()
    this.nextDistant = 0
    this.nextAxle = this.nextFlat = this.nextHit = this.previous = 0
    this.lastBreak = this.lastRoadside = this.lastCrash = this.lastFlat = this.lastFall = -100
    this.airborneAt = this.onBridge = undefined
    this.grounded = false
    this.landingUntil = -1
    this.drag.set(0, 1, this.m.ctx.currentTime, 0.01)
  }
  private play(name: Take, level: number, rate: number, pan = 0, delay = 0) {
    const sample = this.samples.get(name)
    if (sample && level > 0.001) this.m.clip(this.body, sample, level, rate, pan, delay)
  }
  private traffic(c: Car, others: Car[], t: number) {
    // A two-car incident produces two reports. Play only the stronger one,
    // and leave the driver's own impacts to the close microphone.
    let best = 0,
      pan = 0,
      heavy = false
    for (const car of others) {
      if (car === c || !car.hitSerial) continue
      const serial = this.nearby.get(car)
      if (serial === car.hitSerial) continue
      this.nearby.set(car, car.hitSerial)
      if (!car.impact || !car.body.isEnabled() || t < this.nextDistant || t < this.nextHit) continue
      const p = relative(c, car)
      if (p.distance < 5 || p.distance > 50) continue
      const strength = (car.hitPeak * clamp((50 - p.distance) / 30)) / (1 + 0.086 * p.distance)
      if (strength <= best) continue
      best = strength
      heavy = car.hitPeak > 0.64
      pan = clamp(p.x / p.distance, -0.9, 0.9)
    }
    if (best > 0.033) {
      this.play(heavy ? 'crush-b' : 'dent-b', 0.84 * best, 0.89, pan)
      this.nextDistant = t + 0.21
    }
  }
  private roadside(c: Car, o?: Breakable) {
    const p = o ? relative(c, { ...o.point, y: o.site?.base ?? c.y }) : undefined
    const side = p ? clamp(p.x / Math.max(3, p.distance), -0.84, 0.84) : 0
    const gain = p ? clamp((16 - p.distance) / 12) : 1
    const force = o ? clamp(Math.hypot(o.vx ?? 0, o.vz ?? 0) / 25) : 1
    const level = gain * (0.56 + 0.44 * force)
    switch (o?.kind) {
      case 'cone':
      case 'bollard':
        this.play('jounce', 0.38 * level, o.kind === 'cone' ? 1.69 : 1.29, side)
        break
      case 'tyres':
        this.play('jounce', 0.71 * level, 0.77, side)
        this.play('jounce', 0.29 * level, 1.12, side, 0.17)
        break
      case 'sign':
        this.play('latch', 0.82 * level, 1.27, side)
        this.play('dent-b', 0.43 * level, 1.48, side, 0.68 - 0.34 * force)
        break
      case 'board':
        this.play('latch', 0.52 * level, 0.91, side)
        this.play('jounce', 0.4 * level, 1.38, side, 0.151)
        break
      default:
        this.play('latch', 0.84 * level, 1.17, side)
        this.play('dent-b', 0.48 * level, 1.29, side, 0.079)
    }
  }
  update(c: Car, others: Car[], cabin: boolean, bridge: boolean, police?: Pursuit, scenery?: RaceFurniture) {
    const t = this.m.ctx.currentTime,
      speed = c.groundSpeed
    smooth(this.body.frequency, cabin ? 2300 : 13500, t)
    const hit = this.cursor.read(c)
    // One attack for a pileup of small contacts, but let a major hit punch through.
    if (hit && (t >= this.nextHit || hit.strength > this.previous + 0.22)) {
      const { strength: k, kind } = hit
      const pan = 0.68 * hit.side
      this.alternate = !this.alternate
      const rate = 1.12 - 0.21 * k + 0.052 * Math.sin(t * 13)
      this.nextHit = t + 0.093
      this.previous = k
      if (kind === 'vertical') this.play('jounce', 0.56 + k, rate * 0.84, pan)
      else if (kind === 'scrape') this.play('latch', 0.39 + 0.46 * k, rate, pan)
      else {
        this.play(this.alternate ? 'dent-a' : 'dent-b', 0.32 + 0.86 * k, rate, pan)
        const crush = clamp((k - 0.35) / 0.54)
        this.play(this.alternate ? 'crush-b' : 'crush-a', 1.23 * crush, rate, pan * 0.72, 0.009)
        if (k > 0.82) this.play('shards', 0.53 * clamp((k - 0.82) / 0.18), rate * 1.07, pan * 0.86, 0.084)
      }
    }
    // Only the current contact can sustain the metal drag, even when driving away fast.
    const rubbing = c.scraping && speed > 2
    this.drag.set(
      rubbing ? 0.33 + 0.56 * clamp(speed / 30) : 0,
      0.74 + 0.68 * clamp(speed / 42),
      t,
      rubbing ? 0.024 : 0.052,
    )
    if (rubbing) smooth(this.side.pan, c.lastHit?.zone === 2 ? -0.74 : 0.74, t)
    // Cornering or braking can put almost half the car on one tyre.
    // A landing needs actual flight followed by compression of the car.
    const load = (c.loads[0] + c.loads[1] + c.loads[2] + c.loads[3]) / (c.spec.kg * 9.81)
    if (load < 0.04 && this.grounded) this.airborneAt ??= t
    // Touchdown and maximum spring compression can be several frames apart.
    if (load >= 0.24) {
      if (this.airborneAt !== undefined && t - this.airborneAt >= 0.12) this.landingUntil = t + 0.1
      this.airborneAt = undefined
      this.grounded = true
    }
    const landing = t <= this.landingUntil && load > 1.27
    if (hit || landing || t < this.nextHit) this.landingUntil = -1
    // Play the expansion joint only at a deck boundary, once per axle.
    // Spawning or seeking onto the deck does not count as a crossing.
    const joint = this.onBridge !== undefined && bridge !== this.onBridge
    this.onBridge = bridge
    if (!hit && t >= this.nextAxle && t >= this.nextHit) {
      if (landing) {
        this.play('jounce', 0.17 + 0.39 * clamp((load - 1.27) * 0.52), 0.94)
        this.nextAxle = t + 0.4
      } else if (joint && speed > 7 && load > 0.35) {
        const rate = 1.14 + 0.14 * clamp(speed / 42)
        this.play('jounce', 0.115, rate)
        this.play('jounce', 0.074, rate * 0.93, 0, 2.65 / speed)
        this.nextAxle = t + 0.55
      }
    }
    if (c.flats && speed > 1.5 && t >= this.nextFlat) {
      this.play('jounce', 0.17 + 0.16 * clamp(speed / 18), 1.24, c.flats & 5 ? -0.56 : 0.56)
      this.nextFlat = t + Math.max(0.105, 2.05 / speed)
    }
    const lit = c.turnSignal?.lit ?? 0
    if (lit !== this.signal && cabin)
      this.play('latch', lit ? 0.12 : 0.09, lit ? 2.72 : 2.23, 0.18 * (lit || this.signal))
    this.signal = lit
    if (!police || police.lastCrash === this.lastCrash) this.traffic(c, others, t)
    else
      for (const unit of police.units)
        if (unit.duty === 'wreck') this.nearby.set(unit.car, unit.car.hitSerial)
    if (scenery) {
      // Rewinding a replay must not replay all earlier collisions.
      if (this.lastRoadside > scenery.now + 0.001) this.lastRoadside = scenery.now
      scenery.streetIndex.collect(c.x, c.z, 16, this.slots)
      let nearest: Breakable | undefined,
        dist = 16 ** 2
      for (const i of this.slots) {
        const o = scenery.objects[i]
        if (o.broken < 0 || o.broken <= this.lastRoadside || scenery.now - o.broken > 0.29) continue
        const d = (o.point.x - c.x) ** 2 + (o.point.z - c.z) ** 2
        if (d < dist) {
          nearest = o
          dist = d
        }
      }
      if (nearest) {
        this.lastRoadside = Math.max(scenery.now, nearest.broken)
        this.roadside(c, nearest)
      }
    }
    if (!police) return
    if (police.lastBreak > this.lastBreak) {
      this.lastBreak = police.lastBreak
      this.roadside(c, police.lastObject)
    }
    if (police.lastFlat > this.lastFlat) {
      if (police.lastFlat - this.lastFlat > 0.44) this.play('dent-a', 0.94, 1.47)
      this.lastFlat = police.lastFlat
    }
    if (police.lastCrash > this.lastCrash) {
      this.lastCrash = police.lastCrash
      const unit = police.units.find((u) => u.duty === 'wreck' && u.since === police.lastCrash)
      if (unit) {
        const p = relative(c, unit.car),
          pan = clamp(p.x / Math.max(3, p.distance), -0.9, 0.9)
        const gain = clamp((88 - p.distance) / 60) / (1 + p.distance * 0.054)
        // A direct ram already has a full-strength impact at the driver's seat.
        if (t >= this.nextHit || this.previous < 0.5) this.play('crush-a', 1.21 * gain, 0.84, pan)
        if (t >= this.nextHit || this.previous <= 0.82) this.play('shards', 0.82 * gain, 0.83, pan, 0.117)
      }
    }
    const fall = police.lastFall
    if (fall && fall.at > this.lastFall) {
      this.lastFall = fall.at
      this.play('latch', 0.69, 0.68)
      for (let i = 0; i < 3; i++)
        this.play(
          i === 1 ? 'crush-b' : 'crush-a',
          1.05 - i * 0.21,
          0.74 - i * 0.07,
          (i - 1) * 0.36,
          0.31 + 0.53 * i,
        )
      this.play('shards', 0.62, 0.73, 0, 1.48)
    }
  }
}
