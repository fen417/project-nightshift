import './cityMap.css'
import { hotContract, hotStamp } from '../../shared/police/hotRun'
import { isLumenRoad } from '../../shared/lumen'
import { areaOf, northRoadStart, roadNames, type Pose } from '../../shared/roads'
import { districts, events, finale, type Kind, kinds, optionalRace } from '../../shared/race'
import { closest, routeSegments } from '../../shared/roadGraph'
import {
  category,
  escapePlace,
  tint,
  places,
  contracts,
  depots,
  type Place,
  type Category,
  numberOf,
} from '../world/venues'
import type { Roam } from '../world/roam'
import { icon, money, clock } from './icons'
import { repair } from '../career'
import { keyText } from '../input'
import { capturedColor, ownerColor, crest, crewColors, raceBrief, raceIcon, territoryStrip } from './career'
import { unread } from './radio'
import { forestColor, mapRaces } from './raceOptions'
const categories: Category[] = ['race', 'shop', 'station', 'job', 'hideout', 'landmark']
const filtered = (k: Category) =>
  places.filter((p) => (k === 'hideout' || k === 'breaker' ? escapePlace(p) : p.kind === k))
export const metres = (d: number) =>
  d > 999
    ? (d / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' км'
    : Math.max(0, Math.round(d)) + ' м'
const area = (p: Place) => (p.kind === 'race' ? events[p.id].area : areaOf(p.ri, p.s))
function zone(p: Place) {
  if (p.ri >= northRoadStart) return 'Северный бор'
  if ((p.kind === 'landmark' && isLumenRoad(p.ri)) || (p.kind === 'race' && events[p.id].lumen)) return 'Люмен'
  return districts[area(p)].name
}
const symbols = {
  landmark: 'pin',
  race: 'flag',
  station: 'pin',
  job: 'cup',
  shop: 'car',
  pin: 'pin',
  hideout: 'hideout',
  breaker: 'breaker',
} as const
const visited = (r: Roam, p: Place) => {
  const a = r.career.p
  return p.kind === 'job'
    ? a.jobs.includes('delivery-' + p.id)
    : p.kind === 'race'
      ? a.wins.includes(p.id)
      : !escapePlace(p) && p.kind !== 'pin' && p.kind !== 'landmark' && a.discovered.includes(p.id)
}
export function pointColor(r: Roam, p: Place) {
  if (p.kind === 'race') {
    const e = events[p.id]
    if (r.career.p.wins.includes(p.id)) return capturedColor
    return e.north ? forestColor : e.lumen ? tint.landmark : ownerColor(r.career, e.area)
  }
  return tint[p.kind]
}
function details(r: Roam, p: Place, mode?: Kind) {
  if (r.delivery) {
    const spec = contracts[r.delivery.id]
    return `<h3>Заказ в пути</h3><h2>${spec.name}</h2><p>${spec.cargo}</p>
    <div class="line">Осталось<b>${clock(r.delivery.deadline - r.now)}</b></div>
    <div class="line">Остановка<b>${r.delivery.cargo} / ${spec.route.length - 1}</b></div>
    <h3>Пункт доставки</h3><h2>${p.label}</h2><p>${p.detail}</p>`
  }
  if (p.kind === 'race') {
    const special = hotContract(p.id)
    return raceBrief(r.career, p.id, mode) + (special && r.available(p) ? `<p><b>Адреналин · ${special.title}</b><br>Радар через ${metres(special.radar)} после старта. После финиша уйдите от полиции и остановитесь в любом укрытии. ${r.career.p.badges.includes(hotStamp(p.id)) ? 'Разовая награда получена' : 'За первый успех: +' + money(special.credits)}. Карьерный старт остаётся обычным.</p>` : '')
  }
  const head = `<h3>${zone(p)} · ${roadNames[p.ri]}</h3><h2>${p.label}</h2><p>${p.detail}</p>`
  if (p.kind === 'job') {
    const j = contracts[p.id]
    return (
      head +
      `<p>${j.cargo}</p><p class="waypoints">${j.route.map((i) => depots[i].label).join('　›　')}</p>
      <div class="line">Время<b>${j.time} с</b></div><div class="line">Оплата<b>${money(r.reward(p.id))}</b></div>`
    )
  }
  if (p.kind === 'hideout')
    return (
      head +
      '<p>Уйдите из поля зрения и заедьте под зелёный навес. На скорости до 12 км/ч время поиска идёт в пять раз быстрее.</p>'
    )
  if (p.kind === 'breaker')
    return (
      head +
      (r.available(p)
        ? '<p>На скорости от 24 км/ч сбейте одну из полосатых опор. Завал выведет из строя экипажи под конструкцией.</p>'
        : '<p>Проезд расчищают после обрушения.</p>')
    )
  if (p.kind === 'landmark') return head + '<p>Проложите маршрут и приезжайте своим ходом. ' +
    (isLumenRoad(p.ri) ? 'Въезд в Люмен со стороны Старого карьера или Коксохима. ' : '') +
    (p.ri >= northRoadStart ? 'Въезды в бор есть на мысе Семи Ветров и Радиогорном перевале. ' : '') +
    'Захват территории не требуется.</p>'
  if (p.kind === 'pin') return head + '<p>Нажмите на любую улицу, чтобы перенести отметку.</p>'
  return (
    head +
    (p.kind === 'shop'
      ? '<p>Покупка автомобилей, детали, стиль, ремонт и осмотр. После посещения можно вернуться на эту улицу.</p>'
      : `<p>Быстрый ремонт кузова без поездки в мастерскую.</p><div class="line">Ремонт<b>${money(repair(r.career.build))}</b></div>`)
  )
}
export function mapPanel(r: Roam, p: Place, player: Pose, mode?: Kind) {
  const c = r.career,
    a = area(p),
    messages = unread(c)
  const groups = filtered(p.kind).filter((q) => !mode || q.kind !== 'race' || events[q.id].kind === mode)
  if (p.kind === 'landmark' && p.ri >= northRoadStart)
    groups.sort((a, b) => Number(b.ri >= northRoadStart) - Number(a.ri >= northRoadStart))
  const tabAction = (k: Category) =>
    k === 'landmark' ? 'landmarks' : k === 'race' ? 'races' : 'spot.' + numberOf(filtered(k)[0])
  const travel = routeSegments(closest(player, r.road), p).reduce((n, s) => n + s.length, 0)
  const dist = travel < 12 ? 'Рядом' : metres(travel)
  const racing = p.kind === 'race'
  const north = racing && !!events[p.id].north
  const districtRace = racing && !optionalRace(events[p.id])
  const list =
    r.delivery || racing
      ? ''
      : groups
          .map(
            (q) => `<button data-act="spot.${numberOf(q)}" class="${q === p ? 'chosen' : ''}">
      ${icon(visited(r, q) ? 'check' : symbols[q.kind])}<span>${q.label}<small>${zone(q)}</small></span></button>`,
          )
          .join('')
  const pins = (r.delivery || p.kind === 'pin' ? [p] : groups)
    .map((q) => {
      const won = visited(r, q),
        locked = !r.available(q)
      const challenge = q.kind === 'race' ? c.streetChallenge(q.id) : undefined
      const boss = q.kind === 'race' && (q.id === finale || !!challenge)
      const label = challenge ? 'Дуэль · ' + challenge.title + ' / ' + q.label
        : q.kind === 'race' && events[q.id].north ? q.label + ' · ' + kinds[events[q.id].kind] : q.label
      return `<button class="spot ${q === p ? 'selected' : ''} ${locked ? 'locked' : ''} ${won ? 'won' : ''} ${boss ? 'crown' : ''}"
    style="--point:${pointColor(r, q)}" data-place="${numberOf(q)}" ${p.kind === 'pin' || r.delivery ? 'tabindex="-1"' : 'data-act="spot.' + numberOf(q) + '"'} aria-pressed="${q === p}"
    aria-label="${label}${locked ? ' · закрыто' : won ? ' · пройдено' : ''}" title="${label}">${q.kind === 'race' ? raceIcon(q.id) : icon(symbols[q.kind])}${locked ? icon('lock') : won ? icon('check') : ''}</button>`
    })
    .join('')
  const info = escapePlace(p)
    ? 'Уходы ' + c.p.escapes + ' · Задержания ' + c.p.arrests + ' · Выведено ' + c.p.takedowns
    : r.delivery
      ? contracts[r.delivery.id].name
      : p.kind === 'job'
        ? 'Заказы　' + c.p.jobs.length + ' / ' + contracts.length
        : racing
          ? 'Победы　' + c.p.wins.length + ' / ' + events.length
          : p.kind === 'landmark' ? 'Свободная поездка' : 'Открыто точек　' + c.p.discovered.length + ' / ' + depots.length
  return `<div class="explorer" style="--spot:${pointColor(r, p)};--team:${crewColors[a]}">
    <div class="atlas-top">
      <button data-act="resume" class="return-road icon">${icon('back')} На дорогу</button>
      <div class="atlas-title"><b>Лиора</b><span>Карьера</span></div>
      <span class="atlas-total">${crest(4)}<b>${c.territory} / 4</b> <small>районов</small></span>
      <span class="atlas-money">${money(c.p.credits)}</span>
      ${r.delivery ? '' : `<button class="icon onair" data-act="radio">${icon('sound')} Эфир ${messages ? `<i>${messages}</i>` : ''}</button>`}
      <button class="icon" data-act="dossier" title="Список известности">${icon('cup')} Досье</button>
      <button class="icon map-home" data-act="home">Меню</button>
    </div>
    <div class="atlas-grid">
    <div class="atlas-pane">
      <div class="street-tabs">${r.delivery ? '<b>Доставка</b>' : categories.map((k) => `<button data-act="${tabAction(k)}" class="${k === p.kind || (k === 'hideout' && escapePlace(p)) ? 'chosen' : ''}">${icon(symbols[k])}${category[k]}</button>`).join('')}
       <span>${info}</span>
      </div>
      <div class="street-chart">
        <canvas id="street-map" aria-label="Территории Лиоры. Нажмите на дорогу, чтобы поставить отметку."></canvas>
        ${r.delivery ? '' : districts.map((d, i) => `<button tabindex="-1" class="district-name" style="--team:${ownerColor(c, i)}" data-act="sector.${i}">${d.name}</button>`).join('')}
        ${pins}
        ${
          racing && !r.delivery
            ? `<select class="race-filter" aria-label="Режим гонки">
          <option value="">Все режимы · ${mapRaces(north).length}</option>
          ${(Object.keys(kinds) as Kind[]).map((kind) => `<option value="${kind}" ${kind === mode ? 'selected' : ''}>${kinds[kind]} · ${mapRaces(north, kind).length}</option>`).join('')}
        </select>`
            : ''
        }
        <button class="compass" data-scale="forest"><i></i><span>Северный бор</span></button>
        <div class="chart-zoom"><button data-scale="1.37" aria-label="Увеличить">+</button><button data-scale="reset" data-ratio aria-label="Показать весь город">100%</button><button data-scale="0.73" aria-label="Уменьшить">−</button>
        <button data-scale="start" aria-label="Показать точку">${icon('target')}</button></div>
        <div class="atlas-key"><i></i> GPS ${racing ? '<i></i> Трасса' : ''}</div>
      </div>
      ${r.delivery ? '' : `<nav class="territories" aria-label="Территории">${territoryStrip(c, districtRace ? a : -1)}</nav>`}
    </div>
    <article>
      <div class="atlas-detail ${racing ? 'racing' : ''}">
      ${details(r, p, mode)}
      ${list ? '<nav class="street-scroll">' + list + '</nav>' : ''}
      </div>
      <div class="route-dock">
        ${
          r.delivery
            ? `<button class="primary wide-btn" data-act="resume">Продолжить · ${dist}</button><button class="ghost wide-btn" data-act="abandon">Снять заказ</button>`
            : `<button class="primary wide-btn" data-act="route" ${r.available(p) ? '' : 'disabled'}>${icon(r.available(p) ? 'pin' : 'lock')} ${r.available(p) ? 'Проложить GPS' : p.kind === 'breaker' ? 'Обрушено' : 'Старт закрыт'} <b id="walk-distance">${dist}</b></button>
        <div class="route-options">
        ${districtRace && !r.pursuit?.active && c.challengeOpen(a) && p.id!==finale ? `<button data-act="crown.${a}">${icon('cup')} ${c.controls(a) ? 'Реванш' : 'Дуэль за район'} · ${districts[a].rival}</button>` : ''}
        ${racing && !r.pursuit?.active && r.available(p) ? `<button data-act="run.${p.id}">${icon('flag')} ${travel < 15 ? 'На старт' : 'Быстрый старт'}</button>` : ''}
        ${racing && !r.pursuit?.active && r.available(p) && hotContract(p.id) ? `<button data-act="hotrun.${p.id}">${icon('flag')} Адреналин · с погоней</button>` : ''}
        ${r.destination ? '<button data-act="clear">Убрать GPS</button>' : ''}
        </div>
        ${escapePlace(p) ? '<small>Укрытия отмечены зелёным, конструкции оранжевым</small>' : r.pursuit?.active ? '<small>Сначала избавьтесь от погони</small>' : r.available(p) && p.kind !== 'pin' && p.kind !== 'landmark' ? `<small>У цели сбросьте скорость до 12 км/ч и нажмите <b>${keyText('use')}</b></small>` : ''}`
        }
      </div>
    </article>
    </div>
  </div>`
}
