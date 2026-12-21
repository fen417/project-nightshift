import type { Roam } from '../world/roam'
import { contracts, places, starts, type Place } from '../world/venues'
import type { Pose } from '../../shared/roads'
import type { Game } from '../game'
import { repair } from '../career'
import { icon, money } from './icons'
import { cityPlan, mapPanel } from './cityMap'

export class StreetUI {
  chosen?: Place
  exit?: Pose
  constructor(
    private screen: (content: string, overlay: boolean) => void,
    private toast: (msg: string) => void,
    private page: (id: string) => void,
    private action: (key: string) => void,
  ) {}
  show(g: Game, at?: Place) {
    this.toast('')
    const roam = g.roam!,
      car = g.session!.player
    g.suspend()
    this.page('map')
    const chosen = (this.chosen =
      roam.destination && roam.delivery
        ? roam.destination
        : (at ?? roam.destination ?? roam.pending ?? starts[roam.career.next]))
    this.screen(mapPanel(roam, chosen), true)
    cityPlan(roam, car, chosen, (p) => this.show(g, p))
    const focus = document.querySelector<HTMLElement>('.street-scroll .chosen')
    if (focus) {
      const scroller = focus.parentElement!
      if (scroller.scrollWidth > scroller.clientWidth)
        scroller.scrollLeft = focus.offsetLeft - scroller.offsetLeft
      else scroller.scrollTop = focus.offsetTop - scroller.offsetTop
    }
  }
  visit(r: Roam, g: Game) {
    const p = r.pending
    if (!p || !r.available(p)) return
    if (!r.stopped) {
      this.toast('Снизьте скорость до 12 км/ч')
      return
    }
    if (r.delivery) {
      r.arrive()
      return
    }
    if (p.kind === 'job') {
      r.start(p)
      return
    }
    if (p.kind === 'race') {
      this.action('run.' + p.id)
      return
    }
    if (p.kind === 'shop' || p.kind === 'station') {
      g.suspend()
      this.page('stop')
      const jobs = places.filter((q) => q.kind === 'job' && contracts[q.id].route[0] === p.id)
      const amount = repair(r.career.build)
      this.screen(
        `<section class="panel center"><h3>${p.detail}</h3><h2>${p.label}</h2>
        <p>На счету　${money(r.career.p.credits)}</p>
        <div class="actions">
        ${p.kind === 'shop' ? `<button class="primary" data-act="workshop">В гараж ${icon('go')}</button>` : `<button class="primary" data-act="service" ${amount ? '' : 'disabled'}>${amount ? 'Ремонт　' + money(amount) : 'Кузов в порядке'}</button>`}
        ${jobs.map((q) => `<button class="ghost" data-act="spot.${places.indexOf(q)}">Заказ · ${q.label}</button>`).join('')}
        <button class="ghost" data-act="resume">На дорогу</button>
        </div></section>`,
        true,
      )
    }
  }
  act(page: string, g: Game, code: string, arg: string) {
    const r = g.roam
    if (!r) return false
    if (code === 'map' && (page === 'drive' || page === 'pause')) {
      this.show(g)
      return true
    }
    if (page === 'drive' && code === 'use') {
      this.visit(r, g)
      return true
    }
    if (!['map', 'stop'].includes(page)) return false
    if (code === 'spot' && places[+arg] && !r.delivery) {
      this.show(g, places[+arg])
      return true
    }
    if (page === 'map') {
      if (code === 'abandon' && r.delivery) r.cancel('Заказ снят')
      else if (code === 'route' && !r.delivery && this.chosen && r.available(this.chosen)) {
        r.set(this.chosen)
        this.toast('Маршрут · ' + this.chosen.label)
      } else if (code === 'clear' && !r.delivery) r.set()
      else return false
    } else {
      const p = r.pending
      if (!p || !r.stopped) return false
      if (code === 'service' && p.kind === 'station') r.service(p)
      else if (code === 'workshop' && p.kind === 'shop') {
        const { x, z, yaw } = g.session!.player
        this.exit = { x, z, yaw }
        this.action('garage')
        return true
      } else return false
    }
    r.update(g.session!.player, g.session!.time)
    this.action('resume')
    return true
  }
}
