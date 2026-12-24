// Keep interactive controls mounted while the host broadcasts readiness changes.
// Links/selection markers are server-authoritative; comparing stock cars never touches a career save.
import { models } from '../../shared/catalog'
import { colors, venues, maxRaceEntrants, type Lobby } from '../../shared/network'
import { events, kinds } from '../../shared/race'
import { starterMetrics } from '../profiles/starterSpecs'
const ids = models.map((_, id) => id)
const headings = ['0–80 км/ч', 'Скорость', 'Сцепление', 'Торможение']
const fullLabels = ['Разгон до 80 км/ч', 'Предельная скорость', 'Сцепление', 'Тормозной путь с 80 км/ч']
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
function modelRows() {
  return models
    .map((m, id) => {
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
        )}"><span class="pit-model-name"><i style="--paint:${m.paint}"></i><span><strong>${m.name}</strong><small>${m.drive} · ${m.hp} л. с.</small></span></span>${cells}</button>`
    })
    .join('')
}
export function lobbyShell(id: string, direct: boolean, visibility?: string, codeOnly = false) {
  return `<section class="pit" aria-label="Сетевое лобби">
    <div class="pit-topline"><button class="ghost" data-act="home">← Выйти в меню</button></div>
    <div class="pit-banner"><div><span class="pit-kicker">ЛИОРА　/　${direct ? 'WebRTC' : 'Colyseus'}</span><h2>Стартовая решётка</h2></div><div class="pit-invite"><span>КОМНАТА</span><code>${safe(id)}</code><button class="ghost" data-act="copy">${direct && !codeOnly ? 'Скопировать ссылку' : 'Скопировать код'}</button></div></div>
    ${visibility ? '<p class="publication" role="status">' + visibility + '</p>' : ''}
    <div class="pit-workbench"><section class="pit-fleet" aria-labelledby="pit-fleet-label"><div class="pit-strip"><span>01　/　АВТОПАРК</span><b>ЗАВОДСКОЙ КЛАСС</b></div>
      <h3 id="pit-fleet-label">Твоя машина</h3><p>Нажми на модель, чтобы выбрать её для гонки. Длиннее шкала — лучше показатель.</p>
      <div class="pit-row-head" aria-hidden="true"><span>Модель</span>${headings.map((h) => '<span>' + h + '</span>').join('')}</div>
      <div class="pit-models">${modelRows()}</div><p class="pit-note">Разгон и торможение измерены на сухом асфальте. Изменение состава, машины или маршрута снимает готовность.</p>
    </section>
    <aside class="pit-stack"><section class="pit-selected" aria-label="Выбранная модель"><img alt="" width="360" height="240" decoding="async"><div><span class="pit-kicker">ВЫБРАНО</span><strong></strong><small></small><button class="pit-jump" data-act="lobbycars">К выбору машины ↓</button></div></section>
    <section class="pit-race"><div class="pit-strip"><span>02　/　МАРШРУТ</span></div><h3 class="pit-route-name"></h3><p class="pit-route-facts"></p>
      <div class="pit-owner" hidden><label>Сменить гонку<select id="lobby-event">${venues.map((i) => `<option value="${i}">${events[i].title}</option>`).join('')}</select></label>
      <label>Боты на старте<select id="lobby-bots">${Array.from({ length: maxRaceEntrants }, (_, i) => `<option value="${i}">${i}</option>`).join('')}</select></label><button class="ghost" data-act="fillbots">Заполнить ботами</button></div>
    </section><section class="pit-field"><div class="pit-strip"><span>03　/　УЧАСТНИКИ</span><b class="pit-count"></b></div><ol>${Array.from({ length: maxRaceEntrants }, (_, i) => `<li><i style="--seat:${colors[i]}">${String(i + 1).padStart(2, '0')}</i><span></span><small></small></li>`).join('')}</ol>
      <button data-act="ready" class="primary wide-btn" aria-pressed="false">Готов</button><p class="pit-status" role="status"></p>
    </section></aside></div></section>`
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
  const e = events[grid.event],
    bots = grid.racers.filter((d) => d.bot).length,
    humans = grid.racers.length - bots,
    available = maxRaceEntrants - humans
  setText(el('.pit-route-name'), e.title)
  setText(el('.pit-route-facts'), kinds[e.kind] + ' · ' + fmt(Math.round(e.length)) + ' м')
  el('.pit-owner').hidden = grid.owner !== self
  for (const control of el('.pit-owner').querySelectorAll<HTMLButtonElement | HTMLSelectElement>(
    'button,select',
  ))
    control.disabled = grid.owner !== self
  align(el<HTMLSelectElement>('#lobby-event'), grid.event)
  const picks = el<HTMLSelectElement>('#lobby-bots')
  for (const option of picks.options) option.disabled = Number(option.value) > available
  align(picks, bots)
  el<HTMLButtonElement>('[data-act="fillbots"]').disabled = grid.owner !== self || bots === available
  setText(el('.pit-count'), grid.racers.length + ' / ' + maxRaceEntrants)
  const model = models[mine.model],
    hero = el<HTMLImageElement>('.pit-selected img')
  if (hero.dataset.model !== String(mine.model)) {
    hero.dataset.model = String(mine.model)
    hero.src = rosterImage(mine.model, base)
    hero.alt = model.name + ' — игровая модель'
    setText(el('.pit-selected strong'), model.name)
    setText(
      el('.pit-selected small'),
      model.drive + ' · ' + fmt(model.hp) + ' л. с. · ' + fmt(model.kg) + ' кг',
    )
    for (const [i, row] of [...root.querySelectorAll<HTMLElement>('.pit-model')].entries())
      row.setAttribute('aria-pressed', String(i === mine.model))
  }
  for (const [i, li] of [...root.querySelectorAll<HTMLElement>('.pit-field li')].entries()) {
    const d = grid.racers[i]
    li.classList.toggle('pit-open', !d)
    setText(li.querySelector('span')!, d ? models[d.model].name : 'Свободное место')
    setText(
      li.querySelector('small')!,
      d
        ? [
            d.id === self ? 'Вы' : '',
            d.bot ? 'Бот' : d.id === grid.owner ? 'Хост' : '',
            d.ready || d.bot ? 'Готов' : 'Ожидает',
          ]
            .filter(Boolean)
            .join(' · ')
        : '—',
    )
  }
  const ready = el<HTMLButtonElement>('[data-act="ready"]')
  setText(ready, mine.ready ? 'Отменить готовность' : 'Готов')
  ready.setAttribute('aria-pressed', String(mine.ready))
  setText(
    el('.pit-status'),
    grid.racers.length < 2
      ? grid.owner === self
        ? 'Добавь бота или пригласи ещё одного пилота.'
        : 'Ожидаем второго участника.'
      : 'Пилоты готовы: ' +
          grid.racers.filter((d) => !d.bot && d.ready).length +
          ' из ' +
          humans +
          '. Старт после готовности всех.',
  )
}
