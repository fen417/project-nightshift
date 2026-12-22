import { GPS, closest } from '../../shared/roadGraph'
import { distance, roads, type Pose } from '../../shared/roads'
import type { Car } from '../../shared/physics'
import { type Career, repair } from '../career'
import { places, contracts, depots, stamp, type Place } from './venues'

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
  ) {}
  remember(p: Pose) {
    this.career.p.street = addressFor(p, this.road)
  }
  available(p: Place) {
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
  update(c: Car, time: number, interacting = false) {
    this.now = time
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
    const near = (p: Place) => distance(p.point, c)
    const dest = this.destination
    if (dest?.kind === 'pin' && near(dest) < 12) {
      this.set()
      this.toast('Вы на месте')
    }
    if (this.delivery || (this.destination && near(this.destination) < 15)) {
      this.pending =
        this.destination && this.destination.kind !== 'pin' && near(this.destination) < 15
          ? this.destination
          : undefined
    } else
      this.pending = places
        .filter((p) => this.available(p) && near(p) < 13)
        .sort((a, b) => near(a) - near(b))[0]
    for (const d of depots) {
      if (near(d) < 17 && !this.career.p.discovered.includes(d.id)) {
        this.career.p.discovered.push(d.id)
        if (!this.delivery) this.toast('Открыто · ' + d.label)
        this.save()
      }
    }
    if (time > this.saveAt + 45) {
      this.saveAt = time
      this.save()
    }
  }
}
