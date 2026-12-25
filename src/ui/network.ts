import './network.css'
import type { Discovery, Listing } from '../multiplayer/directory'
import { venues, raceCapacity, rematchSeconds, type Lobby, type Result } from '../../shared/network'
import { events } from '../../shared/race'
import { onlineEvent } from '../../shared/onlineCourses'
import { duelReasons } from '../../shared/duel'
import { raceOptions } from './raceOptions'
import { models, tune } from '../../shared/catalog'
import { freeBuild } from '../profiles/freeGarage'
import { clock, icon } from './icons'
import { read, write } from '../settings'
import { endpoints, peerUnavailable, rtcAvailable, serverUnavailable } from '../multiplayer/endpoints'

export const local = ['localhost', '127.0.0.1'].includes(location.hostname)
export const invite = () => location.hash.match(/^#join=([A-Z2-9]{8})$/)?.[1] ?? ''
const points = read('network', { sp: 0, wins: 0, played: 0 })
for (const k of ['sp', 'wins', 'played'] as const)
  if (!Number.isSafeInteger(points[k]) || points[k] < 0) points[k] = 0
const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
export function network(id: number, direct: boolean, name?: string) {
  const directReady = endpoints.peerEnabled && rtcAvailable(),
    ready = direct ? directReady : endpoints.serverEnabled,
    disabled = ready ? '' : ' disabled aria-disabled="true"',
    defaultEndpoint = endpoints.server || (local && location.protocol !== 'https:' && !endpoints.yandex ? 'ws://127.0.0.1:2567' : '')
  return `<div class="title"><h2>Сетевая игра</h2><span>${points.played} ЗАЕЗДОВ　/　<em>${points.sp} SP</em></span></div>
 <div class="districts"><button data-act="direct" class="${direct ? 'chosen' : ''}">WebRTC</button><button data-act="dedicated" class="${direct ? '' : 'chosen'}">Сервер Colyseus</button></div>
 ${direct && directReady ? roomBrowser() : ''}
 ${ready ? '' : `<p role="status">${direct ? (endpoints.peerEnabled ? 'WebRTC недоступен в этом браузере. Одиночная игра доступна.' : peerUnavailable) : serverUnavailable} ${direct && endpoints.serverEnabled ? 'Можно выбрать сервер Colyseus.' : !direct && directReady ? 'Можно выбрать WebRTC.' : ''}</p>`}
 <div class="options network"><section><h3>01　/　Пилот</h3>
 ${name ? `<p>Позывной: <strong>${escapeAttr(name)}</strong></p>` : ''}
 <label>Машина<select id="model">${models.map((m, i) => { const b=freeBuild(i); return `<option value="${i}" ${i === id ? 'selected' : ''}>${m.name} · ${m.drive}${b?' · ТЮНИНГ · '+tune(b).hp+' л. с.':''}</option>` }).join('')}</select></label>
 ${direct ? `<p>Гонку ведёт браузер создателя. При поиске и входе в комнаты WebRTC игроки могут видеть сетевые адреса друг друга.</p>` : `<label>Сервер Colyseus<input id="endpoint" placeholder="wss://…" value="${escapeAttr(defaultEndpoint)}"${endpoints.yandex ? ' readonly' : ''}></label><p>Отдельный сервер рассчитывает физику и результаты. ${endpoints.yandex ? 'Подключение к настроенному серверу игры.' : local ? 'Локальный запуск — npm run server.' : 'Введите адрес своего WSS-сервера.'}</p>`}
 </section>
 <section><h3>02　/　Создать комнату</h3><label>Маршрут<select id="venue">${raceOptions(venues, raceCapacity)}</select></label>
 ${direct ? '<label>Доступ<select id="visibility"><option value="public">Открытая · видна в списке</option><option value="private">По коду · скрытая</option></select></label>' : ''}
 <button class="primary wide-btn" data-act="create"${disabled}>Создать ${icon('go')}</button><p>Из лобби можно скопировать приглашение.</p></section>
 <section><h3>03　/　Войти по коду</h3><label>Код комнаты<input id="code" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="32" value="${direct ? invite() : ''}" placeholder="Код от друга"></label>
 <button class="ghost wide-btn" data-act="join"${disabled}>Войти</button><p>Маршрут определяет создатель. Сохранённые улучшения из свободного тюнинга автоматически попадут в гонку. Остальные машины остаются заводскими.</p></section></div>`
}
export function podium(rows: Result[], self: string, grid: Lobby) {
  const result = rows.find((d) => d.id === self)!
  points.played++
  if (!result.failed && result.pos === 1 && !result.draw) points.wins++
  points.sp += Math.min(1800, Math.max(0, Math.trunc(result.prize)))
  write('network', points)
  const duel=events[grid.event].kind==='duel'
  return `<div class="panel"><h3>${duel?'Дуэль':'Сетевой заезд'} / ${events[grid.event].title}</h3><h2>${duel?(result.draw?'Ничья':!result.failed&&result.pos===1?'Победа в дуэли':'Поражение в дуэли'):'Результаты'}</h2>
  ${duel?(rows.some(d=>d.duelReason===5)?'<p>Дуэль завершена досрочно: один из участников сошёл.</p>':'<p>Итог по двум этапам: очки каждого пилота в роли преследователя. При равном счёте — ничья.</p>'):''}
 ${rows.map((d) => `<div class="line">${Number(d.pos)}　${d.id === self ? 'Вы' : escapeAttr((grid.racers.find((r) => r.id === d.id)! as {name?:string}).name ?? models[grid.racers.find((r) => r.id === d.id)!.model].name)}<span>${d.failed ? 'Сход · ' : ''}${duel&&d.duelReason?duelReasons[d.duelReason]+' · ':''}${d.score!==undefined ? Math.floor(d.score) + (events[grid.event].kind==='trap'?' км/ч':' очк.') : clock(Number(d.time))}</span><em>+${Number(d.prize)} SP</em></div>`).join('')}
 <p>Сетевые очки сохраняются в браузере отдельно от карьеры. Ваш результат за все заезды — ${points.sp} SP.</p>
 <p role="status">${grid.owner === self ? 'Верните игроков в ту же комнату или подождите.' : 'Хост может вернуть всех в ту же комнату раньше.'} Автовозврат через <strong id="rematch-seconds">${rematchSeconds}</strong> сек.</p>
 ${grid.owner === self ? '<button class="primary wide-btn" data-act="next-race">Следующий заезд</button>' : ''}
 <button class="ghost wide-btn" data-act="home">Выйти из комнаты</button></div>`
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
  const count = rows.filter((r) => r.players < raceCapacity(r.event)).length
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
        Number(a.players === raceCapacity(a.event)) - Number(b.players === raceCapacity(b.event)) ||
        b.players - a.players ||
        a.code.localeCompare(b.code),
    )
  const key = JSON.stringify(newList)
  if (key === list.getAttribute('data-rows')) return
  list.setAttribute('data-rows', key)
  list.innerHTML = newList
    .map(
      (r) =>
        `<article class="public-room"><div><strong>${events[r.event].title}</strong><small>${Math.round(onlineEvent(r.event,r.laps).length)} м　·　${models[r.model].name}　·　${r.code}</small></div><span>${r.players} / ${raceCapacity(r.event)}<small>Готовы ${r.ready}</small></span><button data-act="room.${r.code}" class="${r.players < raceCapacity(r.event) ? 'primary' : 'ghost'}" ${r.players < raceCapacity(r.event) ? '' : 'disabled'}>${r.players < raceCapacity(r.event) ? 'Войти' : 'Заполнена'}</button></article>`,
    )
    .join('')
}
