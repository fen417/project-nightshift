import { driverName } from '../../shared/challenges'
import type { Session } from '../../shared/session'
import type { Link } from '../client'
import { gapUnit, standingsRows, type Entrant } from './raceStandingsModel'
import './raceStandings.css'

export const raceStack = `<div class="race-stack"><aside id="position"></aside>
<section class="race-standings" aria-label="Позиции участников и отрыв относительно вас">
  <header><span>УЧАСТНИКИ</span><span class="race-gap-unit" title="Отрыв относительно вас: + впереди, − позади"></span></header>
  <ol class="race-standings-list"></ol>
</section><div id="split"></div></div>`

export class RaceStandings {
  private list: HTMLOListElement
  private caption: HTMLElement
  private lastStamp = -Infinity
  private lastKey = ''
  constructor(
    private root: HTMLElement,
    private playerName = 'Вы',
    private onlineNames?: readonly string[],
  ) {
    this.list = root.querySelector<HTMLOListElement>('.race-standings-list')!
    this.caption = root.querySelector<HTMLElement>('.race-gap-unit')!
  }
  update(s: Session, wall: number, link?: Link) {
    const run = s.run
    this.root.hidden = !run || s.runs.length < 2 || !!s.hotRun?.postFinish
    if (this.root.hidden || !run) return
    const reconnecting = !!link?.reconnecting
    const unit = s.duel ? 'distance' : gapUnit(s.time)
    const stamp = [
      unit, +!!s.countdown, s.duel?.phase??0,
      ...s.runs.map((r) => [r.position, +r.done, +r.failed].join(':')),
      +reconnecting,
    ].join('|')
    if (stamp === this.lastKey && wall - this.lastStamp < 120) return
    this.lastKey = stamp
    this.lastStamp = wall
    const speeds = new Map(link?.latest?.states.map((state) => [state.id, Math.hypot(state.vx, state.vz)]))
    const entries: Entrant[] = s.runs.map((r, i) => ({
      name: this.onlineNames?.[i] || (i ? driverName(run.event.area, i) || `Соперник ${i}` : this.playerName),
      position: r.position,
      progress: r.progress,
      time: r.time,
      score: r.score,
      speed: speeds.get(link?.order[i] ?? '') ?? s.cars[i].groundSpeed,
      done: r.done,
      failed: r.failed,
    }))
    const { rows } = standingsRows(entries, run.event.kind, s.time, s.countdown > 0, !!s.duel)
    this.root.dataset.unit = unit
    this.caption.textContent = reconnecting ? 'НЕТ СВЯЗИ' : unit === 'time' ? 'ОТРЫВ ≈ С' : 'ОТРЫВ · М'
    // Text nodes (never HTML) are used for every driver's chosen name. Reuse
    // slots and update only changed values instead of rebuilding at 100 Hz.
    for (const [i, row] of rows.entries()) {
      let li = this.list.children[i] as HTMLLIElement | undefined
      if (!li) {
        li = document.createElement('li')
        li.innerHTML =
          '<span class="race-place"></span><span class="race-entrant"><span class="race-name"></span><span class="race-detail"></span></span><span class="race-gap"></span>'
        this.list.append(li)
      }
      li.dataset.seat = String(row.seat)
      li.classList.toggle('own', row.own)
      li.classList.toggle('out', row.failed)
      li.classList.toggle('ahead', row.direction > 0)
      li.classList.toggle('behind', row.direction < 0)
      li.classList.toggle('finished', row.done && !row.failed)
      const update = (selector: string, value: string) => {
        const node = li!.querySelector(selector)!
        if (node.textContent !== value) node.textContent = value
      }
      update('.race-place', String(row.position).padStart(2, '0'))
      update('.race-name', row.name)
      li.querySelector('.race-name')!.setAttribute('title', row.name)
      update('.race-detail', [row.score, row.status].filter(Boolean).join(' · '))
      update('.race-gap', row.gap)
      if (row.own) li.setAttribute('aria-current', 'true')
      else li.removeAttribute('aria-current')
    }
    while (this.list.children.length > rows.length) this.list.lastElementChild!.remove()
  }
}
