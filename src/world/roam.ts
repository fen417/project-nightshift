import { coolPoliceBook, policeRecord, recordPursuit } from '../policeCareer'
import { awardPoliceMilestones } from '../policeMilestones'
import { fileChase } from '../fame'
import { Phone } from './sms'
import type { Pursuit } from '../../shared/police/pursuit'
import { forecourts, insideForecourt } from '../../shared/forecourts'
import { GPS, closest } from '../../shared/roadGraph'
import { distance, roads, type Pose } from '../../shared/roads'
import type { Car } from '../../shared/physics'
import { type Career, repair } from '../career'
import { escapePlace, places, contracts, depots, stamp, type Place } from './venues'

export function addressFor(p: Pose, road = -1) {
  const { ri, s } = closest(p, road)
  const dir = Math.cos(roads[ri].at(s).yaw - p.yaw) < 0 ? -1 : 1
  return { ri, s, dir }
}
interface Delivery {
  id: number
  cargo: number
  deadline: number
}
export class Roam {
  pursuit?: Pursuit
  phone?: Phone
  private lastHeat = 0
  private previousDistance = 0
  private previousActive = false
  private consumed = new WeakSet<object>()
  private cool(c: Car, distance?: number) {
    if (distance === undefined || !Number.isFinite(distance) || distance < 0) return
    const traveled = Math.max(0, distance - this.previousDistance)
    this.previousDistance = distance
    const s = this.pursuit
    if (!s) return
    const active = s.active || !!s.outcome
    if (!active && !this.previousActive) coolPoliceBook(this.career.p, c.build.id, traveled)
    this.previousActive = active
  }
  private police() {
    const s = this.pursuit
    if (!s) return
    const p = this.career.p
    if (!s.active && !s.outcome) s.heat = policeRecord(p, s.player.build.id).heat
    p.wanted = s.active ? Math.max(1, Math.floor(s.heat)) : 0
    if (s.active) {
      // The profile is exclusively local and cannot switch its active build
      // until the authoritative free-roam police outcome is consumed.
      p.wantedCar = s.player.build.id
      p.maxHeat = Math.max(p.maxHeat, s.level)
      if (this.lastHeat !== s.level) {
        this.lastHeat = s.level
        this.save()
      }
    }
    if (!s.active) delete p.wantedCar
    if (!s.outcome) return
    const outcome = s.outcome
    s.outcome = undefined
    if (this.consumed.has(outcome)) return
    this.consumed.add(outcome)
    const id = s.player.build.id
    const { busted, level, credits, disabled } = outcome
    const record = recordPursuit(p, id, outcome)
    this.lastHeat = 0
    if (!record) { // invalid completed evidence; clear transient pursuit, but award nothing
      this.save()
      return
    }
    const report = fileChase(p, id, outcome)
    s.heat = record.heat
    const amount = Math.max(-p.credits, credits)
    p.credits += amount
    p.takedowns += disabled
    if (busted) {
      p.arrests++
      if (this.delivery) this.cancel('Задержание · заказ сорван')
    } else {
      p.escapes++
      const badge = level === 5 ? 'Легенда розыска' : 'Невидимка'
      if (!p.badges.includes(badge)) p.badges.push(badge)
    }
    // Existing payouts are applied first; the added milestone award respects
    // the remaining balance / reputation cap and writes each stamp only once.
    const milestone = !busted ? awardPoliceMilestones(p, id, outcome) : undefined
    if (this.destination && escapePlace(this.destination)) this.set()
    s.say(
      (busted ? 'Задержан · штраф ' : 'Погоня окончена · +') +
        Math.abs(amount) +
        ' CR · выведено ' +
        disabled + (report.gained ? ' · известность +' + report.gained : '') +
        (report.credits ? ' · ' + report.calls.join(', ') + ' +' + report.credits + ' CR' : '') +
        (milestone?.calls.length ? ' · ' + milestone.calls.join(', ') + ' +' + milestone.credits + ' CR' : ''),
      5,
    )
    this.save()
  }
  gps = new GPS()
  destination?: Place
  delivery?: Delivery
  pending?: Place
  road = 0
  now = 0
  stopped = false
  private sample = -1
  private saveAt = 0
  constructor(
    readonly career: Career,
    private toast: (message: string) => void,
    private save: () => void,
    story = false,
  ) {
    if (story) this.phone = new Phone(career, save)
  }
  remember(p: Pose) {
    this.career.p.street = addressFor(p, this.road)
  }
  available(p: Place) {
    if (p.kind === 'breaker') return !this.pursuit?.fallen.has(p.id)
    if (p.kind === 'race') return this.career.open(p.id)
    return true
  }
  reward(id: number) {
    const amount = contracts[id].pay
    return this.career.p.jobs.includes(stamp(id)) ? Math.floor(amount * 0.25) : amount
  }
  set(p?: Place) {
    if (p?.kind === 'race' && this.available(p)) this.career.p.selected = p.id
    this.destination = p
    this.gps.target(p)
    this.sample = -1
    this.pending = undefined
  }
  start(p: Place) {
    if (this.delivery || p.kind !== 'job' || this.pending !== p || !this.stopped) return false
    const spec = contracts[p.id]
    this.delivery = { id: p.id, cargo: 1, deadline: this.now + spec.time }
    this.set(depots[spec.route[1]])
    this.toast('Заказ принят · ' + spec.name)
    return true
  }
  cancel(reason: string) {
    this.delivery = undefined
    this.set()
    this.toast(reason)
  }
  service(p: Place) {
    if (this.delivery || p.kind !== 'station' || this.pending !== p || !this.stopped) return false
    const price = repair(this.career.build)
    if (!price) {
      this.toast('Кузов в порядке')
      return true
    }
    if (!this.career.fix()) {
      this.toast('Недостаточно кредитов на ремонт')
      return false
    }
    this.toast('Кузов восстановлен · −' + price + ' CR')
    this.save()
    return true
  }
  arrive() {
    if (!this.delivery || !this.stopped || this.pending !== this.destination) return
    const job = this.delivery,
      spec = contracts[job.id]
    if (job.deadline < this.now) return
    if (++job.cargo === spec.route.length) {
      const pay = this.reward(job.id),
        key = stamp(job.id)
      const p = this.career.p
      if (!p.jobs.includes(key)) p.jobs.push(key)
      p.credits += pay
      if (contracts.every((_, i) => p.jobs.includes(stamp(i))) && !p.badges.includes('Ночной курьер'))
        p.badges.push('Ночной курьер')
      this.cancel('Доставлено · +' + pay + ' CR')
      this.save()
    } else {
      this.set(depots[spec.route[job.cargo]])
      this.toast('Груз принят · Дальше ' + this.destination!.label)
    }
  }
  update(c: Car, time: number, interacting = false, odometer?: number) {
    this.now = time
    this.cool(c, odometer)
    // Consume before evaluating rewards or saving the finished outcome.
    this.police()
    if (this.delivery) {
      if (time > this.delivery.deadline) this.cancel('Время доставки истекло')
      else if (contracts[this.delivery.id].fragile && c.impact > 0.15)
        this.cancel('Груз повреждён · Заказ сорван')
    }
    this.gps.update(c, time)
    this.stopped = Math.hypot(c.speed, c.lateral) <= 12 / 3.6
    // Button presses must use the current position, including directly
    // after a reset or on the boundary of two nearby starts.
    if (!interacting && time < this.sample) return
    this.sample = time + 0.1
    this.road = closest(c, this.road).ri
    // Keep the existing GPS entrance and discovery radius on approach.
    // Past the pumps the road waypoint can be over twenty metres behind.
    const near = (p: Place) => {
      const depot =
        p.kind === 'job'
          ? contracts[p.id].route[0]
          : p.kind === 'shop' || p.kind === 'station'
            ? p.id
            : undefined
      return depot !== undefined && insideForecourt(forecourts[depot], c.x, c.z) ? 0 : distance(p.point, c)
    }
    const dest = this.destination
    if (
      dest &&
      escapePlace(dest) &&
      ((dest.kind === 'hideout' && near(dest) < 5) ||
        (dest.kind === 'breaker' && (!this.available(dest) || near(dest) < 8)))
    ) {
      this.set()
      if (!this.pursuit?.active)
        this.toast(
          dest.kind === 'hideout'
            ? 'Укрытие · ' + dest.label
            : 'Сбейте оранжевую опору на скорости от 24 км/ч',
        )
    }
    if (dest && (dest.kind === 'pin' || dest.kind === 'landmark') && near(dest) < 12) {
      this.set()
      this.toast(dest.kind === 'landmark' ? 'Вы на месте · ' + dest.label : 'Вы на месте')
    }
    if (this.pursuit?.active) this.pending = undefined
    else if (this.delivery || (this.destination && near(this.destination) < 15)) {
      this.pending =
        this.destination &&
        !escapePlace(this.destination) &&
        this.destination.kind !== 'pin' && this.destination.kind !== 'landmark' &&
        near(this.destination) < 15
          ? this.destination
          : undefined
    } else
      this.pending = places
        .filter((p) => p.kind !== 'landmark' && !escapePlace(p) && this.available(p) && near(p) < 13)
        .sort((a, b) => near(a) - near(b))[0]
    for (const d of depots) {
      if (near(d) < 17 && !this.career.p.discovered.includes(d.id)) {
        this.career.p.discovered.push(d.id)
        if (!this.delivery && !this.pursuit?.active) this.toast('Открыто · ' + d.label)
        this.save()
      }
    }
    if (time > this.saveAt + 45) {
      this.saveAt = time
      this.save()
    }
  }
}
