import { events, type Event, type Run } from '../race'
import { hideouts } from '../curbs'
import { closest, GPS, routeSegments } from '../roadGraph'
import { inYard } from './sites'
import type { Car } from '../physics'
import type { Pursuit } from './pursuit'

const contracts = [
  {
    id: 12,
    radar: 243,
    heat: 55,
    raceCeiling: 99,
    finishHeat: 105,
    credits: 1450,
    title: 'Берег под наблюдением',
  },
  // Let the field clear the tight mill junction before a second, longer pursuit.
  { id: 26, radar: 2097, heat: 85, raceCeiling: 499, finishHeat: 125, credits: 2600, title: 'Перехват у печей' },
] as const
type Contract = (typeof contracts)[number]
export const hotContract = (id: number) => contracts.find((c) => c.id === id)
export const hotStamp = (id: number) => 'Адреналин — ' + hotContract(id)!.title
export type HotPhase = 'grid' | 'race' | 'escape' | 'hide' | 'safe' | 'busted'

/** A separate local-only contract. Never mutate the course or complete its normal career entry. */
export class HotRun {
  phase: HotPhase = 'grid'
  finish?: { time: number; position: number }
  yard?: (typeof hideouts)[number]
  readonly gps = new GPS()
  private settled = false
  constructor(readonly contract: Contract) {}
  get postFinish() {
    return !!this.finish
  }
  get resolved() {
    return this.phase === 'safe' || this.phase === 'busted'
  }
  static for(event: Event) {
    const contract = hotContract(events.indexOf(event))
    return contract ? new HotRun(contract) : undefined
  }
  private guide(car: Car) {
    const origin = closest(car)
    let shortest = Infinity
    for (const yard of hideouts) {
      const d = routeSegments(origin, yard).reduce((n, edge) => n + edge.length, 0)
      if (d < shortest) {
        this.yard = yard
        shortest = d
      }
    }
    if (this.yard) this.gps.target(this.yard)
  }
  advance(run: Run, police: Pursuit, car: Car, now: number) {
    if (this.resolved) return
    if (this.phase === 'grid') {
      if (run.progress < this.contract.radar) return
      // The introductory coastal event sends a single patrol into a racing field;
      // the finish camera then requests a full-force pursuit in open streets.
      police.gateReport(now, this.contract.heat, 'Стартовый радар · экипаж выехал', this.contract.raceCeiling)
      this.phase = 'race'
    }
    const outcome = police.outcome
    // A contract owns its outcome. Roam must never pay this chase as ordinary income.
    if (outcome) police.outcome = undefined
    if (outcome?.busted) {
      this.phase = 'busted'
      return
    }
    if (this.phase === 'race' && run.done) {
      this.finish = { time: run.time, position: run.position }
      this.guide(car)
      // Both gates are public radar cameras. An earlier evasion is not an
      // omniscient position update; the finish camera actually saw the crossing.
      police.gateReport(now, this.contract.finishHeat, 'Финишный радар · скройся в укрытии')
      this.phase = 'escape'
    }
    if (this.postFinish) {
      this.gps.update(car, now)
      this.phase = police.active ? 'escape' : 'hide'
      if (!police.active && car.groundSpeed < 3.35 && inYard(car)) this.phase = 'safe'
    }
  }
  /** Idempotent per run and across successful replays/reloads of the same profile. */
  settle(profile: { credits: number; badges: string[]; escapes: number; arrests: number }) {
    if (this.settled || !this.resolved) return 0
    this.settled = true
    if (this.phase === 'busted') {
      profile.arrests++
      return 0
    }
    profile.escapes++
    const stamp = hotStamp(this.contract.id)
    if (profile.badges.includes(stamp)) return 0
    profile.badges.push(stamp)
    profile.credits += this.contract.credits
    return this.contract.credits
  }
}
