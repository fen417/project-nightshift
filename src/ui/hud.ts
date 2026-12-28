import { isLumenRoad } from '../../shared/lumen'
import { revScale } from '../../shared/vehicle/character'
import { qualifierTally } from '../careerKings'
import { kings } from '../../shared/streetKings'
import type { Spectator } from '../multiplayer/spectator'
import { spectatorPanel, updateSpectator } from './spectator'
import { DriveStats } from './driveStats'
import { RaceStandings, raceStack } from './raceStandings'
import { duelHoldSeconds, duelStallSeconds, duelReasons } from '../../shared/duel'
import './duel.css'
const duelBoard = '<section class="duel-board" aria-label="Очки дуэли"><header><span id="duel-phase"></span><span id="duel-role"></span></header><div class="duel-points"><div>ТВОИ ОЧКИ <b id="duel-self">0</b><span class="duel-bar"><i id="duel-self-bar"></i></span></div><div>СОПЕРНИК <b id="duel-other">0</b><span class="duel-bar"><i id="duel-other-bar"></i></span></div></div><div class="duel-gap"><span id="duel-gap"></span><b id="duel-balance"></b></div><div id="duel-warning"></div></section>'
import { raceBearing } from './raceBearing'
import type { Link } from '../client'
import './nitro.css'
import { nitroRules } from '../../shared/vehicle/nitro'
import { dragPanel, dragKeys, shiftPanel } from './drag'
import { phoneHUD, updatePhone } from './messages'
import { chaseMarkup, drawPatrol, locateUnit, updatePolice } from './pursuit'
import { policeRecord } from '../policeCareer'
import { policeUnit } from '../../shared/police/unit'
import { eliminationSeconds, districts, type Run } from '../../shared/race'
import type { Roam } from '../world/roam'
import { escapePlace, places, starts, tint } from '../world/venues'
import { metres, pointColor } from './cityMap'
import { ownerColor } from './career'
import { boundaries, districtFor } from '../../shared/territories'
import { ring, clamp, angle, roadNames, distance, type Pose } from '../../shared/roads'
import { hideouts } from '../../shared/curbs'
import { keyText } from '../input'
import { settings } from '../settings'
import type { Car } from '../../shared/physics'
import type { Session } from '../../shared/session'
import { clock, icon, pad } from './icons'
import type { View } from '../rendering/view'
import { drawStreets } from './mapStreets'
import { RadarZoom, hudRadarRange, dashRadarRange } from './radarZoom'
let districtsOnRadar: Path2D[] | undefined
export function drawMap(g: CanvasRenderingContext2D, s: Pose, run?: Run, roam?: Roam, cars?: Car[], hotSession?: Session, raceCount = 0, range = cars ? hudRadarRange : dashRadarRange) {
  const gps = hotSession?.hotRun?.gps.guide ?? roam?.gps.guide
  const start = gps?.progress ?? (run?.event.start ?? 0) + (run?.progress ?? 0)
  const len = gps?.remaining ?? (run?.event.length ?? 0) - (run?.progress ?? 0)
  const path = gps?.path ?? run?.route ?? ring
  const size = g.canvas.width,
    scale = size / range,
    zoom = range / (cars ? hudRadarRange : dashRadarRange),
    center = size / 2
  // Retain the original pixel sizes for icons. Roads and patrol sensor
  // cones still represent actual world widths and ranges.
  const label = String(Math.round(range))
  if (g.canvas.dataset.range !== label) g.canvas.dataset.range = label
  g.clearRect(0, 0, size, size)
  g.save()
  g.translate(center, size * 0.65)
  g.scale(scale, -scale)
  g.rotate(s.yaw)
  g.translate(-s.x, -s.z)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  if (roam) {
    districtsOnRadar ??= boundaries.map((poly) => {
      const path = new Path2D()
      for (const [x, z] of poly) path.lineTo(x, z)
      path.closePath()
      return path
    })
    for (const [i, poly] of districtsOnRadar.entries()) {
      const ink = ownerColor(roam.career, i)
      g.fillStyle = ink + '39'
      g.fill(poly)
      g.lineWidth = 1.46 * zoom
      g.strokeStyle = ink + 'bd'
      g.stroke(poly)
    }
  }
  drawStreets(g)
  if (run?.fork && !run.alternate && run.forkDistance < 220 * zoom && run.forkDistance > -16) {
    g.beginPath()
    const reach = Math.max(240, Math.min(240 * zoom, run.fork.to - run.fork.from))
    const step = Math.min(9, 3 * zoom)
    for (let d = 0; d <= reach + step; d += step) {
      const p = run.fork.bypass.at(run.fork.from + Math.min(d, reach))
      g.lineTo(p.x, p.z)
    }
    g.strokeStyle = '#ffd166'
    g.lineWidth = Math.max(5, 3.5 / scale)
    g.stroke()
  }
  if (len > 0) {
    g.beginPath()
    // The route must reach beyond the enlarged preview, including winding
    // approaches. Adaptive sampling keeps the number of points bounded.
    const reach = Math.min(len, 355 * zoom)
    const step = Math.min(12, 4 * zoom)
    for (let a = 0; a <= reach + step; a += step) {
      const p = path.at(start + Math.min(a, reach))
      g.lineTo(p.x, p.z)
    }
    g.strokeStyle = '#43f9e7'
    g.lineWidth = Math.max(cars ? 5 : 7, 3.5 / scale)
    g.stroke()
    if (reach === len) {
      const p = path.at(start + len)
      g.beginPath()
      g.arc(p.x, p.z, (cars ? 7 : 10) * zoom, 0, 7)
      g.fillStyle = '#ff5249'
      g.fill()
    }
  }
  if (roam)
    for (const p of places) {
      if (
        (p.kind === 'job' && roam.destination !== p) ||
        (roam.pursuit?.active && !escapePlace(p) && roam.destination !== p) ||
        (p.kind === 'breaker' && !roam.pursuit?.active && roam.destination !== p) ||
        distance(s, p.point) > range ||
        !roam.available(p)
      )
        continue
      g.beginPath()
      if (escapePlace(p)) {
        const { x, z } = p.point
        if (p.kind === 'breaker') {
          g.moveTo(x, z + 7 * zoom)
          g.lineTo(x + 7 * zoom, z - 6 * zoom)
          g.lineTo(x - 7 * zoom, z - 6 * zoom)
        } else {
          g.moveTo(x, z + 9 * zoom)
          g.lineTo(x + 8 * zoom, z + 2 * zoom)
          g.lineTo(x + 8 * zoom, z - 6 * zoom)
          g.lineTo(x - 8 * zoom, z - 6 * zoom)
          g.lineTo(x - 8 * zoom, z + 2 * zoom)
        }
        g.closePath()
      } else if (p.kind === 'race') {
        const { x, z } = p.point
        const a = (p === roam.destination ? 10 : 6.7) * zoom
        g.moveTo(x - a, z)
        g.lineTo(x, z + a)
        g.lineTo(x + a, z)
        g.lineTo(x, z - a)
        g.closePath()
      } else g.arc(p.point.x, p.point.z, (p === roam.destination ? 9 : 5) * zoom, 0, Math.PI * 2)
      g.fillStyle = pointColor(roam, p)
      g.fill()
      g.strokeStyle = '#061124'
      g.lineWidth = 1.6 * zoom
      g.stroke()
    }
  // Session cars start with the grid (including remote drivers), followed
  // by ambient traffic. Patrols and roadblocks have their own layer below.
  for (let i = 1; cars && i < raceCount && i < cars.length; i++) {
    const p = cars[i]
    if (policeUnit(p) || !p.body.isEnabled()) continue
    g.beginPath()
    g.arc(p.x, p.z, 5 * zoom, 0, 7)
    g.fillStyle = '#ff7747'
    g.fill()
  }
  if (hotSession?.hotRun?.postFinish) for (const yard of hideouts) {
    g.beginPath()
    g.arc(yard.point.x, yard.point.z, 5.5 * zoom, 0, Math.PI * 2)
    g.fillStyle = '#62ff9c'
    g.fill()
  }
  const police = hotSession?.pursuit ?? roam?.pursuit
  if (police) drawPatrol(g, police, scale, false, zoom)
  for (const u of hotSession?.racePolice?.units ?? []) {
    if (!u.siren || !u.car.body.isEnabled()) continue
    g.beginPath(); if(u.duty==='block')g.rect(u.car.x-7*zoom,u.car.z-7*zoom,14*zoom,14*zoom);else g.arc(u.car.x, u.car.z, 6 * zoom, 0, 2 * Math.PI)
    g.fillStyle = Math.sin(hotSession!.time * 11 + u.id) > 0 ? '#ff405f' : '#52b5ff'
    g.fill()
  }
  g.restore()
  g.save()
  g.translate(center, size * 0.65)
  g.beginPath()
  g.moveTo(0, -18)
  g.lineTo(-13, 14)
  g.lineTo(0, 8)
  g.lineTo(13, 14)
  g.closePath()
  g.fillStyle = 'white'
  g.strokeStyle = '#14253b'
  g.lineWidth = 4
  g.stroke()
  g.fill()
  g.restore()
}
export class HUD {
  el = (id: string) => document.getElementById(id)!
  // HUD numbers remain live every simulation/render update; skip only writes
  // whose exact displayed value is unchanged.
  private text(id: string, value: string) {
    const node = this.el(id)
    if (node.textContent !== value) node.textContent = value
  }
  map
  prev = 0
  private watch: HTMLElement | null
  private stats: DriveStats
  private standings?: RaceStandings
  private radarZoom = new RadarZoom()
  private district = ''
  private gridSkip?: HTMLButtonElement
  private timer(title: string, value: string) {
    const box = this.el('time')
    if (box.firstChild?.nodeValue !== title || !box.lastElementChild)
      box.replaceChildren(title, document.createElement('b'))
    const digits = box.lastElementChild!
    if (digits.firstChild) digits.firstChild.nodeValue = value
    else digits.textContent = value
  }
  // Keep the arrow and its text nodes alive as the bearing changes every frame.
  private guide(label?: string, distance = '', bearing?: number, street = false) {
    const box = this.el('nav')
    if (!label) {
      if (box.firstChild) box.replaceChildren()
      return
    }
    if (!box.firstChild) box.replaceChildren(document.createElement('div'), document.createElement('b'))
    const title = box.firstElementChild!, hint = box.lastElementChild!
    if (title.textContent !== label) title.textContent = label
    if (street && !title.className) {
      title.className = 'way'
      hint.className = 'turn'
    }
    if (bearing === undefined) {
      if (hint.firstElementChild || hint.textContent !== distance) hint.textContent = distance
      return
    }
    if (!hint.firstElementChild) {
      const arrow = document.createElement('i')
      arrow.textContent = '↑'
      hint.replaceChildren(arrow, ' ')
    }
    const arrow = hint.firstElementChild as HTMLElement
    arrow.style.transform = 'rotate(' + bearing + 'rad)'
    if (hint.lastChild!.nodeValue !== ' ' + distance) hint.lastChild!.nodeValue = ' ' + distance
  }
  constructor(
    root: HTMLElement,
    session: Session,
    private reference?: number[],
    private roam?: Roam,
    online = false,
    playerName?: string,
    onlineNames?: readonly string[],
  ) {
    const drag = !!session.run?.drag
    const actions = drag
      ? ['left', 'right', 'camera', 'shiftDown', 'shiftUp', 'brake', 'gas']
      : ['left', 'right', 'camera', 'reset', 'nitro', 'hand', 'brake', 'gas']
    const symbols = drag ? ['◀', '▶', 'C', '↓', '↑', '−', '+'] : ['◀', '▶', 'C', 'R', 'NOS', '▥', '−', '+']
    root.innerHTML = `<div class="hud${drag ? ' drag' : ''}">
 ${online ? spectatorPanel : ''}
 ${drag ? dragPanel() : ''}
 ${session.pursuit ? chaseMarkup() : ''}
 ${session.racePolice ? '<div id="race-police-notice" role="status" hidden></div>' : ''}
 ${roam?.phone ? phoneHUD() : ''}
 ${session.runs.length > 1 ? (session.duel ? raceStack.replace('<div id="split"></div>',duelBoard+'<div id="split"></div>') : raceStack) : '<aside id="position"></aside><div id="split"></div>'}
 <section id="nav"></section>
 <aside id="time"></aside>
 ${roam ? `<div id="route-beacon" hidden></div><button class="street-link" data-act="map">${icon('map')} Карта　${keyText('map')}</button><button class="street-prompt" data-act="use" hidden></button>` : ''}
 <button class="pause" data-act="pause" aria-label="${online ? 'Меню заезда' : 'Пауза'}">${icon('pause')}</button>
 <div class="radar"><canvas width="360" height="360" id="mini"></canvas></div>
 <div class="dial">${drag ? '' : '<div id="nitro" role="meter" aria-label="Запас нитро" aria-valuemin="0" aria-valuemax="100"><span></span><i></i></div>'}<div id="assist"></div><div id="rpm"></div><b id="gear"></b><strong id="speed"></strong> КМ/Ч<div id="wear"></div></div>
 ${session.run && !online ? '<button class="grid-skip" data-act="skipgrid" hidden aria-label="Пропустить вступительный план">Пропустить план <kbd>↵</kbd></button>' : ''}
 <section id="signal"></section><div id="advice"></div>
 <div id="keys">${drag ? dragKeys() : `<kbd>${keyText('gas')}</kbd> Газ　<kbd>${keyText('brake')}</kbd> Тормоз　<kbd>${keyText('hand')}</kbd> Ручник　<kbd>${keyText('nitro')}</kbd> Нитро　<kbd>${keyText('camera')}</kbd> Камера　<kbd>${keyText('reset')}</kbd> На трассу${online ? '' : `　<kbd>${keyText('photo')}</kbd> Фото`}`}</div>
 <div class="touch">${actions.map((k, i) => `<button data-key="${k}">${symbols[i]}</button>`).join('')}</div>
 <small id="stats"></small>${online ? '<section id="net-health" aria-label="Диагностика сети" hidden></section>' : ''}</div>`
    this.gridSkip = root.querySelector<HTMLButtonElement>('.grid-skip') ?? undefined
    this.watch = root.querySelector('.race-watch')
    const field = root.querySelector<HTMLElement>('.race-standings')
    if (field) this.standings = new RaceStandings(field, playerName, onlineNames)
    this.stats = new DriveStats(this.el('stats'), root.querySelector('#net-health'))
    this.map = (this.el('mini') as HTMLCanvasElement).getContext('2d')!
    this.update(session)
  }
  locate(s: Session, v: View) {
    if (s.pursuit) locateUnit(s.pursuit, v)
    if (!this.roam) return
    const b = this.el('route-beacon')
    const r = this.roam
    let dest = r.destination
    let d = dest ? distance(s.player, dest.point) : Infinity
    if (!dest && !r.pending && !s.pursuit?.active) {
      for (const place of starts) {
        const delta = distance(s.player, place.point)
        if (delta < Math.min(d, 96) && r.available(place) && v.project(place.point, 3.31)) {
          dest = place
          d = delta
        }
      }
    }
    const screen =
      dest && dest !== r.pending && d < 116
        ? v.project(dest.point, dest.kind === 'race' ? 3.31 : 2.25)
        : undefined
    b.hidden = !screen
    if (!screen || !dest) return
    b.style.left = screen.x + '%'
    b.style.top = screen.y + '%'
    b.style.color = r.delivery ? tint.job : pointColor(r, dest)
    const info = dest.kind === 'race' ? (r.career.streetChallenge(dest.id)?.title ?? dest.label) + ' · ' + metres(d) : metres(d)
    if (b.textContent !== info) b.textContent = info
  }
  private street(s: Session, r: Roam) {
    const car = s.player,
      ri = r.road,
      active = r.delivery
    const area = districtFor(car),
      inLumen = isLumenRoad(ri),
      where = inLumen ? 'Люмен' : districts[area].name
    const captured = r.career.controls(area)
    const open = r.career.areaOpen(area)
    const status = inLumen ? 'Свободная поездка' : captured
      ? 'Захвачен'
      : open
        ? r.career.needsRival(area)
          ? 'Победи лидера'
          : qualifierTally(r.career.qualifying(area))
        : districts[area].rival
    const district = where + status + ri
    if (this.district !== district) {
      this.district = district
      const info = this.el('position')
      const color = inLumen ? tint.landmark : ownerColor(r.career, area)
      info.style.borderColor = color
      info.innerHTML = `<span style="color:${color}">${where} · ${status}</span><b class="district">${roadNames[ri]}</b>`
    }
    if (active) this.timer('ДОСТАВКА', clock(active.deadline - r.now))
    const route = r.gps.guide
    if (route && r.destination) {
      const at = route.path.at(route.progress + 21)
      const bearing = angle(Math.atan2(at.x - car.x, at.z - car.z) - car.yaw)
      const turn = route.turns.find((t) => t.s > route.progress + 3)
      const gap = turn ? turn.s - route.progress : Infinity
      const hint =
        route.remaining < 14
          ? 'ВЫ НА МЕСТЕ'
          : Math.abs(bearing) > 2
            ? 'РАЗВОРОТ'
            : turn && gap < 125
              ? (turn.dir > 0 ? '↱ ' : '↰ ') + metres(gap) + ' · ' + roadNames[turn.street]
              : undefined
      const target = r.destination.kind === 'race' ? r.career.streetChallenge(r.destination.id)?.title : undefined
      this.guide(target ?? r.destination.label, hint ?? metres(route.remaining), hint ? undefined : bearing, true)
    } else this.guide()
    const btn = document.querySelector<HTMLButtonElement>('.street-prompt')!
    if (btn.hidden !== !r.pending) btn.hidden = !r.pending
    if (r.pending) {
      const label = active
        ? 'Передать груз'
        : {
            race: 'На старт',
            shop: 'Гараж',
            station: 'Сервис',
            job: 'Взять заказ',
            pin: '',
            landmark: '',
            hideout: '',
            breaker: '',
          }[r.pending.kind]
      const title = r.stopped ? `<strong>${keyText('use')}</strong> ${label}` : 'Замедлитесь до 12 км/ч'
      const challenge = !active && r.pending.kind === 'race' ? r.career.streetChallenge(r.pending.id) : undefined
      const msg = title + ' · ' + (challenge ? 'Дуэль: ' + challenge.title : r.pending.label)
      if (btn.innerHTML !== msg) btn.innerHTML = msg
    }
  }
  update(session: Session, v?: View, link?: Link, wall = performance.now(), watcher?: Spectator) {
    if (this.gridSkip) this.gridSkip.hidden = !v?.cityStage.gridShot
    this.standings?.update(session, wall, link)
    if (watcher?.active && this.watch) {
      updateSpectator(this.watch, watcher, session, !!link?.reconnecting)
      if (v) this.stats.update(wall, settings.stats, v, link)
      return
    }
    const r = session.hotRun?.postFinish ? undefined : session.run,
      c = session.player,
      now = session.time
    const e = r?.event,
      competing = session.runs.length > 1
    const count = Math.ceil(session.countdown)
    if (!this.roam && !session.duel && !session.hotRun?.postFinish) {
      const position = this.el('position')
      const markup = r
        ? competing
          ? `МЕСТО <b>${pad(r.position)}<small> / ${pad(session.runs.length - session.eliminated)}</small></b>`
          : `ЗАЕЗД <b>${Math.max(0, Math.floor((r.progress / r.event.length) * 100))}%</b>`
        : 'ЛИОРА<b>ГОРОД</b>'
      if (position.innerHTML !== markup) position.innerHTML = markup
    }
    if (!this.roam?.delivery && !session.duel && !session.hotRun?.postFinish) {
      if (r?.event.kind === 'checkpoint' || e?.kind === 'time')
        this.timer('ОСТАЛОСЬ', clock(Math.max(0, r!.limit - now)))
      else this.timer('ВРЕМЯ', clock(now))
    }
    let note = count ? String(count) : r && now < 0.9 ? 'СТАРТ' : ''
    if (this.roam) this.street(session, this.roam)
    if (session.pursuit) updatePolice(session.pursuit, this.roam && policeRecord(this.roam.career.p, c.build.id))
    if (session.racePolice) {
      const notice = this.el('race-police-notice')
      if (notice.hidden !== !session.racePolice.active) notice.hidden = !session.racePolice.active
      const alert = session.racePolice.active ? (session.racePolice.blockActive ? 'КОРДОН НА МАРШРУТЕ · ' : 'ПОЛИЦИЯ В ГОНКЕ · ') + 'ЭКИПАЖИ: ' + session.racePolice.unitCount : ''
      if (notice.textContent !== alert) notice.textContent = alert
    }
    if (this.roam?.phone) updatePhone(this.roam.phone, session.time)
    if (r?.drag) shiftPanel(session)
    else if (r && e) {
      const authority = link?.latest?.states.find((p) => p.id === link.self)
      const nav = raceBearing(r, c, authority)
      if (nav && !note && Math.abs(nav.bearing) > 1.84) note = 'РАЗВОРОТ'
      if (settings.guide) {
        let velocity = 150,
          direction = 0,
          dist = 0
        const grip = 8 * c.spec.grip * (1 - 0.24 * session.weather.wet)
        for (let i = 0; i < 12; i++) {
          const ahead = e.start + r.progress + i * 9
          const bend = angle(r.route.at(ahead + 22).yaw - r.route.at(ahead).yaw)
          const safe = Math.sqrt((grip * 22) / Math.max(0.001, Math.abs(bend)))
          if (
            safe < velocity &&
            c.groundSpeed ** 2 > safe * safe + Math.max(0, i * 9 - 10) * 2 * grip * 0.85
          ) {
            velocity = safe
            direction = Math.sign(bend)
            dist = i * 9
          }
        }
        this.el('advice').textContent =
          direction && now > 1
            ? (direction < 0 ? '↰  ' : '↱  ') +
              (dist < 18 ? 'ТОРМОЗИ' : dist + ' м') +
              '　' +
              Math.round(velocity * 3.6) +
              ' км/ч'
            : ''
      }
      if (r.fork && !r.alternate && r.forkDistance > 0 && r.forkDistance < 140)
        this.el('advice').textContent = r.fork.sign.toLocaleUpperCase('ru-RU') + '　' + Math.ceil(r.forkDistance) + ' М'
      const t = r.splits.at(-1)
      const split = this.el('split')
      let caption = '',
        color = ''
      if (r.drift?.remaining) {
        caption =
          'СЕРИЯ　+' +
          Math.floor(r.drift.chain) +
          '　×' +
          r.drift.multiplier.toFixed(2).replace('.', ',') +
          '　' +
          r.drift.remaining.toFixed(1).replace('.', ',') +
          ' С'
        color = r.drift.remaining < 0.75 ? 'slow' : 'fast'
      } else if (t && now - t < 2.4) {
        const prev = this.reference?.[r.gate - 1]
        if (e.kind === 'trap') {
          caption = 'РАДАР　' + Math.floor(r.traps.at(-1)!) + ' КМ/Ч'
          color = r.traps.at(-1)! >= e.target ? 'fast' : 'slow'
        } else if ((e.laps??1)>1 && r.laps.length && r.gate % (r.gates.length / e.laps!) === 0) {
          caption = 'КРУГ　' + clock(r.laps.at(-1)!)
        } else if (prev) {
          const gap = t - prev
          caption = 'РЕКОРД　' + (gap < 0 ? '−' : '+') + Math.abs(gap).toFixed(2) + ' С'
          color = gap <= 0 ? 'fast' : 'slow'
        } else if (e.kind === 'checkpoint') {
          caption = '+3,35 С'
          color = 'fast'
        } else if (competing) {
          const leader = Math.min(
            ...session.runs.filter((o) => !o.failed).map((o) => o.splits[r.gate - 1] ?? Infinity),
          )
          if (t > leader) {
            caption = 'ЛИДЕР　+' + (t - leader).toFixed(2) + ' С'
            color = 'slow'
          } else if (leader === t) {
            caption = 'ПЕРВЫЙ　' + pad(r.gate) + ' / ' + r.gates.length
            color = 'fast'
          }
        }
      }
      if (caption !== split.textContent) split.textContent = caption
      if (color !== split.className) split.className = color
      const stat =
        e.kind === 'highway'
          ? 'СРЕДНЯЯ　' +
            Math.max(0, Math.round((r.progress * 3.6) / Math.max(0.1, now))) +
            ' / ' +
            e.target +
            ' КМ/Ч'
          : e.kind === 'circuit' || (e.laps??1)>1
            ? 'КРУГ　' + Math.min(e.laps??1,1+Math.floor(r.gate/(r.gates.length/(e.laps??1)))) + ' / ' + (e.laps??1)
            : ['drift', 'trap'].includes(e.kind)
              ? `${Math.floor(r.score)} / ${e.target} ${e.kind === 'trap' ? 'КМ/Ч' : 'ОЧК.'}`
              : e.kind === 'knockout' && session.eliminated < 3
                ? `ВЫБЫВАНИЕ · ${Math.max(0, Math.ceil(eliminationSeconds - (now - session.lastElimination)))} С`
                : `ВОРОТА　${pad(r.gate)} / ${pad(r.gates.length)}`
      if (!session.hotRun?.postFinish) {
        if (nav) this.guide(stat, nav.metres + ' М', nav.bearing)
        else this.guide()
      }
    }
    const hot = session.hotRun
    if (hot) {
      if (hot.postFinish) {
        const yard = hot.yard
        const gps = hot.gps.guide
        const point = gps?.path.at(gps.progress + 24)
        const aim = yard && distance(c, yard.point) < 28 ? yard.point : point
        const bearing = aim ? angle(Math.atan2(aim.x - c.x, aim.z - c.z) - c.yaw) : 0
        this.el('position').innerHTML = 'ФИНИШ ЗАФИКСИРОВАН<b>' + hot.finish!.position + ' место</b>'
        this.timer('ВРЕМЯ ГОНКИ', clock(hot.finish!.time))
        this.guide('УКРЫТИЕ · ' + (yard?.name ?? 'Любое'), metres(gps?.remaining ?? 0), bearing)
        this.el('advice').textContent = hot.phase === 'hide' ? 'Контакт потерян. Остановись под зелёной крышей.' : 'Сбей хвост и остановись в любом укрытии.'
        this.el('split').textContent = ''
        if (now - hot.finish!.time < 2) note = 'ФИНИШ · УХОДИ'
      } else if (hot.phase === 'grid') {
        this.el('advice').textContent = 'АДРЕНАЛИН · полицейский радар на воротах ' + hot.contract.gate
      }
    }
    if (e?.crown && !link) {
      const m = session.mountain
      if (count) this.el('advice').textContent = m?.phase === 2 ? 'Смена ролей. Теперь Ида преследует тебя.' : districts[e.area].rival + ': «' + kings[e.area].line + '»'
      if (!m && !count && !settings.guide) this.el('advice').textContent = ''
      if (m) {
        this.el('position').innerHTML = m.phase===1 ? 'СПУСК 1 / 2<b>Преследуй Иду</b>' : 'СПУСК 2 / 2<b>Веди за собой</b>'
        this.el('split').textContent = m.phase===1 ? 'Дистанция ' + Math.round(Math.max(0,m.gap)) + ' м · Набрано ' + Math.round(m.earned) : 'Твой запас ' + Math.round(m.bank) + ' · У Иды ' + Math.round(m.earned)
        if (m.lostFor>0) this.el('advice').textContent = 'Разрыв >115 м · потеря контакта через ' + (4-m.lostFor).toFixed(1) + ' с'
        else if (m.passedFor>0) this.el('advice').textContent = 'Обгон с запасом · '+(4-m.passedFor).toFixed(1)+' с до зачёта'
        else if (!count) this.el('advice').textContent = m.phase===1 ? 'Держись ближе: каждый метр приносит очки' : 'Отрывайся: чем ближе Ида, тем больше она набирает'
      }
    }
    if(session.duel){
      const m=session.duel,f=m.frame,self=session.duelSeat, chase=self!==f.leader
      const score=Math.round(m.points(self)),other=Math.round(m.points(1-self))
      this.text('duel-phase','ЭТАП '+f.phase+' / 2');this.text('duel-role',chase?'ПРЕСЛЕДУЙ':'УХОДИ В ОТРЫВ')
      this.text('duel-self',String(score));this.text('duel-other',String(other))
      this.text('duel-gap',f.gap<0?'ОБГОН '+Math.round(-f.gap)+' М':'РАЗРЫВ '+Math.round(f.gap)+' М')
      this.text('duel-balance',(score>=other?'+':'−')+Math.abs(score-other))
      const bar=(id:string,points:number)=>{const n=this.el(id),width=(100*points/Math.max(1,m.maxScore)).toFixed(1)+'%';if(n.style.width!==width)n.style.width=width}
      bar('duel-self-bar',score);bar('duel-other-bar',other)
      const warning=f.lostFor>0?'ПОТЕРЯ КОНТАКТА: '+Math.max(0,duelHoldSeconds-f.lostFor).toFixed(1)+' с':f.passedFor>0?'ОБГОН: '+Math.max(0,duelHoldSeconds-f.passedFor).toFixed(1)+' с':f.stallFor>=3?'ЛИДЕР СТОИТ: '+Math.max(0,duelStallSeconds-f.stallFor).toFixed(1)+' с':count&&f.phase===2?'СМЕНА РОЛЕЙ · '+duelReasons[m.reason(f.leader)]:chase?'Держись ближе, набирай очки':'Не дай сопернику набрать очки'
      this.text('duel-warning',warning)
      const board=this.el('duel-warning').parentElement!;const alert=f.lostFor>0?'lost':f.passedFor>0?'pass':'';if(board.dataset.alert!==alert)board.dataset.alert=alert
      const title='ДУЭЛЬ <b>'+(chase?'В ПОГОНЕ':'ЛИДЕР')+'</b>',position=this.el('position')
      if(position.innerHTML!==title)position.innerHTML=title
      this.timer('ВРЕМЯ ЭТАПА', clock(f.legTime))
      this.text('split','')
      if(count && f.phase===2)note='СМЕНА РОЛЕЙ · '+count
      else if(!count&&f.legTime<0.9)note='СТАРТ'
    }
    const signal = this.el('signal')
    signal.classList.toggle('duel-swap',!!session.duel&&session.duel.phase===2&&count>0)
    if (signal.textContent !== note) signal.textContent = note
    signal.classList.toggle('wrong', note === 'РАЗВОРОТ')
    this.text('speed', String(Math.round(c.groundSpeed * 3.6)).padStart(3, '0'))
    if (!r?.drag) {
      const gauge = this.el('nitro')
      const percent = Math.round(c.nitroCharge * 100)
      // Keep the fill and label legible without per-frame live announcements.
      const status = c.nitroActive ? 'ТЯГА'
        : c.nitroHeld && c.speed < nitroRules.minimumSpeed ? 'ОТ 30 КМ/Ч'
        : c.nitroHeld && c.nitroCharge < nitroRules.startCharge ? 'ОТПУСТИ'
        : c.nitroHeld ? 'ГАЗ БЕЗ ТОРМОЗА'
        : c.nitroCharge >= 1 ? 'ГОТОВО'
        : c.nitroDelay > 0 ? 'ПАУЗА ' + Math.ceil(c.nitroDelay) + ' С'
        : c.speed < nitroRules.minimumSpeed ? 'ОТ 30 КМ/Ч' : 'ЗАРЯД'
      const label = 'NOS ' + percent + '% · ' + status
      if (gauge.dataset.label !== label) {
        gauge.dataset.label = label
        gauge.firstElementChild!.textContent = label
        gauge.setAttribute('aria-valuenow', String(percent))
        gauge.setAttribute('aria-valuetext', label)
        gauge.style.setProperty('--charge', percent + '%')
        gauge.classList.toggle('on', c.nitroActive)
      }
    }
    this.text('gear', c.gear < 0 ? 'R' : String(c.gear))
    const rpm = clamp(c.rpm / (7500 * revScale(c.spec.shape))) * 100 + '%', dial = this.el('rpm')
    if (dial.style.getPropertyValue('--rpm') !== rpm) dial.style.setProperty('--rpm', rpm)
    this.text('assist', c.gearbox.limiter ? 'LIMIT' : c.abs ? 'ABS' : c.tcs ? 'TC' : '')
    this.text('wear', 'КУЗОВ　' + (100 - Math.round(c.build.wear.reduce((a, b) => a + b) * 25)) + '%')
    if (v) this.stats.update(wall, settings.stats, v, link)
    if (now - this.prev > 0.045 || !now) {
      const range = this.radarZoom.update(c.groundSpeed, wall / 1000)
      drawMap(this.map, session.player, r, this.roam, session.cars, session.hotRun || session.racePolice ? session : undefined, session.runs.length, range)
      this.prev = now
    }
  }
}
