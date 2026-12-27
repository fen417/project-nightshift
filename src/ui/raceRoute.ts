import { onlineEvent } from '../../shared/onlineCourses'
import { duelLeg } from '../../shared/duel'
import { ring, type Pose } from '../../shared/roads'
import { boundaries } from '../../shared/territories'
import { drawStreets } from './mapStreets'

// Use exactly the distance driven online. A sprint can wrap onto the same road
// again and finish partway around it. Draw the road once, but keep the true finish.
function course(id: number, laps?: number) {
  const race = onlineEvent(id, laps)
  const e = race.kind === 'duel' ? duelLeg(race) : race
  const road = e.route ?? ring
  const length = road.loop ? Math.min(road.length, e.length) : e.length
  const at = (s: number) => road.at(e.start + s)
  const path = new Path2D()
  let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity
  for (let i = 0; i <= Math.ceil(length / 4); i++) {
    const { x, z } = at(Math.min(i * 4, length))
    path.lineTo(x, z)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.max(top, z)
    bottom = Math.min(bottom, z)
  }
  const start = at(0), finish = at(e.length)
  const closed = Math.hypot(start.x - finish.x, start.z - finish.z) < 1
  return { path, length, at, start, finish, closed, left, right, top, bottom, title: e.title }
}

type Course = ReturnType<typeof course>
const aqua = '#42ffe2', coral = '#ff7656', ink = '#051423'

function pin(g: CanvasRenderingContext2D, x: number, y: number, color: string, flag: boolean) {
  g.save()
  g.translate(x, y)
  g.beginPath()
  g.arc(0, 0, 12, 0, 2 * Math.PI)
  g.fillStyle = color
  g.fill()
  g.strokeStyle = ink
  g.lineWidth = 3
  g.stroke()
  g.fillStyle = ink
  if (flag) {
    for (let i = 0; i < 12; i++)
      if ((i + Math.floor(i / 4)) % 2 === 0) g.fillRect((i % 4) * 3 - 6, Math.floor(i / 4) * 3 - 4.5, 3, 3)
  } else {
    g.beginPath()
    g.moveTo(-3, -6)
    g.lineTo(6, 0)
    g.lineTo(-3, 6)
    g.fill()
  }
  g.restore()
}

function paint(canvas: HTMLCanvasElement, route: Course) {
  const g = canvas.getContext('2d')
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!g || w < 60 || h < 60) return
  const dpr = Math.min(devicePixelRatio || 1, 2)
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  g.scale(dpr, dpr)
  const { left, right, top, bottom, start, finish, path, at, length } = route
  const compact = h < 220 || w < 340
  const pad = Math.min(compact ? 22 : 44, w * 0.18, h * 0.24)
  const scale = Math.min((w - pad * 2) / Math.max(1, right - left), (h - pad * 2) / Math.max(1, top - bottom))
  const x = w / 2 - (left + right) * scale / 2
  const y = h / 2 + (top + bottom) * scale / 2
  const project = (p: Pose) => ({ x: x + p.x * scale, y: y - p.z * scale })
  const a = project(start), b = project(finish)
  const joined = route.closed

  g.save()
  g.translate(x, y)
  g.scale(scale, -scale)
  for (const [i, border] of boundaries.entries()) {
    g.beginPath()
    for (const [x, z] of border) g.lineTo(x, z)
    g.closePath()
    g.fillStyle = ['#17476663', '#1a485c59', '#14555448', '#273f634b'][i]
    g.fill()
    g.strokeStyle = '#6795ad21'
    g.lineWidth = 1 / scale
    g.stroke()
  }
  g.globalAlpha = 0.52
  drawStreets(g, scale)
  g.globalAlpha = 1
  const width = compact ? 3.5 : 5.5
  for (const [color, px] of [['#0cfadc18', width + 16], ['#0cfadc2e', width + 9], [ink, width + 4], [aqua, width]] as const) {
    g.strokeStyle = color
    g.lineWidth = px / scale
    g.stroke(path)
  }
  g.restore()

  // Keep direction marks at a constant screen size on short drags and long circuits.
  const count = Math.max(1, Math.floor(length * scale / (compact ? 92 : 142)))
  const marks = [a, b]
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) * length / count
    const p = project(at(s))
    if (marks.some(q => Math.hypot(q.x - p.x, q.y - p.y) < (compact ? 22 : 32))) continue
    marks.push(p)
    const next = project(at(s + 3))
    g.save()
    g.translate(p.x, p.y)
    g.rotate(Math.atan2(next.y - p.y, next.x - p.x))
    if (compact) g.scale(0.74, 0.74)
    g.beginPath()
    g.moveTo(-4, -6)
    g.lineTo(4, 0)
    g.lineTo(-4, 6)
    g.lineJoin = 'round'
    g.strokeStyle = ink
    g.lineWidth = 5
    g.stroke()
    g.strokeStyle = '#f1ffff'
    g.lineWidth = 2.4
    g.stroke()
    g.restore()
  }
  pin(g, a.x, a.y, aqua, joined)
  if (!joined) pin(g, b.x, b.y, coral, true)
  if (compact) return
  const unit = [10, 20, 50, 100, 200, 500, 1000].filter(m => m * scale <= w * 0.15).at(-1)
  if (unit) {
    g.strokeStyle = '#c1d6e9'
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(20, h - 22)
    g.lineTo(20, h - 17)
    g.lineTo(20 + unit * scale, h - 17)
    g.lineTo(20 + unit * scale, h - 22)
    g.stroke()
    g.font = 'bold 11px monospace'
    g.fillStyle = '#c1d6e9'
    g.fillText(unit + ' м', 20, h - 27)
  }
}

// The game replaces the whole menu on screen changes. Scope the observer to
// the element so lobby broadcasts, hidden panes and exits cannot leak work.
class RaceRoute extends HTMLElement {
  private readonly canvas = document.createElement('canvas')
  private readonly resize = new ResizeObserver(() => this.draw())
  private data?: Course
  private event?: number
  private laps?: number

  connectedCallback() {
    this.append(this.canvas)
    this.resize.observe(this)
  }
  disconnectedCallback() {
    this.resize.disconnect()
  }
  show(id: number, laps?: number) {
    if (this.event === id && this.laps === laps && this.data) return this.data
    this.event = id
    this.laps = laps
    this.data = course(id, laps)
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Маршрут гонки «' + this.data.title + '»')
    this.draw()
    return this.data
  }
  private draw() {
    if (this.data) paint(this.canvas, this.data)
  }
}
customElements.define('race-route', RaceRoute)

export function showRoute(root: ParentNode, id: number, laps?: number) {
  return root.querySelector<RaceRoute>('race-route')!.show(id, laps)
}
