import './messages.css'
import type { Roam } from '../world/roam'
import type { Phone } from '../world/sms'
import { keyText } from '../input'
import { events, kinds } from '../../shared/race'
import { raceLocation } from './raceOptions'
import { closest, routeSegments } from '../../shared/roadGraph'
import type { Pose } from '../../shared/roads'
import { metres } from './cityMap'
import { icon } from './icons'

const mika = `<svg class="caller" aria-hidden="true" viewBox="0 0 64 64">
<circle cx="32" cy="32" r="31" fill="#113043"/>
<path fill="#4ecbc3" d="M4 32a28 28 0 1 1 56 0L38 51H21z"/>
<path fill="#142138" d="M10 49c3-4 4-9 4-17C9 8 28 4 39 9c13 4 11 15 12 26 0 8 6 12 6 12l-7 5-29 2Z"/>
<path fill="#eb9b84" d="M20 28q1-13 14-13t11 15l-3 8-6 5v6H25l1-8-6-8Z"/>
<path fill="#ffc5a7" d="M26 27q3-8 15-8l4 9-3 9-6 6-6-2Z"/>
<path d="M25 29l4-1 2 1m6-1h4M32 37q3 2 5-1" stroke="#4a2039" fill="none" stroke-width="1.5" stroke-linecap="round"/>
<path fill="#112239" d="M18 27L22 16l10-5 8 2 4 5q-11 7-24 9l1 11-4-3Z"/>
<path d="M16 27Q14 9 31 9t17 18" fill="none" stroke="#eafffb" stroke-width="2"/>
<path d="M16 25v10m32-10v9" stroke-width="6" stroke="#f1fffd" stroke-linecap="round"/>
<path d="M17 35q6 8 14 5" fill="none" stroke-width="2" stroke="#b5fff1"/>
<circle cx="31" cy="40" r="2.3" fill="#142138"/>
<path d="M12 53q7-9 14-9l6 5 6-5q11 2 14 9-18 17-40 0" fill="#132137"/>
<path d="M25 47l6 7m10-7-8 8" stroke="#66ffe4" stroke-width="2"/>
</svg>`
export function phoneHUD() {
  return `<button class="sms-key" data-act="phone" aria-label="Сообщения Мики">${icon('message')} SMS　${keyText('phone')}<i hidden></i></button>
    <button id="incoming" data-act="phone" hidden>${mika}<span><strong>Мика <em>Сейчас</em></strong><span></span><small>${keyText('phone')}　Открыть SMS</small></span></button>`
}
export function updatePhone(phone: Phone, time: number) {
  const dot = document.querySelector<HTMLElement>('.sms-key i')!
  dot.hidden = !phone.unread
  const b = document.getElementById('incoming')!
  b.hidden = time >= phone.until
  if (!b.hidden) {
    const e = b.querySelector('span span')!
    if (e.textContent !== phone.preview) e.textContent = phone.preview
  }
}
export function phonePanel(r: Roam, c: Pose) {
  const phone = r.phone!,
    dest = phone.target
  const blocked = r.delivery || r.pursuit?.active
  const info = dest ? events[dest.id] : undefined
  const trip = dest ? routeSegments(closest(c, r.road), dest).reduce((sum, e) => sum + e.length, 0) : 0
  return `<div class="handset" role="dialog" aria-label="SMS · Мика">
    <div class="sms-top"><button data-act="resume" aria-label="Закрыть">${icon('back')}</button>
    ${mika}<div><strong>Мика</strong><small>Диспетчерская · Лиора</small></div><span>SMS</span></div>
    <div class="sms-history" tabindex="0">
    ${phone.thread
      .map(
        (m) => `<div class="sms-subject">${m.title}</div><div class="bubble">${m.text}</div>
      ${m.key === 'call' ? '<div class="bubble">Наши датчики подключены к ретрансляторам. Выиграй шесть разных заездов в Сити, из них минимум два с соперниками. Потом встретимся в дуэли!</div>' : ''}
      ${m.reply ? '<div class="bubble mine">' + m.reply + '</div>' : ''}`,
      )
      .join('')}
    ${dest && info ? `<div class="sms-pin">${icon('pin')}<div><strong>${dest.label}</strong><span>${kinds[info.kind]} · ${raceLocation(info)} · ${trip < 12 ? 'Рядом' : metres(trip)}</span></div></div>` : ''}
    </div>
    <div class="sms-actions">
      ${
        blocked
          ? `<p>${r.delivery ? 'Закончи доставку, чтобы проложить новый маршрут.' : 'Сначала уйди от погони.'}</p>`
          : dest
            ? `
      <p>У старта сбрось скорость до 12 км/ч и нажми <kbd>${keyText('use')}</kbd>.</p>
      <button class="primary" data-act="acceptsms">${phone.latest.reply ? 'Повторить маршрут' : 'Я в деле · проложить GPS'} ${icon('go')}</button>`
            : '<p>Все заезды пройдены. «Лиора» в эфире.</p>'
      }
      <button class="ghost" data-act="resume">На дорогу　${keyText('phone')}</button>
    </div></div>`
}
