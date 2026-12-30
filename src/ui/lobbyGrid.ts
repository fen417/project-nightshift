// Keep interactive controls mounted while the host broadcasts readiness changes.
// Links/selection markers are server-authoritative; comparing stock cars never touches a career save.
import { models, tune } from '../../shared/catalog'
import { serverPattern } from '../multiplayer/roomCode'
import { freeBuild } from '../profiles/freeGarage'
import { colors, venues, maxRaceEntrants, raceCapacity, type Lobby } from '../../shared/network'
import { kinds } from '../../shared/race'
import { onlineEvent, defaultCircuitLaps, maxCircuitLaps } from '../../shared/onlineCourses'
import { raceOptions, raceDistance } from './raceOptions'
import { icon } from './icons'
import { showRoute } from './raceRoute'
import { duelRules } from '../../shared/duel'
import { racePoliceEligible } from '../../shared/police/racePolice'
import { starterMetrics } from '../profiles/starterSpecs'
const ids = models.map((_, id) => id)
const headings = ['0–80 км/ч', 'Скорость', 'Сцепление', 'Торможение']
const fullLabels = ['Разгон до 80 км/ч', 'Скорость на сухом стенде, сток', 'Сцепление', 'Тормозной путь с 80 км/ч']
const fmt = (n: number) => n.toLocaleString('ru-RU')
const safe = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
export function rosterImage(id: number, base: string) {
  return (
    base +
    (['yarix', 'volf', 'verto'].includes(models[id].shape) ? 'starters/' : 'roster/') +
    models[id].shape +
    '.webp'
  )
}
function modelRows(stockOnly = false) {
  return models
    .map((m, id) => {
      const build=stockOnly ? undefined : freeBuild(id), spec=build?tune(build):m
      const cells = starterMetrics(id, ids)
        .map(
          (v, i) =>
            `<span class="pit-metric" title="${fullLabels[i]}: ${v.value}"><small>${headings[i]}</small><b>${v.value}</b><i aria-hidden="true" style="--amount:${v.pct}%"></i></span>`,
        )
        .join('')
      return `<button class="pit-model" data-act="lobbymodel.${id}" aria-pressed="false" aria-label="Выбрать ${m.name}. ${starterMetrics(
        id,
        ids,
      )
        .map((v) => v.label + ': ' + v.value)
        .join(
          '. ',
        )}"><span class="pit-model-name"><i style="--paint:${build?.paint ?? m.paint}"></i><span><strong>${m.name}</strong><small>${m.drive} · ${spec.hp} л. с.${build?' · ТЮНИНГ':''}</small></span></span>${cells}</button>`
    })
    .join('')
}
export function lobbyShell(id: string, visibility?: string, codeOnly = false) {
  return `<section class="pit" aria-label="Сетевое лобби">
    <div class="rooms-bar">
      <button class="rooms-back" data-act="home">${icon('back')} Выйти в меню</button>
      ${visibility ? '<span class="publication" role="status">' + visibility + '</span>' : ''}
    </div>
    <div class="pit-banner">
      <div class="rooms-title"><h2>Стартовая решётка</h2></div>
      <div class="pit-invite"><span>${serverPattern.test(id) ? 'Сервер WSS' : 'WebRTC'}</span><code>${safe(id)}</code>
        <button data-act="copy">${codeOnly ? 'Скопировать код' : 'Скопировать ссылку'}</button>
      </div>
    </div>
    <div class="pit-workbench">
      <section class="pit-race">
        <div class="pit-title"><h3 class="pit-route-name"></h3><p class="pit-route-facts"></p></div>
        <race-route></race-route>
        <details id="pit-duel" hidden><summary>Правила дуэли</summary><p id="pit-duel-rules">${duelRules}</p></details>
        <div class="pit-owner" hidden>
          <label>Гонка<select id="lobby-event">${raceOptions(venues, raceCapacity)}</select></label>
          <label id="lobby-lap-row" hidden>Круги<select id="lobby-laps">${Array.from({ length: maxCircuitLaps }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('')}</select></label>
          <label>Боты<select id="lobby-bots">${Array.from({ length: maxRaceEntrants }, (_, i) => `<option value="${i}">${i}</option>`).join('')}</select></label>
          <button data-act="fillbots">Заполнить ботами</button>
        </div>
        <div class="pit-rules">
          ${[['common-car', 'Одна модель для всех'], ['stock', 'Только сток'], ['dry', 'Без дождя'], ['police', 'Полиция в гонке']].map(([key, label]) =>
            `<label><input type="checkbox" id="lobby-${key}" aria-describedby="lobby-${key}-note"><span>${label}<small id="lobby-${key}-note"></small></span></label>`
          ).join('')}
        </div>
      </section>
      <section class="pit-fleet" hidden aria-labelledby="pit-fleet-label">
        <div class="pit-title"><h3 id="pit-fleet-label">Твоя машина</h3><button data-act="lobbytrack">${icon('back')} К трассе</button></div>
        <p class="pit-car-rule"></p>
        <div class="pit-row-head" aria-hidden="true"><span>Модель</span>${headings.map((h) => '<span>' + h + '</span>').join('')}</div>
        <div class="pit-models">${modelRows()}</div><p class="pit-note"></p>
      </section>
      <aside class="pit-stack">
        <section class="pit-selected" aria-label="Выбранная модель">
          <img alt="" width="360" height="240" decoding="async">
          <div><span class="rooms-caption">Твоя машина</span><strong></strong><small></small></div>
          <div class="pit-tools">
            <button data-act="lobbycars" aria-expanded="false">${icon('car')} Сменить машину</button>
            <button data-act="lobbytune">${icon('cfg')} Тюнинг машины</button>
          </div>
        </section>
        <section class="pit-field">
          <div class="pit-title"><h3>Участники</h3><b class="pit-count"></b></div>
          <ol>${Array.from({ length: maxRaceEntrants }, (_, i) => `<li><i style="--seat:${colors[i]}">${String(i + 1).padStart(2, '0')}</i><span></span><small></small></li>`).join('')}</ol>
          <p class="pit-status" role="status"></p>
          <button data-act="ready" class="rooms-go" aria-pressed="false">Готов</button>
        </section>
      </aside>
    </div>
  </section>`
}

export function lobbyFleet(root: HTMLElement, open: boolean) {
  const fleet = root.querySelector<HTMLElement>('.pit-fleet')
  if (!fleet || fleet.hidden === !open) return false
  const button = root.querySelector<HTMLButtonElement>('[data-act="lobbycars"]')!
  if (open && button.disabled) return false
  fleet.hidden = !open
  root.querySelector<HTMLElement>('.pit-race')!.hidden = open
  button.setAttribute('aria-expanded', String(open))
  button.innerHTML = open ? icon('map') + ' К трассе' : icon('car') + ' Сменить машину'
  if (open) {
    fleet.scrollIntoView({ block: 'nearest' })
    fleet.querySelector<HTMLElement>('.pit-model[aria-pressed="true"]')?.focus()
  } else {
    button.focus({ preventScroll: true })
    root.querySelector<HTMLElement>('.pit-race')!.scrollIntoView({ block: 'nearest' })
  }
  return true
}

const setText = (node: Element, value: string) => {
  if (node.textContent !== value) node.textContent = value
}
const align = (sel: HTMLSelectElement, value: number) => {
  if (sel.dataset.synced !== String(value)) {
    sel.value = sel.dataset.synced = String(value)
  }
}
export function updateLobby(root: HTMLElement, grid: Lobby, self: string, base: string) {
  const el = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!
  const mine = grid.racers.find((d) => d.id === self)
  if (!mine) return
  const e = onlineEvent(grid.event, grid.laps),
    bots = grid.racers.filter((d) => d.bot).length,
    humans = grid.racers.length - bots,
    capacity = raceCapacity(grid.event),
    available = Math.max(0, capacity - humans)
  showRoute(root, grid.event, grid.laps)
  setText(el('.pit-route-name'), e.title)
  const distance = e.kind === 'duel' ? '2 × ' + raceDistance(e.length / 2) : raceDistance(e.length)
  setText(el('.pit-route-facts'), kinds[e.kind] + ' · ' + distance + (e.kind === 'circuit' ? ' · ' + e.laps + ' кр.' : ''))
  el('#pit-duel').hidden = e.kind !== 'duel'
  const owner = grid.owner === self, common = !!grid.commonCar, locked = common && !owner
  el('.pit-owner').hidden = !owner
  for (const control of el('.pit-owner').querySelectorAll<HTMLButtonElement | HTMLSelectElement>(
    'button,select',
  ))
    control.disabled = grid.owner !== self
  const eventSelect = el<HTMLSelectElement>('#lobby-event')
  for (const option of eventSelect.options) {
    const id = Number(option.value)
    option.disabled = raceCapacity(id) < humans
    // The menu lists each event's default distance. Keep the selected one in
    // sync with this room's lap count without rebuilding a focused select.
    const title = id === grid.event && e.kind === 'circuit'
      ? e.title + ' · ' + distance + ' · до ' + capacity + ' чел.'
      : option.text
    if (option.label !== title) option.label = title
  }
  align(eventSelect, grid.event)
  const laps = el<HTMLSelectElement>('#lobby-laps')
  el('#lobby-lap-row').hidden = e.kind !== 'circuit'
  laps.disabled = !owner || e.kind !== 'circuit'
  if (e.kind === 'circuit') align(laps, grid.laps ?? defaultCircuitLaps(grid.event)!)
  const commonRule = el<HTMLInputElement>('#lobby-common-car')
  commonRule.disabled = !owner
  commonRule.checked = common
  const stockOnly = !!grid.stockOnly
  const stockRule = el<HTMLInputElement>('#lobby-stock')
  stockRule.disabled = !owner
  stockRule.checked = stockOnly
  setText(el('#lobby-stock-note'), stockOnly
    ? 'Заводские характеристики и внешний вид. Ваш тюнинг сохранён в гараже.'
    : 'Разрешён личный тюнинг.')
  const fleet = el('.pit-models')
  if ((fleet.dataset.stock === 'true') !== stockOnly) {
    const scroll = fleet.scrollTop
    fleet.innerHTML = modelRows(stockOnly)
    fleet.scrollTop = scroll
    fleet.dataset.stock = String(stockOnly)
  }
  const tuneButton = el<HTMLButtonElement>('[data-act="lobbytune"]')
  tuneButton.disabled = stockOnly
  if (tuneButton.dataset.locked !== String(stockOnly)) {
    tuneButton.dataset.locked = String(stockOnly)
    tuneButton.innerHTML = icon(stockOnly ? 'lock' : 'cfg') + (stockOnly ? ' Только сток' : ' Тюнинг машины')
  }
  setText(el('.pit-note'), stockOnly
    ? 'Все машины в заводской комплектации. Изменение маршрута или правил снимает готовность.'
    : 'Шкалы показывают заводские замеры. Мощность и масса выбранной машины учитывают тюнинг. Изменение маршрута или правил снимает готовность.')
  setText(el('#lobby-common-car-note'), common && stockOnly ? 'Хост выбирает одну заводскую модель для всех.' : common
    ? owner ? 'Вы выбираете общую модель. У пилотов свой сохранённый тюнинг, у ботов — заводской.' : 'Хост выбирает общую модель; ваш сохранённый тюнинг остаётся вашим.'
    : owner ? 'Каждый выбирает свою машину.' : 'Хост разрешил выбирать собственную машину.')
  setText(el('#pit-fleet-label'), common ? 'Модель всего лобби' : 'Твоя машина')
  setText(el('.pit-car-rule'), stockOnly
    ? (locked ? 'Модель выбрана хостом.' : 'Выбери модель в заводской комплектации.')
    : locked
    ? 'Выбор модели заблокирован хостом. В заезде используется твой сохранённый тюнинг этой модели или заводская комплектация.'
    : common
      ? 'Все едут на выбранной модели, каждый со своим сохранённым тюнингом (или стоком). Боты — сток.'
      : 'Нажми на модель, чтобы выбрать её для гонки. Сохранённый свободный тюнинг применяется автоматически.')
  if (locked) lobbyFleet(root, false)
  el<HTMLButtonElement>('[data-act="lobbycars"]').disabled = locked
  const dry = el<HTMLInputElement>('#lobby-dry')
  dry.disabled = !owner
  dry.checked = !!grid.dry
  setText(el('#lobby-dry-note'), dry.checked
    ? 'Сухая трасса без луж и отражений.'
    : 'Дождь · мокрая трасса.')
  const police = el<HTMLInputElement>('#lobby-police'), eligible = racePoliceEligible(e, true)
  police.disabled = grid.owner !== self || !eligible
  police.checked = !!grid.police
  setText(el('#lobby-police-note'), !eligible
    ? 'Недоступно в этом режиме.'
    : grid.owner !== self
      ? (grid.police ? 'Включено хостом · преследование лидеров и заслоны без шипов.' : 'Выключено хостом.')
      : grid.police ? 'Полиция преследует двух лидеров. На маршруте возможны заслоны без шипов.' : 'Чистый заезд без полиции.')
  const picks = el<HTMLSelectElement>('#lobby-bots')
  for (const option of picks.options) option.disabled = Number(option.value) > available
  align(picks, bots)
  el<HTMLButtonElement>('[data-act="fillbots"]').disabled = grid.owner !== self || bots === available
  setText(el('.pit-count'), grid.racers.length + ' / ' + capacity)
  const model = mine.build ? tune(mine.build) : models[mine.model],
    hero = el<HTMLImageElement>('.pit-selected img')
  if (hero.dataset.model !== String(mine.model)) {
    hero.dataset.model = String(mine.model)
    hero.src = rosterImage(mine.model, base)
    hero.alt = model.name + ' — игровая модель'
  }
  for (const [i, row] of [...root.querySelectorAll<HTMLButtonElement>('.pit-model')].entries()) {
    row.setAttribute('aria-pressed', String(i === mine.model))
    row.disabled = locked
  }
  setText(el('.pit-selected strong'), model.name + (common ? ' · ОБЩАЯ МОДЕЛЬ' : '') + (stockOnly ? ' · СТОК' : mine.build ? ' · ТЮНИНГ' : ''))
  setText(el('.pit-selected small'), model.drive + ' · ' + fmt(model.hp) + ' л. с. · ' + fmt(Math.round(model.kg)) + ' кг')
  for (const [i, li] of [...root.querySelectorAll<HTMLElement>('.pit-field li')].entries()) {
    const d = grid.racers[i]
    li.hidden = i >= capacity
    li.classList.toggle('pit-open', !d)
    li.classList.toggle('pit-ready', !!d && (d.bot || d.ready) && !d.editing)
    setText(li.querySelector('span')!, d ? d.name
      ? d.name + ' · ' + models[d.model].name
      : d.bot ? 'Бот ' + (i + 1) + ' · ' + models[d.model].name
      : models[d.model].name : 'Свободное место')
    setText(
      li.querySelector('small')!,
      d
        ? [
            d.id === self ? 'Вы' : '',
            d.bot ? 'Бот' : d.id === grid.owner ? 'Хост' : '',
            stockOnly ? 'СТОК' : d.build ? 'ТЮНИНГ' : '',
            d.editing ? 'В тюнинге' : d.ready || d.bot ? 'Готов' : 'Ожидает',
          ]
            .filter(Boolean)
            .join(' · ')
        : '—',
    )
  }
  const ready = el<HTMLButtonElement>('[data-act="ready"]')
  setText(ready, mine.ready ? 'Отменить готовность' : 'Готов')
  ready.setAttribute('aria-pressed', String(mine.ready))
  ready.disabled = !!mine.editing
  const status = el('.pit-status')
  const revision = String(grid.revision ?? '')
  const readyCount = grid.racers.filter((d) => !d.bot && d.ready).length
  const reset = !!status.dataset.revision && status.dataset.revision !== revision && Number(status.dataset.ready) > 0 && readyCount === 0
  status.dataset.revision = revision
  status.dataset.ready = String(readyCount)
  setText(
    status,
    grid.racers.length < 2
      ? grid.owner === self
        ? 'Добавь бота или пригласи ещё одного пилота.'
        : 'Ожидаем второго участника.'
      : (reset ? 'Готовность всех пилотов сброшена. ' : '') + 'Пилоты готовы: ' +
          readyCount +
          ' из ' +
          humans +
          (grid.racers.some(d => d.editing) ? '. Старт после выхода из тюнинга и готовности всех.' : '. Старт после готовности всех.'),
  )
}
