import { districts } from '../../shared/race'
import type { Roam } from '../world/roam'
import { places, tint } from '../world/venues'
import { metres } from './cityMap'
import { ring, roads, clamp, angle, areaOf, roadNames, distance } from '../../shared/roads'
import { keyText } from '../input'
import { settings } from '../settings'
import type { Session } from '../../shared/session'
import { clock, icon, pad } from './icons'
import type { View } from '../rendering/view'
const routes = new WeakMap<typeof ring, Path2D>()
export function drawMap(
  g: CanvasRenderingContext2D,
  session?: Session,
  start = 0,
  len = 0,
  path = ring,
  roam?: Roam,
) {
  const size = g.canvas.width,
    s = session?.player,
    scale = s ? size / 275 : size / (len > 0 ? 820 : 1150),
    center = size / 2
  g.clearRect(0, 0, size, size)
  g.save()
  g.translate(center, s ? size * 0.65 : center)
  g.scale(scale, -scale)
  if (s) g.rotate(s.yaw)
  g.translate(-(s?.x ?? (len > 0 ? 266 : 296)), -(s?.z ?? 20))
  g.lineJoin = 'round'
  g.lineCap = 'round'
  for (const road of roads) {
    let line = routes.get(road)
    if (!line) {
      const strip = new Path2D()
      road.samples.forEach((p) => strip.lineTo(p.x, p.z))
      routes.set(road, strip)
      line = strip
    }
    g.lineWidth = s ? road.halfWidth * 1.46 : 19
    g.strokeStyle = '#415770'
    g.stroke(line)
    g.lineWidth = s ? road.halfWidth : 13
    g.strokeStyle = '#152433'
    g.stroke(line)
  }
  if (len > 0) {
    g.beginPath()
    for (let a = 0; a <= len; a += 4) {
      const p = path.at(start + a)
      g.lineTo(p.x, p.z)
    }
    g.strokeStyle = '#43f9e7'
    g.lineWidth = s ? 5 : 8
    g.stroke()
    for (const a of [start, start + len]) {
      const p = path.at(a)
      g.beginPath()
      g.arc(p.x, p.z, s ? 7 : 14, 0, 7)
      g.fillStyle = a === start ? 'white' : '#ff5249'
      g.fill()
    }
  }
  if (roam && s)
    for (const p of places) {
      if ((p.kind === 'job' && roam.destination !== p) || distance(s, p.point) > 192 || !roam.available(p))
        continue
      g.beginPath()
      g.arc(p.point.x, p.point.z, p === roam.destination ? 9 : 5, 0, Math.PI * 2)
      g.fillStyle = tint[p.kind]
      g.fill()
      g.strokeStyle = '#061124'
      g.lineWidth = 1.6
      g.stroke()
    }
  session?.cars.slice(1).forEach((p) => {
    if (!p.body.isEnabled()) return
    g.beginPath()
    g.arc(p.x, p.z, 5, 0, 7)
    g.fillStyle = '#ff7747'
    g.fill()
  })
  g.restore()
  if (s) {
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
    g.resetTransform()
  }
}
export class HUD {
  el = (id: string) => document.getElementById(id)!
  map
  prev = 0
  constructor(
    root: HTMLElement,
    session: Session,
    private reference?: number[],
    private roam?: Roam,
  ) {
    root.innerHTML = `<div class="hud">
 <aside id="position"></aside><div id="split"></div>
 <section id="nav"></section>
 <aside id="time"></aside>
 ${roam ? `<div id="route-beacon" hidden></div><button class="street-link" data-act="map">${icon('map')} Карта　${keyText('map')}</button><button class="street-prompt" data-act="use" hidden></button>` : ''}
 <button class="pause" data-act="pause" aria-label="Пауза">${icon('pause')}</button>
 <div class="radar"><canvas width="360" height="360" id="mini"></canvas></div>
 <div class="dial"><div id="assist"></div><div id="rpm"></div><b id="gear"></b><strong id="speed"></strong> КМ/Ч<div id="wear"></div></div>
 <section id="signal"></section><div id="advice"></div>
 <div id="keys"><kbd>${keyText('gas')}</kbd> Газ　<kbd>${keyText('brake')}</kbd> Тормоз　<kbd>${keyText('hand')}</kbd> Ручник　<kbd>${keyText('camera')}</kbd> Камера　<kbd>${keyText('reset')}</kbd> На трассу</div>
 <div class="touch">${['left', 'right', 'camera', 'reset', 'hand', 'brake', 'gas'].map((k, i) => `<button data-key="${k}">${['◀', '▶', 'C', 'R', '▥', '−', '+'][i]}</button>`).join('')}</div>
 <small id="stats"></small></div>`
    this.map = (this.el('mini') as HTMLCanvasElement).getContext('2d')!
    this.update(session)
  }
  locate(s: Session, v: View) {
    const b = this.el('route-beacon')
    const dest = this.roam?.destination
    const d = dest ? distance(s.player, dest.point) : Infinity
    const screen = dest && !this.roam?.pending && d < 116 ? v.project(dest.point, 2.25) : undefined
    b.hidden = !screen
    if (!screen || !dest) return
    b.style.left = screen.x + '%'
    b.style.top = screen.y + '%'
    b.style.color = tint[this.roam?.delivery ? 'job' : dest.kind]
    const info = metres(d)
    if (b.textContent !== info) b.textContent = info
  }
  private street(s: Session, r: Roam) {
    const car = s.player,
      ri = r.road,
      active = r.delivery
    const where = districts[areaOf(ri, ri ? 0 : ring.nearest(car).s)].name
    this.el('position').innerHTML = `${where.toUpperCase()}<b class="district">${roadNames[ri]}</b>`
    if (active) this.el('time').innerHTML = `ДОСТАВКА<b>${clock(active.deadline - r.now)}</b>`
    const route = r.gps.guide
    let way = ''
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
              : `<i style="transform:rotate(${bearing}rad)">↑</i> ${metres(route.remaining)}`
      way = `<div class="way">${r.destination.label}</div><b class="turn">${hint}</b>`
    }
    if (this.el('nav').innerHTML !== way) this.el('nav').innerHTML = way
    const btn = document.querySelector<HTMLButtonElement>('.street-prompt')!
    btn.hidden = !r.pending
    if (r.pending) {
      const label = active
        ? 'Передать груз'
        : { race: 'На старт', shop: 'Гараж', station: 'Сервис', job: 'Взять заказ', pin: '' }[r.pending.kind]
      const title = r.stopped ? `<strong>${keyText('use')}</strong> ${label}` : 'Замедлитесь до 12 км/ч'
      const msg = title + ' · ' + r.pending.label
      if (btn.innerHTML !== msg) btn.innerHTML = msg
    }
  }
  update(session: Session, v?: View) {
    const r = session.run,
      c = session.player,
      now = session.time
    const e = r?.event,
      competing = session.runs.length > 1
    const count = Math.ceil(session.countdown)
    this.el('position').innerHTML = r
      ? competing
        ? `МЕСТО <b>${pad(r.position)}<small> / ${pad(session.runs.length - session.eliminated)}</small></b>`
        : `ЗАЕЗД <b>${Math.max(0, Math.floor((r.progress / r.event.length) * 100))}%</b>`
      : 'ЛИОРА<b>ГОРОД</b>'
    this.el('time').innerHTML =
      r?.event.kind === 'checkpoint' || e?.kind === 'time'
        ? `ОСТАЛОСЬ<b>${clock(Math.max(0, r!.limit - now))}</b>`
        : `ВРЕМЯ<b>${clock(now)}</b>`
    let note = count ? String(count) : r && now < 0.9 ? 'СТАРТ' : ''
    if (this.roam) this.street(session, this.roam)
    if (r && e) {
      const p = r.route.at(e.start + r.next),
        a = angle(Math.atan2(p.x - c.x, p.z - c.z) - c.yaw)
      if (!note && Math.abs(a) > 1.84) note = 'РАЗВОРОТ'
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
            c.speed * c.speed > safe * safe + Math.max(0, i * 9 - 10) * 2 * grip * 0.85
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
      const t = r.splits.at(-1)
      const split = this.el('split')
      let caption = '',
        color = ''
      if (t && now - t < 2.4) {
        const prev = this.reference?.[r.gate - 1]
        if (e.kind === 'trap') {
          caption = 'РАДАР　' + Math.floor(r.traps.at(-1)!) + ' КМ/Ч'
          color = r.traps.at(-1)! >= e.target ? 'fast' : 'slow'
        } else if (e.kind === 'duel' && r.gate === r.gates.length / 2) {
          caption = 'КРУГ　' + clock(r.laps[0])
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
          : e.kind === 'duel'
            ? 'КРУГ　' + (r.progress >= ring.length ? 2 : 1) + ' / 2'
            : ['drift', 'trap'].includes(e.kind)
              ? `${Math.floor(r.score)} / ${e.target} ${e.kind === 'trap' ? 'КМ/Ч' : 'ОЧК.'}`
              : e.kind === 'knockout' && session.eliminated < 3
                ? `ВЫБЫВАНИЕ · ${Math.max(0, Math.ceil(21 - (now - session.lastElimination)))} С`
                : `ВОРОТА　${pad(r.gate)} / ${pad(r.gates.length)}`
      this.el('nav').innerHTML =
        `<div>${stat}</div><b><i style="transform:rotate(${a}rad)">↑</i> ${Math.round(Math.hypot(p.x - c.x, p.z - c.z))} М</b>`
    }
    this.el('signal').textContent = note
    this.el('signal').classList.toggle('wrong', note === 'РАЗВОРОТ')
    this.el('speed').textContent = String(Math.round(Math.abs(c.speed) * 3.6)).padStart(3, '0')
    this.el('gear').textContent = c.gear < 0 ? 'R' : String(c.gear)
    this.el('rpm').style.setProperty('--rpm', clamp(c.rpm / 7500) * 100 + '%')
    this.el('assist').textContent = c.gearbox.limiter ? 'LIMIT' : c.abs ? 'ABS' : c.tcs ? 'TC' : ''
    this.el('wear').innerHTML =
      'КУЗОВ　' + (100 - Math.round(c.build.wear.reduce((a, b) => a + b) * 25)) + '%'
    if (settings.stats && v)
      this.el('stats').textContent =
        Math.round(v.engine.getFps()) +
        ' FPS · ' +
        v.engine.getRenderWidth() +
        ' × ' +
        v.engine.getRenderHeight() +
        ' · ' +
        v.engine._drawCalls.current +
        ' DC'
    if (now - this.prev > 0.045 || !now) {
      const gps = this.roam?.gps.guide
      drawMap(
        this.map,
        session,
        gps?.progress ?? (e?.start ?? 0) + (r?.last ?? 0),
        gps?.remaining ?? (e?.length ?? 0) - (r?.last ?? 0),
        gps?.path ?? r?.route,
        this.roam,
      )
      this.prev = now
    }
  }
}
