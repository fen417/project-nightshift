import { type Build, models, stock, type Upgrade } from '../shared/catalog'
import { events, type Run } from '../shared/race'
import { read, write } from './settings'
export function initial() {
  return {
    credits: 6500,
    rep: 0,
    car: 0,
    cars: [stock()],
    wins: [] as number[],
    records: {} as Record<number, number>,
    badges: [] as string[],
  }
}
export type Profile = ReturnType<typeof initial>
export const cost = (b: Build, part: Upgrade) => [1050, 2450, 4900][b.mods[part]] ?? 0
export const repair = (b: Build) => Math.ceil(b.wear.reduce((a, n) => a + n * 340, 0))
export class Career {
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
  open(i: number) {
    const area = events[i].area
    if (i === events.length - 1) return this.victories(3) >= 2
    return area === 0 || this.victories(area - 1) >= 2
  }
  get next() {
    const i = events.findIndex((_, i) => this.open(i) && !this.p.wins.includes(i))
    return i < 0 ? events.length - 1 : i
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
    if (!run.done || i < 0 || !this.open(i)) throw Error('Invalid event')
    const first = win && !p.wins.includes(i)
    let credits = Math.floor(run.event.reward * (first ? 1 : win ? 0.32 : run.failed ? 0 : 0.11))
    const rep = first ? 100 + run.event.area * 20 : 0
    let badge = ''
    if (first) {
      p.wins.push(i)
      if (i === events.length - 1) badge = 'Свободный эфир'
      else if (this.victories(run.event.area) === 3) badge = 'Доминирование 0' + (run.event.area + 1)
      else if (p.wins.length === 1) badge = 'Первый сигнал'
      if (badge) {
        p.badges.push(badge)
        credits += 1500
      }
    }
    if (win) p.records[i] = Math.min(p.records[i] ?? Infinity, run.time)
    p.credits += credits
    p.rep += rep
    return { win, credits, rep, badge, first }
  }
  save() {
    return write('career-v1', this.p)
  }
}
export function loadCareer() {
  const p = read('career-v1', initial())
  if (
    !Array.isArray(p.cars) ||
    !p.cars.some((b) => b?.id === p.car && models[p.car]) ||
    !Array.isArray(p.wins) ||
    !p.wins.every((i) => events[i]) ||
    !Number.isFinite(p.credits)
  )
    return new Career()
  p.cars = p.cars.filter((b) => b && models[b.id]).map((b) => ({ ...stock(b.id), ...b }))
  return new Career(p)
}
