import './network.css'
import type { Discovery, Listing } from '../multiplayer/listing'
import { venues, raceCapacity, rematchSeconds, type Lobby, type Result } from '../../shared/network'
import { events, kinds, type Kind } from '../../shared/race'
import { onlineEvent } from '../../shared/onlineCourses'
import { duelReasons } from '../../shared/duel'
import { raceDistance, raceLocation, sortedRaceIds } from './raceOptions'
import { showRoute } from './raceRoute'
import { rosterImage } from './lobbyGrid'
import { models, tune } from '../../shared/catalog'
import { freeBuilds } from '../profiles/freeGarage'
import { clock, icon, pad } from './icons'
import { read, write } from '../settings'
import { endpoints, peerUnavailable, rtcAvailable, serverUnavailable } from '../multiplayer/endpoints'
import { inviteCode, serverPattern } from '../multiplayer/roomCode'

export const invite = () => location.hash.startsWith('#join=') ? inviteCode(location.hash) : ''
const points = read('network', { sp: 0, wins: 0, played: 0 })
for (const k of ['sp', 'wins', 'played'] as const)
  if (!Number.isSafeInteger(points[k]) || points[k] < 0) points[k] = 0
const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const modes = (Object.keys(kinds) as Kind[]).filter(kind => venues.some(id => events[id].kind === kind))
const modeOptions = modes.map(kind => `<option value="${kind}">${kinds[kind]}</option>`).join('')
const distance = (e: ReturnType<typeof onlineEvent>) =>
  e.kind === 'duel' ? '2 × ' + raceDistance(e.length / 2) : raceDistance(e.length)
const full = (row: Listing) => row.players >= raceCapacity(row.event)

type Pane = 'create' | 'search' | 'code'
type Connection = 'rtc' | 'wss'
const canHost = () => ({
  rtc: endpoints.peerEnabled && rtcAvailable(),
  wss: endpoints.serverEnabled && !!endpoints.server && typeof WebSocket === 'function',
})
const transportOf = (code: string): Connection => serverPattern.test(code) ? 'wss' : 'rtc'
const codeHint = 'Введи код комнаты или вставь ссылку. Игра сама выберет способ подключения.'

function markup(name: string, available: ReturnType<typeof canHost>) {
  return `<section class="rooms" aria-label="Сетевая игра">
    <div class="rooms-bar">
      <button data-act="home" class="rooms-back" aria-label="Главное меню">${icon('back')}<span>Главное меню</span></button>
      <div class="rooms-driver">${icon('pilot')}<strong>${escapeAttr(name)}</strong><span>${points.sp.toLocaleString('ru-RU')} SP</span></div>
    </div>
    <div class="rooms-title"><h2>Сетевая игра</h2></div>
    <div class="rooms-nav">
      <div class="rooms-tabs" role="group" aria-label="Действие">
        <button data-pane="create">${icon('flag')} Создать<span> комнату</span></button>
        <button data-pane="search"${available.rtc || available.wss ? '' : ' disabled'}>${icon('target')} Найти<span> комнату</span></button>
        <button data-pane="code">${icon('lock')} <span>Войти </span>по коду</button>
      </div>
      <div class="rooms-transport" role="group" aria-label="Способ подключения">
        <button data-transport="wss" title="${available.wss ? 'Гонку рассчитывает выделенный сервер' : 'Сервер WSS недоступен'}"${available.wss ? '' : ' disabled'}>${icon('server')} <span>Сервер </span>WSS</button>
        <button data-transport="rtc" title="${available.rtc ? 'Гонку рассчитывает браузер создателя' : 'WebRTC недоступен'}"${available.rtc ? '' : ' disabled'}>${icon('net')} WebRTC</button>
      </div>
    </div>
    <div class="rooms-body">
      <div class="rooms-controls">
        <div data-panel="create" class="rooms-fields">
          <label class="rooms-field"><span>Режим гонки</span><select id="race-kind">${modeOptions}</select></label>
          <div class="rooms-field"><label for="venue">Трасса <small id="route-number"></small></label>
            <div class="rooms-picker">
              <button data-step="-1" aria-label="Предыдущая трасса">${icon('go')}</button>
              <select id="venue" aria-label="Трасса"></select>
              <button data-step="1" aria-label="Следующая трасса">${icon('go')}</button>
            </div>
          </div>
          <label class="rooms-field"><span>Доступ</span><select id="visibility" title="Открытая комната видна в поиске. По коду можно войти в любую комнату.">
            <option value="public">Открытая</option>
            <option value="private">По коду</option>
          </select></label>
        </div>
        <div data-panel="search" class="rooms-browser" hidden>
          <div class="rooms-filter">
            <select id="room-mode" aria-label="Фильтр по режиму"><option value="">Все режимы</option>${modeOptions}</select>
            <button data-refresh aria-label="Обновить список" title="Обновить список">${icon('history')}</button>
          </div>
          <div class="rooms-filterline">
            <div id="room-hint" role="status"></div>
            <label><input type="checkbox" id="room-free"> Только свободные</label>
          </div>
          <div id="room-list" role="group" aria-label="Открытые комнаты"></div>
        </div>
        <div data-panel="code" class="rooms-invite" hidden>
          <label class="rooms-field"><span>Код комнаты</span>
            <input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="XXXX XXXX" maxlength="512" value="${invite()}" aria-describedby="code-hint">
          </label>
          <p id="code-hint" role="status">${codeHint}</p>
        </div>
        <label class="rooms-car">
          <img width="360" height="240" alt="">
          <span><span class="rooms-caption">Твоя машина</span>
            <select id="model" aria-label="Твоя машина">${models.map((m, i) => `<option value="${i}">${m.name}</option>`).join('')}</select>
            <small></small>
          </span>
        </label>
        <div class="rooms-actions">
          <button data-act="create" class="rooms-go">Создать комнату ${icon('go')}</button>
          <button data-act="join" class="rooms-go" hidden>Войти в комнату ${icon('go')}</button>
        </div>
      </div>
      <section class="rooms-preview" aria-label="Маршрут гонки">
        <div class="rooms-heading"><div class="rooms-place"></div><h3 class="rooms-track"></h3></div>
        <race-route></race-route>
        <div class="rooms-north" aria-hidden="true">С</div>
        <div class="rooms-legend"></div>
        <div class="rooms-facts"></div>
      </section>
      <section class="rooms-cover" hidden><div></div></section>
    </div>
    <div class="rooms-note">${icon('net')}<p role="status"></p></div>
  </section>
  <div class="rooms-connecting" hidden><div><strong role="status"></strong><button data-act="cancel-join">${icon('back')} Отмена</button></div></div>`
}

export class RoomMenu {
  private readonly order = sortedRaceIds(venues, true)
  private readonly garage = freeBuilds()
  private readonly available = canHost()
  private transport: Connection = this.available.rtc ? 'rtc' : 'wss'
  private pane: Pane = 'create'
  private generation = 0
  private stop?: () => void
  private rows: Listing[] = []
  private state: Discovery = 'search'
  private selected = ''
  private get<T extends HTMLElement = HTMLElement>(selector: string) {
    return this.root.querySelector<T>(selector)!
  }
  private select(id: string) {
    return this.get<HTMLSelectElement>('#' + id)
  }
  constructor(private root: HTMLElement, model: number, name: string) {
    root.innerHTML = markup(name, this.available)
    this.select('model').value = String(model)
    this.car()
    this.tracks()
    const menu = this.get('.rooms')
    menu.addEventListener('click', event => {
      const button = (event.target as Element).closest('button')
      if (!button || button.disabled) return
      if (button.dataset.pane && button.dataset.pane !== this.pane) this.open(button.dataset.pane as Pane)
      if (button.dataset.transport && button.dataset.transport !== this.transport) {
        this.transport = button.dataset.transport as Connection
        this.open(this.pane)
      }
      if (button.hasAttribute('data-refresh')) void this.search()
      if (button.dataset.row) {
        this.selected = button.dataset.row
        this.highlight()
      }
      if (button.dataset.step) {
        const select = this.select('venue')
        select.selectedIndex = (select.selectedIndex + Number(button.dataset.step) + select.length) % select.length
        this.preview()
      }
    })
    menu.addEventListener('change', event => {
      const id = (event.target as HTMLElement).id
      if (id === 'model') this.car()
      if (id === 'race-kind') this.tracks()
      if (id === 'race-kind' || id === 'venue') this.preview()
      if (id === 'room-free' || id === 'room-mode') this.list()
    })
    const field = this.get<HTMLInputElement>('#code')
    field.addEventListener('input', () => {
      const code = inviteCode(field.value)
      if (code && field.value !== code) field.value = code
      field.removeAttribute('aria-invalid')
      this.connectionInfo()
    })
    field.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return
      event.preventDefault()
      this.get<HTMLButtonElement>('[data-act="join"]').click()
    })
    this.open(invite() ? 'code' : 'create')
  }
  private connectionInfo() {
    const entering = this.pane === 'code'
    const code = entering ? inviteCode(this.get<HTMLInputElement>('#code').value) : ''
    const mode = code ? transportOf(code) : this.transport
    this.get('.rooms-transport').hidden = entering
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-transport]'))
      button.setAttribute('aria-pressed', String(button.dataset.transport === mode))
    if (entering) {
      this.get('#code-hint').textContent = code
        ? (mode === 'wss' ? 'Комната на сервере WSS' : 'Прямая комната WebRTC')
        : codeHint
      this.get<HTMLButtonElement>('[data-act="join"]').disabled = code
        ? !this.available[mode] : !this.available.rtc && !this.available.wss
    }
    const note = this.get('.rooms-note p')
    if (entering && !code) note.textContent = 'Код WebRTC содержит 8 символов. Код WSS начинается с S и содержит 9 символов.'
    else if (mode === 'wss') note.textContent = this.available.wss
      ? 'Все пилоты подключаются к выделенному серверу. Он рассчитывает гонку и разгружает компьютер создателя.'
      : serverUnavailable
    else note.textContent = !endpoints.peerEnabled ? peerUnavailable
      : !this.available.rtc ? 'Этот браузер не поддерживает WebRTC.'
      : 'Гонку ведёт создатель комнаты. При поиске и подключении игроки могут видеть сетевые адреса друг друга.'
  }
  private open(pane: Pane) {
    this.cancelSearch()
    this.pane = pane
    this.get('.rooms').dataset.view = pane
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-pane]'))
      button.setAttribute('aria-pressed', String(button.dataset.pane === pane))
    for (const panel of this.root.querySelectorAll<HTMLElement>('[data-panel]'))
      panel.hidden = panel.dataset.panel !== pane
    const create = this.get<HTMLButtonElement>('[data-act="create"]')
    const join = this.get<HTMLButtonElement>('[data-act="join"]')
    create.hidden = pane !== 'create'
    join.hidden = pane === 'create'
    create.disabled = join.disabled = !this.available[this.transport]
    if (pane === 'search') void this.search()
    else this.preview()
    this.connectionInfo()
  }
  private tracks() {
    const ids = this.order.filter(id => events[id].kind === this.select('race-kind').value)
    const select = this.select('venue')
    select.innerHTML = ids.map(id => `<option value="${id}">${events[id].title}</option>`).join('')
    for (const step of this.root.querySelectorAll<HTMLButtonElement>('[data-step]')) step.disabled = ids.length <= 1
  }
  private car() {
    const id = Number(this.select('model').value)
    const model = models[id], build = this.garage.find(b => b.id === id)
    const spec = build ? tune(build) : model
    this.get<HTMLImageElement>('.rooms-car img').src = rosterImage(id, import.meta.env.BASE_URL)
    this.get('.rooms-car small').textContent = `${model.drive}  ·  ${spec.hp} л. с.  ·  ${build ? 'Тюнинг' : 'Сток'}`
  }
  cancelSearch() {
    this.generation++
    this.stop?.()
    this.stop = undefined
  }
  resumeSearch() {
    if (this.pane === 'search') void this.search()
  }
  private async search() {
    this.cancelSearch()
    const current = this.generation
    const update = (rows: Listing[], state: Discovery) => {
      if (current !== this.generation) return
      this.rows = rows
      this.state = state
      this.list()
    }
    update([], 'search')
    try {
      const { findRooms } = this.transport === 'wss'
        ? await import('../multiplayer/colyseus')
        : await import('../multiplayer/direct')
      if (current === this.generation) this.stop = findRooms(update)
    } catch {
      update([], 'retry')
    }
  }
  private list() {
    const mode = this.select('room-mode').value
    const free = this.get<HTMLInputElement>('#room-free').checked
    const rows = this.rows.filter(r => (!mode || events[r.event].kind === mode) && (!free || !full(r)))
      .sort((a, b) => Number(full(a)) - Number(full(b)) || b.players - a.players || a.code.localeCompare(b.code))
    const hint = this.get('#room-hint')
    const status = {
      search: 'Идёт поиск…',
      online: 'Комнат ' + rows.length + ' из ' + this.rows.length,
      empty: 'Открытых комнат нет',
      retry: 'Нет связи со списком',
    }[this.state]
    if (hint.textContent !== status) hint.textContent = status
    const list = this.get('#room-list')
    const key = JSON.stringify([this.state, rows])
    if (list.dataset.rows !== key) {
      const focus = list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.row : undefined
      const scroll = list.scrollTop
      list.dataset.rows = key
      list.innerHTML = rows.length ? rows.map(r => {
        const e = onlineEvent(r.event, r.laps)
        return `<button class="room-entry" data-row="${r.code}">
          <span><strong>${e.title}</strong><small>${kinds[e.kind]} · ${distance(e)} · ${r.code}</small></span>
          <span>${r.players} / ${raceCapacity(r.event)}<small>${full(r) ? 'Мест нет' : 'Готовы ' + r.ready}</small></span>
        </button>`
      }).join('') : `<div class="rooms-empty">${icon('target')}<span>${{
        search: 'Ищем открытые комнаты…',
        online: 'Подходящих комнат нет. Измени фильтры.',
        empty: 'Создай свою комнату или дождись других пилотов.',
        retry: 'Повторяем поиск. По коду можно войти сразу.',
      }[this.state]}</span></div>`
      list.scrollTop = scroll
      if (focus) list.querySelector<HTMLElement>('[data-row="' + focus + '"]')?.focus({ preventScroll: true })
    }
    if (rows.length && !rows.some(r => r.code === this.selected)) this.selected = rows[0].code
    if (!rows.length && this.state === 'online') this.selected = ''
    this.highlight()
  }
  private highlight() {
    for (const entry of this.root.querySelectorAll<HTMLElement>('[data-row]'))
      entry.setAttribute('aria-pressed', String(entry.dataset.row === this.selected))
    this.preview()
  }
  private row() {
    return this.rows.find(r => r.code === this.selected)
  }
  private preview() {
    const row = this.pane === 'search' ? this.row() : undefined
    const create = this.pane === 'create'
    const preview = this.get('.rooms-preview'), cover = this.get('.rooms-cover')
    preview.hidden = !create && !row
    cover.hidden = !preview.hidden
    this.get<HTMLButtonElement>('[data-act="join"]').disabled =
      !this.available[this.transport] || (this.pane === 'search' && (!row || full(row)))
    if (preview.hidden) {
      this.get('.rooms-cover div').innerHTML = this.pane === 'code'
        ? '<h3>По приглашению</h3><p>Трассу и правила выбирает создатель. Ты увидишь их в лобби до старта.</p>'
        : '<h3>Открытые комнаты</h3><p>Выбери комнату в списке, чтобы увидеть маршрут и свободные места.</p>'
      return
    }
    const select = this.select('venue')
    const id = row?.event ?? Number(select.value)
    const e = onlineEvent(id, row?.laps)
    this.get('#route-number').textContent = pad(select.selectedIndex + 1) + ' / ' + pad(select.length)
    const place = e.dragCourse === 'terraces' ? 'Аэродром Вектор' : raceLocation(e)
    this.get('.rooms-place').innerHTML = `${icon('pin')} ${place}<span>${kinds[e.kind]}</span>`
    this.get('.rooms-track').textContent = e.title
    const { closed } = showRoute(preview, id, row?.laps)
    this.get('.rooms-legend').innerHTML = closed
      ? '<span>Старт и финиш</span>'
      : '<span>Старт</span><span>Финиш</span>'
    const fact = (label: string, value: string) => `<div><small>${label}</small><strong>${value}</strong></div>`
    this.get('.rooms-facts').innerHTML =
      fact(e.kind === 'duel' ? 'Этапы' : 'Дистанция', distance(e)) +
      (e.kind === 'circuit' ? fact('Круги', String(e.laps)) : '') +
      fact(row ? 'Участники' : 'Мест на старте', (row ? row.players + ' / ' : '') + raceCapacity(id)) +
      (row ? fact('Машина хоста', models[row.model].name) : '')
  }
  request(create: boolean) {
    if (create !== (this.pane === 'create')) return
    const row = this.pane === 'search' ? this.row() : undefined
    if (this.pane === 'search' && (!row || full(row))) return
    const field = this.get<HTMLInputElement>('#code')
    const code = create ? '' : row?.code ?? inviteCode(field.value)
    if (!create && !code) {
      field.setAttribute('aria-invalid', 'true')
      this.get('#code-hint').textContent = 'Проверь код. Нужны 8 символов WebRTC или 9 символов WSS.'
      field.focus()
      field.select()
      return
    }
    const mode = code ? transportOf(code) : this.transport
    if (!this.available[mode]) return
    return {
      code,
      server: mode === 'wss' ? endpoints.server : '',
      model: Number(this.select('model').value),
      event: row?.event ?? Number(this.select('venue').value),
      listed: create && this.select('visibility').value === 'public',
    }
  }
  busy(action?: 'create' | 'join') {
    const overlay = this.get('.rooms-connecting')
    overlay.hidden = !action
    this.get('.rooms').inert = !!action
    if (action) {
      this.cancelSearch()
      this.get('.rooms-connecting strong').textContent = action === 'create' ? 'Создаём комнату…' : 'Входим в комнату…'
      this.get('[data-act="cancel-join"]').focus({ preventScroll: true })
    } else {
      this.resumeSearch()
      this.get(this.pane === 'code' ? '#code' : '[data-pane="' + this.pane + '"]').focus({ preventScroll: true })
    }
  }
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
