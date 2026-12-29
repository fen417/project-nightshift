import { canSwitchPoliceCar } from './policeCareer'
import { type Build, models, stock, type Upgrade } from '../shared/catalog'
import { kings, crownEvents } from '../shared/streetKings'
import { challenges } from '../shared/challenges'
import { districts, events, finale, optionalRace, rivalCount, type Run } from '../shared/race'
import { districtGoals, districtQualification } from './careerKings'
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
    return this.p.wins.filter((i) => !optionalRace(events[i]) && events[i].area === area).length
  }
  qualifying(area: number) { return districtQualification(this.p.wins, area) }
  // Return the exact first win that transferred the district. Radio,
  // SMS and rewards replay this same history even after save migration.
  captureEvent(area: number) {
    const stamp = this.p.crowns.find(q => q.area === area)
    // Supplemental duels don't occupy an old event ID.
    return !stamp ? undefined : stamp.inherited ? this.p.wins[stamp.after - 1] : area === 3 ? finale : -1 - area
  }
  controls(area: number) { return this.captureEvent(area) !== undefined }
  needsRival(area: number) {
    return !this.controls(area) && this.qualifying(area).ready && this.areaOpen(area)
  }
  // The duel shares a real street meeting place, but never steals the original
  // race's ID. The atlas keeps an explicit quick start for each of the two.
  streetChallenge(id: number) {
    const area = events[id]?.area
    return area !== undefined && kings[area].anchor === id && this.needsRival(area) ? kings[area] : undefined
  }
  challengeOpen(area: number) {
    return !!kings[area] && this.areaOpen(area) && (this.controls(area) || this.qualifying(area).ready)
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
    if (optionalRace(e)) return true
    if (i === finale) return this.challengeOpen(3)
    return this.areaOpen(e.area)
  }
  get next() {
    // Go straight to the next opponent when a territory changes hands.
    const call = kings.findIndex((_,area) => this.needsRival(area))
    if (call >= 0) return kings[call].anchor
    const left = events.map((_, j) => j).filter((i) => this.open(i) && !this.p.wins.includes(i))
    // If six different finishes still lack a grid victory, route to a race that counts.
    const short = districts.findIndex((_, a) => {
      if (!this.areaOpen(a) || this.controls(a)) return false
      const q = this.qualifying(a)
      return q.wins >= districtGoals.wins && q.rivals < districtGoals.rivals
    })
    const grid = short < 0 ? undefined : left.find(i =>
      i !== finale && !optionalRace(events[i]) && events[i].area === short && rivalCount(events[i]) > 0)
    return (
      grid ?? left.find((i) => !optionalRace(events[i]) && !this.controls(events[i].area)) ??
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
    if (!m || m.rep > this.p.rep || !canSwitchPoliceCar(this.p, id)) return false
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
    if (rivalCount(run.event) > 0 && run.careerRivals < 1) throw Error('Missing career opponents')
    const area = run.event.area
    if (run.event.crown && run.event !== crownEvents[area]) throw Error('Invalid district duel')
    if (run.event.crown && area < 3) {
      if (!run.done || !this.challengeOpen(area) || this.awarded.has(run) || !(run.time > 0)) throw Error('Invalid district duel')
      const p = this.p, win = !run.failed && run.position === 1
      const old = p.crowns.find(q => q.area === area), first = win && !old
      const prior = old?.best || 0
      const access = events.map((_, j) => this.open(j))
      this.awarded.add(run)
      p.races++
      p.topSpeed = Math.max(p.topSpeed, Math.round(run.peak))
      if (first) p.crowns.push({area, after:p.wins.length, best:run.time})
      else if (win && old) old.best = prior ? Math.min(prior,run.time) : run.time
      const credits = first ? run.event.reward : 0
      p.credits += credits
      p.selected = win ? this.next : kings[area].anchor
      return {captured:first,win,credits,rep:0,badge:'',first,prior,bonus:0,
        unlocks:events.flatMap((_,j) => !access[j] && this.open(j) ? [j] : []),showroom:[] as string[]}
    }
    const p = this.p,
      i = run.event.crown ? finale : events.indexOf(run.event),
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
      if (i === finale) {
        badge = 'Свободный эфир'
        if (!p.crowns.some(q => q.area === 3)) p.crowns.push({area:3, after:p.wins.length, best:run.time})
      }
      else if (!optionalRace(run.event) && this.victories(run.event.area) === 3) badge = 'Доминирование 0' + (run.event.area + 1)
      else if (p.wins.length === 1) badge = 'Первый сигнал'
      if (badge) {
        p.badges.push(badge)
        credits += 1500
      }
    }
    if (win) {
      if (i === finale) { const claim=p.crowns.find(q=>q.area===3); if (claim) claim.best=claim.best ? Math.min(claim.best, run.time) : run.time }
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
