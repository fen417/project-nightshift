import { venues, colors, type Lobby, type Result } from '../../shared/network'
import { events } from '../../shared/race'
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
 <div class="districts"><button data-act="direct" class="${direct ? 'chosen' : ''}">С друзьями</button><button data-act="dedicated" class="${direct ? '' : 'chosen'}">Сервер Colyseus</button></div>
 <div class="options network"><section><h3>01　/　Пилот</h3>
 <label>Машина<select id="model">${models.map((m, i) => `<option value="${i}" ${i === id ? 'selected' : ''}>${m.name} · ${m.drive}</option>`).join('')}</select></label>
 ${direct ? `<p>Игра через WebRTC. Сервис PeerJS помогает найти комнату. Гонку ведёт браузер создателя. Участники могут видеть сетевые адреса друг друга. Делитесь кодом только с друзьями.</p>` : `<label>Сервер Colyseus<input id="endpoint" placeholder="wss://…" value="${local ? 'ws://127.0.0.1:2567' : ''}"></label><p>Отдельный сервер рассчитывает физику и результаты. ${local ? 'Локальный запуск — npm run server.' : 'Введите адрес своего WSS-сервера.'}</p>`}
 </section>
 <section><h3>02　/　Создать комнату</h3><label>Маршрут<select id="venue">${venues.map((i) => `<option value="${i}">${events[i].title} · ${Math.round(events[i].length)} м</option>`).join('')}</select></label>
 <button class="primary wide-btn" data-act="create">Создать ${icon('go')}</button><p>После создания передайте другу код из лобби.</p></section>
 <section><h3>03　/　Войти по коду</h3><label>Код комнаты<input id="code" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="32" value="${direct ? invite() : ''}" placeholder="Код от друга"></label>
 <button class="ghost wide-btn" data-act="join">Войти</button><p>Маршрут определяет создатель. Машины доступны в заводской комплектации.</p></section></div>`
}
export function lobby(id: string, grid: Lobby, self: string, direct: boolean) {
  const player = grid.racers.find((d) => d.id === self)
  return `<div class="panel"><h3>${direct ? 'С друзьями' : 'Colyseus'}　/　Код комнаты</h3>
 <div class="invite"><code>${safe(id)}</code><button class="ghost" data-act="copy">${direct ? 'Скопировать ссылку' : 'Скопировать код'}</button></div>
 <h2>${events[grid.event].title}</h2>
 ${grid.racers.map((d, i) => `<div class="line"><b style="color:${colors[i]}">0${i + 1}　${models[d.model].name} ${d.id === self ? '· Вы' : ''}</b> <em>${d.ready ? icon('check') : 'Ожидание'}</em></div>`).join('')}
 <p>В комнате от двух до четырёх гонщиков. Старт после готовности всех участников. Esc — выход из гонки.${direct ? '' : ' При обрыве связи в гонке сервер держит место 8 секунд. Гонка продолжается.'}</p>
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
