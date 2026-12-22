import './network.css'
import type { Discovery, Listing } from '../multiplayer/directory'
import { venues, colors, type Lobby, type Result } from '../../shared/network'
import { events, kinds } from '../../shared/race'
import { models } from '../../shared/catalog'
import { clock, icon } from './icons'
import { read, write } from '../settings'

const safe = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
export const local = ['localhost', '127.0.0.1'].includes(location.hostname)
export const invite = () => location.hash.match(/^#join=([A-Z2-9]{8})$/)?.[1] ?? ''
const points = read('network', { sp: 0, wins: 0, played: 0 })
for (const k of ['sp', 'wins', 'played'] as const)
  if (!Number.isSafeInteger(points[k]) || points[k] < 0) points[k] = 0
export function network(id: number, direct: boolean) {
  return `<div class="title"><h2>Сетевая игра</h2><span>${points.played} ЗАЕЗДОВ　/　<em>${points.sp} SP</em></span></div>
 <div class="districts"><button data-act="direct" class="${direct ? 'chosen' : ''}">WebRTC</button><button data-act="dedicated" class="${direct ? '' : 'chosen'}">Сервер Colyseus</button></div>
 ${direct ? roomBrowser() : ''}
 <div class="options network"><section><h3>01　/　Пилот</h3>
 <label>Машина<select id="model">${models.map((m, i) => `<option value="${i}" ${i === id ? 'selected' : ''}>${m.name} · ${m.drive}</option>`).join('')}</select></label>
 ${direct ? `<p>Гонку ведёт браузер создателя. При поиске и входе в комнаты WebRTC игроки могут видеть сетевые адреса друг друга.</p>` : `<label>Сервер Colyseus<input id="endpoint" placeholder="wss://…" value="${local ? 'ws://127.0.0.1:2567' : ''}"></label><p>Отдельный сервер рассчитывает физику и результаты. ${local ? 'Локальный запуск — npm run server.' : 'Введите адрес своего WSS-сервера.'}</p>`}
 </section>
 <section><h3>02　/　Создать комнату</h3><label>Маршрут<select id="venue">${venues.map((i) => `<option value="${i}">${events[i].title} · ${kinds[events[i].kind]} · ${Math.round(events[i].length)} м</option>`).join('')}</select></label>
 ${direct ? '<label>Доступ<select id="visibility"><option value="public">Открытая · видна в списке</option><option value="private">По коду · скрытая</option></select></label>' : ''}
 <button class="primary wide-btn" data-act="create">Создать ${icon('go')}</button><p>Из лобби можно скопировать приглашение.</p></section>
 <section><h3>03　/　Войти по коду</h3><label>Код комнаты<input id="code" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="32" value="${direct ? invite() : ''}" placeholder="Код от друга"></label>
 <button class="ghost wide-btn" data-act="join">Войти</button><p>Маршрут определяет создатель. Для гонки берём заводскую комплектацию. Установленный номер будет виден участникам.</p></section></div>`
}
export function lobby(id: string, grid: Lobby, self: string, direct: boolean, visibility?: string) {
  const player = grid.racers.find((d) => d.id === self)
  return `<div class="panel"><h3>${direct ? 'WebRTC' : 'Colyseus'}　/　Код комнаты</h3>${visibility ? '<div class="publication" role="status">' + visibility + '</div>' : ''}
 <div class="invite"><code>${safe(id)}</code><button class="ghost" data-act="copy">${direct ? 'Скопировать ссылку' : 'Скопировать код'}</button></div>
 <h2>${events[grid.event].title}</h2>
 ${grid.racers.map((d, i) => `<div class="line"><b style="color:${colors[i]}">0${i + 1}　${models[d.model].name} ${d.id === self ? '· Вы' : ''}</b> <em>${d.ready ? icon('check') : 'Ожидание'}</em></div>`).join('')}
 <p>В комнате от двух до четырёх гонщиков. Старт после готовности всех участников. В заезде Esc открывает меню; для остальных гонка продолжается.${direct ? '' : ' При обрыве связи в гонке сервер держит место 8 секунд. Гонка продолжается.'}</p>
 <button data-act="ready" class="primary wide-btn">${player?.ready ? 'Отменить готовность' : 'Готов'}</button></div>`
}
export function podium(rows: Result[], self: string, grid: Lobby) {
  const result = rows.find((d) => d.id === self)!
  points.played++
  if (!result.failed && result.pos === 1) points.wins++
  points.sp += Math.min(1800, Math.max(0, Math.trunc(result.prize)))
  write('network', points)
  return `<div class="panel"><h3>Сетевой заезд / ${events[grid.event].title}</h3><h2>Результаты</h2>
 ${rows.map((d) => `<div class="line">${Number(d.pos)}　${d.id === self ? 'Вы' : models[grid.racers.find((r) => r.id === d.id)!.model].name}<span>${d.failed ? 'Сход' : clock(Number(d.time))}</span><em>+${Number(d.prize)} SP</em></div>`).join('')}
 <p>Сетевые очки сохраняются в браузере отдельно от карьеры. Ваш результат за все заезды — ${points.sp} SP.</p>
 <button class="primary wide-btn" data-act="net">Ещё заезд</button></div>`
}

function roomBrowser() {
  return `<section class="discovery" aria-label="Браузер серверов">
    <header><div><h3>Открытые комнаты</h3><p id="room-hint" role="status">Ищите гонку без кода. При поиске браузер связывается с другими игроками через WebRTC.</p></div>
    <button class="ghost" data-act="discover">Найти комнаты</button></header>
    <div id="room-list"></div>
  </section>`
}
export function showRooms(rows: Listing[], state: Discovery) {
  const list = document.querySelector('#room-list')
  const hint = document.querySelector('#room-hint')
  const refresh = document.querySelector<HTMLButtonElement>('[data-act="discover"]')
  if (!list || !hint || !refresh) return
  const count = rows.filter((r) => r.players < 4).length
  const text = {
    search: 'Поиск открытых комнат…',
    online: 'Можно войти в ' + count + ' из ' + rows.length + ' · список обновляется',
    empty: 'Сейчас нет открытых комнат. Создайте свою или дождитесь обновления.',
    retry: 'Нет связи со списком. Повторяем поиск. Вход по коду доступен.',
  }[state]
  refresh.textContent = 'Обновить'
  if (hint.textContent !== text) hint.textContent = text
  const newList = rows
    .slice()
    .sort(
      (a, b) =>
        Number(a.players === 4) - Number(b.players === 4) ||
        b.players - a.players ||
        a.code.localeCompare(b.code),
    )
  const key = JSON.stringify(newList)
  if (key === list.getAttribute('data-rows')) return
  list.setAttribute('data-rows', key)
  list.innerHTML = newList
    .map(
      (r) =>
        `<article class="public-room"><div><strong>${events[r.event].title}</strong><small>${Math.round(events[r.event].length)} м　·　${models[r.model].name}　·　${r.code}</small></div><span>${r.players} / 4<small>Готовы ${r.ready}</small></span><button data-act="room.${r.code}" class="${r.players < 4 ? 'primary' : 'ghost'}" ${r.players < 4 ? '' : 'disabled'}>${r.players < 4 ? 'Войти' : 'Заполнена'}</button></article>`,
    )
    .join('')
}
