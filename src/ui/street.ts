import { events, type Kind } from '../../shared/race'
import type { Roam } from '../world/roam'
import { yards, contracts, forestStops, lumenSquare, places, starts, type Place } from '../world/venues'
import { northRoadStart, type Pose } from '../../shared/roads'
import type { Game } from '../game'
import { type Career, repair } from '../career'
import { icon, money } from './icons'
import { drawTerritories, forestView, overview } from './territoryMap'
import { rounds } from './career'
import { mapPanel } from './cityMap'
import { mapRaces } from './raceOptions'

function nearestStop({ x, z }: { x: number; z: number }) {
  const dist = (p: Place) => (p.point.x - x) ** 2 + (p.point.z - z) ** 2
  return forestStops.reduce((a, b) => (dist(a) < dist(b) ? a : b))
}

export class StreetUI {
  private view = overview()
  private mode?: Kind
  private claims = new WeakMap<Career['p'], number>()
  claim(c: Career, area: number) {
    this.claims.set(c.p, area)
  }
  private release?: () => void
  close() {
    this.release?.()
    this.release = undefined
  }
  chosen?: Place
  exit?: Pose
  // Pick a meeting in the visible region. Prefer the current selection when
  // removing a filter and the next career objective when returning to town.
  private races(g: Game, north: boolean, mode?: Kind) {
    const r = g.roam!
    const matches = mapRaces(north, mode)
    const next = r.career.next
    const preferred = this.chosen?.kind === 'race' ? this.chosen.id : next
    const id = matches.includes(preferred) ? preferred
      : matches.includes(next) ? next
      : matches.find(i => r.available(starts[i]) && !r.career.p.wins.includes(i)) ??
        matches.find(i => r.available(starts[i])) ?? matches[0]
    if (id === undefined) return
    this.mode = mode
    this.view = overview(north)
    this.show(g, starts[id])
  }
  constructor(
    private screen: (content: string, overlay: boolean) => void,
    private toast: (msg: string) => void,
    private page: (id: string) => void,
    private action: (key: string) => void,
  ) {}
  show(g: Game, at?: Place) {
    const fresh = !this.release
    this.close()
    this.toast('')
    const roam = g.roam!,
      car = g.session!.player
    g.suspend()
    this.page('map')
    if (
      !at &&
      !roam.delivery &&
      roam.pursuit?.active &&
      roam.destination?.kind !== 'hideout' &&
      roam.destination?.kind !== 'breaker'
    ) {
      const dist = (q: Place) => (q.point.x - car.x) ** 2 + (q.point.z - car.z) ** 2
      at = [...yards].sort((a, b) => dist(a) - dist(b))[0]
    }
    const fallback = roam.road >= northRoadStart ? nearestStop(car) : starts[roam.career.next]
    const chosen = (this.chosen =
      roam.destination && roam.delivery
        ? roam.destination
        : (at ?? roam.destination ?? roam.phone?.target ?? roam.pending ?? fallback))
    if (fresh) this.view = overview(chosen.ri >= northRoadStart)
    if (chosen.kind === 'race' && roam.available(chosen)) roam.career.p.selected = chosen.id
    if (fresh || chosen.kind !== 'race' || events[chosen.id].kind !== this.mode) this.mode = undefined
    this.screen(mapPanel(roam, chosen, car, this.mode), true)
    const select = document.querySelector<HTMLSelectElement>('.race-filter')
    if (select)
      select.onchange = () => {
        const north = this.view.zoom < 1 ? !!events[chosen.id].north : forestView(this.view)
        this.races(g, north, (select.value as Kind) || undefined)
        document.querySelector<HTMLSelectElement>('.race-filter')?.focus({ preventScroll: true })
      }
    this.release = drawTerritories(
      roam,
      car,
      chosen,
      (p) => this.show(g, p),
      this.view,
      this.claims.get(roam.career.p),
      (north) => {
        if (chosen.kind === 'landmark') {
          this.view = overview(north)
          this.show(g, north ? nearestStop(this.view) : lumenSquare)
        } else this.races(g, north, this.mode)
        document.querySelector<HTMLButtonElement>('.compass')?.focus({ preventScroll: true })
      },
    )
    this.claims.delete(roam.career.p)
    const focus = document.querySelector<HTMLElement>('.street-scroll .chosen')
    if (focus && !fresh && chosen.ri < northRoadStart)
      focus.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  visit(r: Roam, g: Game) {
    if (r.pursuit?.active) {
      this.toast('Сначала оторвитесь от полиции')
      return
    }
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
      const a = events[p.id].area
      if (r.career.streetChallenge(p.id)) this.action('crown.' + a)
      else this.action('run.' + p.id)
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
      r.update(g.session!.player, g.session!.time, true)
      this.visit(r, g)
      return true
    }
    if (!['map', 'stop'].includes(page)) return false
    if (code === 'races' && page === 'map' && !r.delivery) {
      this.races(g, forestView(this.view))
      return true
    }
    if (code === 'sector' && page === 'map' && !r.delivery) {
      this.mode = undefined
      const group = rounds(+arg)
      const id = group.includes(r.career.next)
        ? r.career.next
        : group.find((i) => r.career.open(i) && !r.career.p.wins.includes(i)) ?? group[0]
      if (id !== undefined) {
        this.view = overview()
        this.show(g, starts[id])
      }
      return true
    }
    let p = code === 'event' ? starts[+arg] : code === 'spot' ? places[+arg] : undefined
    if (code === 'landmarks') p = forestView(this.view) ? nearestStop(this.view) : lumenSquare
    if (p && !r.delivery) {
      if (this.view.zoom > overview(true).zoom) {
        this.view.x = p.point.x
        this.view.z = p.point.z
      } else if (this.view.zoom >= 1) this.view = overview(p.ri >= northRoadStart)
      this.show(g, p)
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
