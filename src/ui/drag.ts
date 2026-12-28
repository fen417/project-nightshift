import { launchWindow, shiftWindow, inWindow, strip, remaining, convoy, dragRpm } from '../../shared/drag'
import type { Session } from '../../shared/session'
import { keyText } from '../input'
import './drag.css'

export const dragKeys = () =>
  `<kbd>${keyText('left')}</kbd> <kbd>${keyText('right')}</kbd> Полоса　<kbd>${keyText('shiftDown')}</kbd> Вниз　<kbd>${keyText('shiftUp')}</kbd> Вверх　<kbd>${keyText('gas')}</kbd> Газ　<kbd>${keyText('brake')}</kbd> Тормоз`
export const dragPanel = () => `<div id="shift-panel">
  <div class="drag-velocity"></div><div class="shift-title"><b></b><span></span></div>
  <div class="tach"><i></i></div>
  <div class="hot"></div>
  <div class="strip"><div>${strip.map(() => '<i></i>').join('')}</div><b></b></div></div>`
export function shiftPanel(s: Session) {
  const r = s.run!,
    d = r.drag!,
    p = document.getElementById('shift-panel')!
  const staged = s.countdown > 0
  const c = s.player
  const gear = c.gear, rpm = dragRpm(c)
  const top = gear >= c.spec.gears.length
  const w = staged ? launchWindow : shiftWindow
  const sweet = inWindow(rpm, w)
  const red = !staged && !top && rpm > shiftWindow[1]
  const action = staged ? 'СТАРТ' : keyText('shiftUp') + ' / RB ↑'
  const hint = staged
    ? sweet
      ? 'В ЗОНЕ'
      : rpm > launchWindow[1]
        ? 'ОТПУСТИ ГАЗ'
        : 'ПОДНИМИ ОБОРОТЫ'
    : red
      ? 'ПОВЫШАЙ'
      : sweet && !top
        ? 'СЕЙЧАС'
        : d.messageTime > 0
          ? d.feedback!.toUpperCase()
          : top
            ? 'ВЫСШАЯ'
            : 'В ЗЕЛЁНОЙ ЗОНЕ'
  p.style.setProperty('--start', (100 * w[0]) / 7650 + '%')
  p.style.setProperty('--end', (100 * w[1]) / 7650 + '%')
  p.style.setProperty('--rev', (100 * rpm) / 7650 + '%')
  p.style.setProperty('--heat', 100 * d.heat + '%')
  p.classList.toggle('shift-ok', sweet && !top)
  p.classList.toggle('shift-now', red)
  p.classList.toggle('top-gear', top)
  p.querySelector('.drag-velocity')!.textContent =
    'ПЕРЕДАЧА ' + gear + '　·　' + Math.round(c.groundSpeed * 3.6) + ' КМ/Ч'
  p.querySelector('b')!.textContent = (top ? '' : action + ' · ') + hint
  p.querySelector('span')!.textContent =
    d.heat > 0.4 ? 'НАГРЕВ ' + Math.floor(100 * d.heat) + '%' : Math.floor(c.rpm) + ' RPM'
  const q = d.closure
  const left = q ? Math.max(0, Math.ceil(remaining(q, r.progress, r.time))) : 0
  const warn = !!q && left <= Math.max(210, (c.speed + (q.vehicle ? convoy[q.vehicle].speed : 0)) * 4.2)
  const following = d.following
  const upcoming = warn && following && remaining(following, r.progress, r.time) < 460 ? following.lanes : undefined
  const lane = p.querySelector('.strip')!
  lane.classList.toggle('danger', warn && q.lanes.includes(d.lane))
  lane.querySelectorAll('i').forEach((el, i) => {
    el.classList.toggle('closed', warn && q.lanes.includes(i))
    el.classList.toggle('upcoming', !!upcoming?.includes(i))
    el.classList.toggle('active-lane', d.lane === i)
  })
  lane.querySelector('b')!.textContent = warn
    ? (q.vehicle ? 'ВСТРЕЧКА · ' : 'БАРЬЕР · ') + left + ' М'
    : staged
      ? keyText('left') + ' / ' + keyText('right') + ' · ПОЛОСА'
      : 'ДО ФИНИША · ' + Math.max(0, Math.ceil(r.event.length - r.progress)) + ' М'
}
