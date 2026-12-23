import { models } from '../../shared/catalog'
import type { Session } from '../../shared/session'
import type { Spectator } from '../multiplayer/spectator'
import { clock } from './icons'
import './spectator.css'

export const spectatorPanel = `<section class="race-watch" hidden aria-label="Наблюдение за гонкой">
  <div class="watch-target"><span>НАБЛЮДЕНИЕ · В ЭФИРЕ</span><strong></strong><small></small></div>
  <div class="watch-switch"><button type="button" data-watch="-1" aria-label="Предыдущий участник">‹</button><span>Смена машины<br>← → · LB / RB</span><button type="button" data-watch="1" aria-label="Следующий участник">›</button></div>
  <p class="watch-result"></p></section>`

export function updateSpectator(panel: HTMLElement, watcher: Spectator, s: Session, reconnecting: boolean) {
  panel.hidden = false
  panel.parentElement!.classList.add('spectating')
  const own = s.run!,
    i = watcher.target,
    r = s.runs[i],
    seat = watcher.seats[i]
  const title = reconnecting
    ? 'Восстанавливаем связь…'
    : seat
      ? models[seat.model].name
      : 'Ожидаем результаты'
  const status = reconnecting
    ? 'Ожидаем данные заезда'
    : seat
      ? seat.label + ' · ' + r.position + ' место из ' + s.runs.length
      : 'На трассе больше нет участников'
  const result = own.failed
    ? 'Ваш заезд завершён · сход'
    : 'Ваш финиш · ' + own.position + ' место · ' + clock(own.time)
  const key = [i, title, status, result, watcher.count].join('|')
  if (panel.dataset.frame === key) return
  panel.dataset.frame = key
  const put = (sel: string, value: string) => {
    const node = panel.querySelector(sel)!
    if (node.textContent !== value) node.textContent = value
  }
  put('strong', title)
  put('small', status)
  put('.watch-result', result)
  for (const button of panel.querySelectorAll('button')) button.disabled = watcher.count < 2 || reconnecting
}
