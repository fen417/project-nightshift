import { type Build, models, stock, type Upgrade } from '../shared/catalog'
import { challenges } from '../shared/challenges'
import { districts, events, finale, rivalCount, type Run } from '../shared/race'
import { fresh as initial } from './profiles/codec'
export { initial }
export type { Profile } from './profiles/codec'
export const cost = (b: Build, part: Upgrade) => [1050, 2450, 4900][b.mods[part]] ?? 0
export const repair = (b: Build) => Math.ceil(b.wear.reduce((a, n) => a + n * 340, 0))
export class Career {
  private awarded = new WeakSet<Run>()
  constructor(public p = initial()) {}
  get build() {
    return this.p.cars.find((b) => b.id === this.p.car)!
  }
  owned(id: number) {
    return this.p.cars.some((b) => b.id === id)
  }
  victories(area: number) {
    return this.p.wins.filter((i) => events[i].area === area).length
  }
  // Return the exact first win that transferred the district. Radio,
  // SMS and rewards replay this same history even after save migration.
  captureEvent(area: number) {
    let count = 0
    let beaten = this.p.legacyDistricts.includes(area)
    for (const id of this.p.wins) {
      const event = events[id]
      if (event.area !== area) continue
      if (rivalCount(event)) beaten = true
      if (++count >= 2 && beaten) return id
    }
    return undefined
  }
  controls(area: number) {
    return this.captureEvent(area) !== undefined
  }
  needsRival(area: number) {
    return this.victories(area) > 0 && !this.p.legacyDistricts.includes(area) &&
      !this.p.wins.some((i) => events[i].area === area && rivalCount(events[i]))
  }
  get territory() {
    return districts.reduce((n, _, a) => n + Number(this.controls(a)), 0)
  }
  areaOpen(area: number) {
    return area === 0 || this.controls(area - 1)
  }
  open(i: number) {
    const e = events[i]
    if (!e) return false
    if (i === finale) return this.controls(3)
    return this.areaOpen(e.area)
  }
  get next() {
    // Go straight to the next opponent when a territory changes hands.
    const left = events.map((_, j) => j).filter((i) => this.open(i) && !this.p.wins.includes(i))
    return (
      left.find((i) => this.needsRival(events[i].area) && rivalCount(events[i])) ??
      left.find((i) => !this.controls(events[i].area)) ??
      (left.includes(finale) ? finale : (left[0] ?? finale))
    )
  }
  pay(price: number, change: () => void) {
    if (!(price >= 0 && price <= this.p.credits)) return false
    this.p.credits -= price
    change()
    return true
  }
  select(id: number) {
    const m = models[id]
    if (!m || m.rep > this.p.rep) return false
    if (this.owned(id)) {
      this.p.car = id
      return true
    }
    return this.pay(m.price, () => {
      this.p.cars.push(stock(id))
      this.p.car = id
    })
  }
  improve(part: Upgrade) {
    const amount = cost(this.build, part)
    return amount > 0 && this.pay(amount, () => this.build.mods[part]++)
  }
  fix() {
    return this.pay(repair(this.build), () => (this.build.wear = [0, 0, 0, 0]))
  }
  complete(run: Run) {
    const p = this.p,
      i = events.indexOf(run.event),
      win = !run.failed && run.position === 1
    if (!run.done || i < 0 || !this.open(i) || this.awarded.has(run)) throw Error('Invalid event')
    this.awarded.add(run)
    const prior = p.records[i]
    const bonus = win && !p.bonuses.includes(i) && challenges[i].qualifies(run) ? challenges[i].prize : 0
    const access = events.map((_, j) => this.open(j))
    const previousRep = p.rep
    p.topSpeed = Math.max(p.topSpeed, Math.round(run.peak))
    p.races++
    if (run.event.kind === 'drift') p.driftBest = Math.max(p.driftBest, Math.round(run.score))
    const first = win && !p.wins.includes(i)
    let credits = Math.floor(run.event.reward * (first ? 1 : win ? 0.32 : run.failed ? 0 : 0.11))
    const rep = first ? 100 + run.event.area * 20 : 0
    let badge = ''
    if (first) {
      p.wins.push(i)
      if (i === finale) badge = 'Свободный эфир'
      else if (this.victories(run.event.area) === 3) badge = 'Доминирование 0' + (run.event.area + 1)
      else if (p.wins.length === 1) badge = 'Первый сигнал'
      if (badge) {
        p.badges.push(badge)
        credits += 1500
      }
    }
    if (win) {
      if (!prior || run.time < prior) {
        p.records[i] = run.time
        p.sections[i] = [...run.splits]
      }
      if (run.score) p.scores[i] = Math.max(p.scores[i] ?? 0, run.score)
      if (bonus) {
        p.bonuses.push(i)
        credits += bonus
      }
    }
    p.credits += credits
    p.rep += rep
    p.selected = win ? this.next : i
    const unlocks = events.map((_, j) => j).filter((j) => !access[j] && this.open(j))
    const showroom = models.filter((m) => m.rep > previousRep && m.rep <= p.rep).map((m) => m.name)
    const captured = first && this.captureEvent(run.event.area) === i
    return { captured, win, credits, rep, badge, first, prior, bonus, unlocks, showroom }
  }
}
