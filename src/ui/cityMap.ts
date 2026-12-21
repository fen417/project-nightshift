import './cityMap.css'
import { areaOf, roads, roadNames, type Pose } from '../../shared/roads'
import { districts, events, goal } from '../../shared/race'
import { closest, directions } from '../../shared/roadGraph'
import {
  category,
  tint,
  places,
  contracts,
  depots,
  pin,
  type Place,
  type Category,
  numberOf,
} from '../world/venues'
import type { Roam } from '../world/roam'
import { icon, money, pad, clock } from './icons'
import { repair } from '../career'
import { keyText } from '../input'

const size = 1090,
  cx = 294,
  cz = 9
const categories: Category[] = ['race', 'shop', 'station', 'job']
const px = (x: number) => (x - cx) / size + 0.5
const py = (z: number) => 0.5 - (z - cz) / size
const filtered = (k: Category) => places.filter((p) => p.kind === k)
export const metres = (d: number) =>
  d > 999
    ? (d / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' км'
    : Math.max(0, Math.round(d)) + ' м'
const labels = { race: 'СТАРТ', shop: 'ГАРАЖ', station: 'АЗС', job: 'ЗАКАЗ', pin: 'МЕТКА' }
const zone = (p: Place) => districts[areaOf(p.ri, p.s)].name

export function cityPlan(roam: Roam, c: Pose, current: Place, select: (p: Place) => void) {
  const g = document.querySelector<HTMLCanvasElement>('#street-map')!
  const ctx = g.getContext('2d')!,
    scale = g.width / size
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.save()
  ctx.scale(scale, scale)
  ctx.translate(size / 2 - cx, size / 2 + cz)
  const stroke = (r: (typeof roads)[number], color: string, w: number) => {
    ctx.beginPath()
    for (const p of r.samples) ctx.lineTo(p.x, -p.z)
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.stroke()
  }
  const roadbg = ['#1e4058', '#253e5b', '#225156', '#343c61']
  for (const r of roads) stroke(r, '#536f86', r.halfWidth * 1.9)
  for (const [ri, r] of roads.entries()) {
    stroke(r, roadbg[areaOf(ri, 0)], r.halfWidth * 1.9 - 4)
    stroke(r, '#698296', 1)
  }
  ctx.fillStyle = '#adc5d5'
  ctx.font = 'bold 19px Arial'
  ctx.textAlign = 'center'
  for (const [j, [x, z]] of [
    [88, 39],
    [273, 242],
    [526, 145],
    [224, -382],
  ].entries()) {
    ctx.fillText(districts[j].name.toUpperCase(), x, -z)
  }
  const plan = directions(closest(c, roam.road), current)
  stroke(plan.path, '#0e1835', 14)
  stroke(plan.path, tint[current.kind], 7)
  ctx.save()
  ctx.translate(c.x, -c.z)
  ctx.rotate(c.yaw)
  ctx.beginPath()
  ctx.moveTo(0, -18)
  ctx.lineTo(-12, 15)
  ctx.lineTo(0, 10)
  ctx.lineTo(12, 15)
  ctx.closePath()
  ctx.strokeStyle = '#05101c'
  ctx.fillStyle = '#fff'
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.fill()
  ctx.restore()
  ctx.restore()
  g.onclick = (e) => {
    if (roam.delivery) return
    const r = g.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width - 0.5) * size + cx,
      z = (0.5 - (e.clientY - r.top) / r.height) * size + cz
    select(pin({ x, z, yaw: 0 }))
  }
  const label = document.getElementById('walk-distance')
  if (label) label.textContent = plan.path.length < 2 ? 'Здесь' : metres(plan.path.length)
}

function details(r: Roam, p: Place) {
  if (r.delivery) {
    const spec = contracts[r.delivery.id]
    return `<p>${spec.cargo}</p><div class="line">Осталось<b>${clock(r.delivery.deadline - r.now)}</b></div>
    <div class="line">Остановка<b>${r.delivery.cargo} / ${spec.route.length - 1}</b></div>`
  }
  if (p.kind === 'job') {
    const j = contracts[p.id]
    return `<p>${j.cargo}</p><p class="waypoints">${j.route.map((i) => depots[i].label).join('　›　')}</p>
   <div class="line">Время<b>${j.time} с</b></div><div class="line">Оплата<b>${money(r.reward(p.id))}</b></div>`
  }
  if (p.kind === 'race') {
    const e = events[p.id]
    return `<p>${goal(e)}</p>${r.available(p) ? `<div class="line">Приз<b>${money(Math.floor(e.reward * (r.career.p.wins.includes(p.id) ? 0.32 : 1)))}</b></div>` : `<p class="locked">Старт пока закрыт. Нужны две победы в районе «${districts[p.id === 11 ? 3 : e.area - 1].name}».</p>`}`
  }
  if (p.kind === 'pin')
    return '<p>Отметка на ближайшей улице. Нажмите в другом месте на карте, чтобы перенести её.</p>'
  return p.kind === 'shop'
    ? '<p>Покупка автомобилей, детали, стиль, ремонт и осмотр. После посещения можно вернуться на эту улицу.</p>'
    : `<p>Быстрый ремонт кузова без поездки в мастерскую.</p><div class="line">Ремонт<b>${money(repair(r.career.build))}</b></div>`
}
const visited = (r: Roam, p: Place) => {
  const a = r.career.p
  return p.kind === 'job'
    ? a.jobs.includes('delivery-' + p.id)
    : p.kind === 'race'
      ? a.wins.includes(p.id)
      : a.discovered.includes(p.id)
}
const symbols = { race: 'flag', station: 'pin', job: 'cup', shop: 'car', pin: 'pin' } as const
export function mapPanel(r: Roam, p: Place) {
  const groups = filtered(p.kind)
  const list = (groups.length ? groups : [p])
    .map(
      (q) => `<button data-act="spot.${numberOf(q)}" class="${q === p ? 'chosen' : ''}">
 ${icon(visited(r, q) ? 'check' : symbols[q.kind])}<span>${q.label}<small>${zone(q)}</small></span></button>`,
    )
    .join('')
  const markerPosition = (q: Place) => {
    // Separate markers for the two starts on the same straight.
    const delta = q.kind === 'race' ? (q.id === 0 ? '.93rem' : q.id === 2 ? '-.93rem' : '0px') : '0px'
    return 'left:' + px(q.point.x) * 100 + '%;top:calc(' + py(q.point.z) * 100 + '% + ' + delta + ')'
  }
  const pins = (r.delivery || p.kind === 'pin' ? [p] : groups)
    .map(
      (q) =>
        `<button class="spot ${p === q ? 'selected' : ''} ${!r.available(q) ? 'disabled' : ''}" style="${markerPosition(q)}" data-act="spot.${numberOf(q)}" aria-label="${q.label}" title="${q.label}">${icon(visited(r, q) ? 'check' : symbols[q.kind])}</button>`,
    )
    .join('')
  return `<div class="explorer" style="--spot:${tint[p.kind]}">
 <header><button class="icon" data-act="resume">${icon('back')} На дорогу</button>
 <div class="bar"><span>${icon('pin')} ${pad(r.career.p.discovered.length)} / ${depots.length}</span>
 <span>${icon('cup')} ${pad(r.career.p.jobs.length)} / ${pad(contracts.length)}</span>
 <span>${money(r.career.p.credits)}</span></div></header>
 <div class="title"><h2>Лиора</h2><span>${r.delivery ? contracts[r.delivery.id].name : 'Карта города'}</span></div>
 <div class="atlas-grid ${r.delivery ? 'on-job' : ''}">
 <nav class="street-list">${r.delivery ? '' : `<div class="street-tabs">${categories.map((k) => `<button data-act="spot.${numberOf(filtered(k)[0])}" class="${k === p.kind ? 'chosen' : ''}">${category[k]}</button>`).join('')}</div>`}
 <div class="street-scroll">${r.delivery ? '' : list}</div></nav>
 <div class="street-chart"><canvas id="street-map" width="1308" height="1308" aria-label="Карта Лиоры"></canvas>${pins}<span class="north">↑ N</span>
 <small>${r.delivery ? 'Заказ в пути' : 'Нажмите на улицу, чтобы поставить метку'}</small></div>
 <article>
 <h3>${labels[p.kind]}　/　${zone(p)}</h3>
 <h2>${p.label}</h2>
 <p>${p.detail}</p>
 <div class="line">${roadNames[p.ri]}<b id="walk-distance"></b></div>
 ${details(r, p)}
 ${
   r.delivery
     ? `<button class="primary wide-btn" data-act="resume">Продолжить</button><button class="ghost wide-btn" data-act="abandon">Снять заказ</button>`
     : `<button class="primary wide-btn" data-act="route" ${r.available(p) ? '' : 'disabled'}>${icon('pin')} Проложить путь</button>
 ${r.destination ? `<button class="ghost wide-btn" data-act="clear">Убрать маршрут</button>` : ''}
 ${p.kind === 'pin' ? '' : `<p class="map-help">У цели замедлитесь до 12 км/ч и нажмите ${keyText('use')}.</p>`}`
 }
 </article>
 </div>
 </div>`
}
