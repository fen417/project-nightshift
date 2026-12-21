import { venues, type Lobby, type Result } from '../../shared/network'
import { events } from '../../shared/race'
import { models } from '../../shared/catalog'
import { clock, icon } from './icons'
const safe = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
export function network(id: number) {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname)
  return `<div class="title"><h2>Сетевая игра</h2></div>
 <div class="options network"><section><h3>Соединение</h3><label>Сервер Colyseus<input id="endpoint" placeholder="wss://…" value="${local ? 'ws://127.0.0.1:2567' : ''}"></label>
 <label>Машина<select id="model">${models.map((m, i) => `<option value="${i}" ${id === i ? 'selected' : ''}>${m.name} · ${m.drive}</option>`).join('')}</select></label>
 <p>Для игры нужен отдельный сервер. ${local ? 'Локальный запуск — npm run server.' : 'На GitHub Pages укажите адрес своего WSS-сервера.'} В сети все машины доступны в заводской комплектации.</p></section>
 <section><h3>Новая комната</h3><label>Маршрут<select id="venue">${venues.map((i) => `<option value="${i}">${events[i].title}</option>`).join('')}</select></label>
 <button class="primary wide-btn" data-act="create">Создать</button></section>
 <section><h3>У меня есть код</h3><label>Код комнаты<input id="code" maxlength="32" placeholder="Код от друга"></label>
 <button class="ghost wide-btn" data-act="join">Войти</button></section></div>`
}
export function lobby(id: string, grid: Lobby, self: string) {
  const player = grid.racers.find((d) => d.id === self)
  return `<div class="panel"><h3>Код комнаты　<code style="user-select:text;text-transform:none">${safe(id)}</code></h3>
 <h2>${events[grid.event].title}</h2>
 ${grid.racers.map((d, i) => `<div class="line">0${i + 1}　${models[d.model].name} ${d.id === self ? '· Вы' : ''} <em>${d.ready ? icon('check') : 'Ожидание'}</em></div>`).join('')}
 <p>Отправьте код друзьям. Старт, когда все готовы. В комнате от двух до четырёх гонщиков. Esc — выход из гонки.</p>
 <button data-act="ready" class="primary wide-btn">${player?.ready ? 'Отменить готовность' : 'Готов'}</button></div>`
}
export function podium(rows: Result[], self: string) {
  return `<div class="panel"><h3>Сетевой заезд</h3><h2>Результаты</h2>
 ${rows.map((d) => `<div class="line">${Number(d.pos)}　${d.id === self ? 'Вы' : 'Пилот ' + safe(d.id)}<span>${d.failed ? 'Сход' : clock(Number(d.time))}</span><em>+${Number(d.prize)} SP</em></div>`).join('')}
 <p>Очки сетевой гонки учитываются отдельно от карьеры.</p></div>`
}
