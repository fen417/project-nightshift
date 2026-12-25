import './pursuit.css'
import { keyText } from '../input'
import { settings } from '../settings'
import { clamp, distance, type Pose } from '../../shared/roads'
import { structures } from '../../shared/police/sites'
import { patrolSensor, coverRadius } from '../../shared/police/unit'
import type { Pursuit } from '../../shared/police/pursuit'
import type { PoliceRecord } from '../policeCareer'
import { policeHUDLabel } from './policeDossier'
import type { View } from '../rendering/view'

export const chaseMarkup = () => `
  <div class="road-limit"><em id="limit"></em><span id="watch"></span></div>
  <div id="pursuit" hidden>
    <div class="pursuit-head"><strong id="phase"></strong><span id="unit-count"></span></div>
    <small id="police-record" hidden></small>
    <div class="heat-meter">${'<i></i>'.repeat(5)}</div>
    <div id="police-task"></div><small id="dispatch-beat" hidden></small>
    <div class="evade-meter"><i id="pursuit-fill"></i></div>
  </div>
  <div id="checkpoint-alert" hidden></div>
  <div id="unit-alert" hidden><span></span><i></i></div>
  <div id="police-caption" hidden></div>
  <div id="police-notice" hidden></div>
  <div id="flats" hidden></div>
  <button id="skip-collapse" data-act="skip">Пропустить　${keyText('hand')}</button>
`
// Both the cockpit repeater and the street map use actual trigger locations.
export function drawPatrol(g: CanvasRenderingContext2D, s: Pursuit, scale: number, full = false, radarZoom = 1) {
  const size = full ? 4.6 / scale : 7.1 * radarZoom
  g.save()
  g.lineWidth = size * 0.34
  for (const u of s.units) {
    const d = distance(s.player, u.car)
    if ((!u.siren && u.duty !== 'patrol') || (!full && d > 250 * radarZoom)) continue
    const c = u.car
    g.save()
    g.translate(c.x, c.z)
    g.rotate(-c.yaw)
    if (u.duty === 'patrol' || s.phase === 'search') {
      const half = Math.acos(patrolSensor.cosHalf)
      const forward = Math.PI / 2
      g.beginPath()
      if (s.hiding || u.siren) {
        g.arc(0, 0, s.hiding ? coverRadius : s.searchRadius, 0, Math.PI * 2)
      } else {
        // One contour avoids double shading the near and far overlap.
        g.arc(0, 0, patrolSensor.radius, forward - half, forward + half)
        g.arc(0, 0, patrolSensor.near, forward + half, forward - half + Math.PI * 2)
      }
      g.closePath()
      g.fillStyle = u.siren ? 'rgba(255,76,103,.12)' : 'rgba(76,153,255,.18)'
      g.fill()
    }
    g.beginPath()
    g.moveTo(-size, -size * 0.72)
    g.lineTo(0, size * 1.34)
    g.lineTo(size, -size * 0.72)
    g.lineTo(0, -size * 0.47)
    g.closePath()
    g.strokeStyle = '#071327'
    g.stroke()
    g.fillStyle = u.siren ? (Math.sin(s.now * 11 + u.id) > 0 ? '#ff405f' : '#52b5ff') : '#70bcff'
    g.fill()
    g.restore()
  }
  if (s.active && !s.observed) {
    g.beginPath()
    g.arc(s.lastSeen.x, s.lastSeen.z, size * 1.75, 0, Math.PI * 2)
    g.strokeStyle = '#ffcf69'
    g.stroke()
  }
  if (s.block) {
    const b = s.block
    g.translate(b.point.x, b.point.z)
    g.rotate(-b.point.yaw)
    const dir = Math.sign(b.gap)
    g.fillStyle = '#ff3655'
    g.fillRect(-dir * b.width, -size * 0.47, dir * (b.width * 2 - 5.6), size * 0.93)
    g.fillStyle = '#50ffbd'
    g.fillRect(b.gap - 2.68, -size * 0.47, 5.36, size * 0.93)
  }
  g.restore()
}
const find = (id: string) => document.getElementById(id)!
function set(id: string, message: string) {
  const e = find(id)
  if (e.hidden === !!message) e.hidden = !message
  if (e.textContent !== message) e.textContent = message
  return e
}
function marker(id: string, view: View, p?: Pose, h = 2.43) {
  const e = find(id),
    screen = p && view.project(p, h)
  e.hidden = !screen
  if (!screen) return
  e.style.left = screen.x + '%'
  e.style.top = screen.y + '%'
  return e
}
export function locateUnit(s: Pursuit, view: View) {
  const u = s.nearest
  const tag = marker('unit-alert', view, u?.siren && s.nearestDistance < 55 ? u.car : undefined)
  if (tag && u) {
    const first = tag.firstElementChild!
    if (first.textContent !== u.spec.name) first.textContent = u.spec.name
    tag.style.setProperty('--armor', String(clamp(u.health)))
  }
}
export function updatePolice(s: Pursuit, record?: PoliceRecord) {
  const panel = find('pursuit'),
    hud = panel.parentElement!,
    p = s.player
  hud.classList.toggle('collapse', !!s.cut)
  hud.classList.toggle('wanted', s.active)
  const limit = set('limit', String(s.limit))
  limit.classList.toggle('over', p.groundSpeed * 3.6 > s.limit + 12)
  const saved = record && (record.heat || record.bounty) ? policeHUDLabel(record) : ''
  const watch = s.observed ? 'Патруль' : s.heat > 0 ? 'Жалобы' : ''
  set('watch', !s.active ? [watch, saved].filter(Boolean).join(' · ') : '')
  set('police-record', saved)
  const warning = s.warning
  const sign = warning
    ? (warning.spikes ? 'Шипы' : 'Заслон') +
      ' · ' +
      warning.meters +
      ' м   ' +
      (warning.right ? 'Проезд справа ↗' : '↖ Проезд слева')
    : ''
  set('checkpoint-alert', sign)
  set('police-caption', settings.radioText ? s.transmission : '')
  set(
    'flats',
    p.flats ? 'Прокол  ' + ['ПЛ', 'ПП', 'ЗЛ', 'ЗП'].filter((_, i) => p.flats & (1 << i)).join('  ') : '',
  )
  let prompt = s.until > s.now ? s.notice : ''
  if (!prompt && !warning && s.active && !s.hiding && s.arrest < 0.01) {
    const nearby = structures.find(
      (q) =>
        !s.fallen.has(q.id) &&
        distance(q.point, p) < 83 &&
        (q.point.x - p.x) * Math.sin(p.yaw) + (q.point.z - p.z) * Math.cos(p.yaw) > 0,
    )
    if (nearby) prompt = 'Сбей оранжевую опору · от 24 км/ч'
  }
  set('police-notice', !sign ? prompt : '')
  panel.hidden = !s.active
  if (!s.active) return
  const caught = s.arrest > 0,
    search = s.phase === 'search'
  panel.dataset.mode = caught ? 'arrest' : search ? 'search' : 'chase'
  const phase = caught ? 'Задержание' : search ? (s.hiding ? 'В укрытии' : 'Ищут') : s.observed ? 'Замечен' : 'Потерян'
  set('phase', phase)
  set('unit-count', 'Экипажи ' + s.unitCount + '  /  Выведено ' + s.disabled)
  const progress = caught
    ? s.arrest
    : search
      ? s.searching / s.searchTime
      : s.unseen > 0
        ? s.unseen / s.loseTime
        : s.level === 5
          ? 1
          : (s.heat % 100) / 100
  const remain = s.remaining
  const task = caught
    ? 'Вырвись из окружения'
    : search
      ? (s.hiding ? 'Оставайся здесь' : 'Не попадайся на глаза') + ' · ' + remain + ' с'
      : s.unseen > 0
        ? 'До начала поиска · ' + remain + ' с'
        : 'Розыск ' + s.level + ' · оторвись от хвоста'
  const beat = s.pressure.next
  set('dispatch-beat', beat && beat.left <= 8 && !caught && !search && s.observed && p.groundSpeed*3.6 >= 50 && s.canBuildPressure
    ? beat.label + ' · через ' + beat.left + ' с контакта' : '')
  set('police-task', task)
  find('pursuit-fill').style.transform = 'scaleX(' + clamp(progress) + ')'
  const meter = panel.querySelector('.heat-meter')!
  if (meter.getAttribute('data-level') !== String(s.level)) {
    meter.setAttribute('data-level', String(s.level))
    Array.from(meter.children).forEach((e, i) => e.classList.toggle('on', i < s.level))
  }
}
