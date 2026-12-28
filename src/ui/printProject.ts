import type { Build } from '../../shared/catalog'
import { artwork, setArtwork } from '../../shared/garageStudio'
import {
  alphabet,
  baseGraphic,
  graphicLimit,
  onPanel,
  paired,
  screenX,
  twin,
  type Graphic,
  type Panel,
} from '../../shared/graphics'
import { printSpaces } from '../../shared/printSpace'
import { printColors } from '../rendering/printTemplates'

export const limit = (n: number, min: number, max: number) => Math.round(Math.max(min, Math.min(max, n)))
function lastMatch(items: Graphic[], matches: (g: Graphic) => boolean) {
  for (let i = items.length - 1; i >= 0; i--) if (matches(items[i])) return i
  return -1
}
export function makePrint(panel: Panel, art: string): Graphic {
  const item = baseGraphic(panel, art)
  if (art[0] === 't') [item.color, item.accent] = printColors[Number(art.slice(1))]
  if (art[0] === 'w') item.data = 'LIORA'
  if (art[0] === 's') {
    item.w = 830
    item.h = 268
  }
  if (art[0] === 'v' || art[0] === 'f') {
    item.w = 1390
    item.h = 320
  }
  return item
}

type HistoryEntry = {
  vinyl: number
  sticker: number
  layers: Build['layers']
  graphics: Build['graphics']
  panel: Panel
  selected: number
}
export type Grip = 'move' | 'rotate' | 'scale' | 'draw'
type Drag = { x: number; y: number; item: Graphic; kind: Grip; points: number[][] }
export class PrintProject {
  panel: Panel = 'left'
  selected = -1
  items: Graphic[]
  lock = true
  drawing = false
  ink = '#f3f6ff'
  brush = 36
  placement?: (item: Graphic) => Graphic
  private history: HistoryEntry[] = []
  private future: HistoryEntry[] = []
  private editing = false
  drag?: Drag
  error = ''
  constructor(readonly build: Build) {
    this.items = artwork(build)
    this.panel = this.items[0]?.panel ?? 'left'
    this.selected = this.items.length ? 0 : -1
  }
  get chart() {
    return printSpaces[this.build.id][this.panel]
  }
  get current() {
    return this.items[this.selected]
  }
  get canUndo() {
    return this.history.length > 0
  }
  get canRedo() {
    return this.future.length > 0
  }
  private snapshot(): HistoryEntry {
    const { vinyl, sticker, layers, graphics } = this.build
    return { vinyl, sticker, layers, graphics, panel: this.panel, selected: this.selected }
  }
  undo(redo = false) {
    const previous = (redo ? this.future : this.history).pop()
    if (!previous) return false
    ;(redo ? this.history : this.future).push(this.snapshot())
    const { panel, selected, vinyl, sticker, layers, graphics } = previous
    const b = this.build
    b.vinyl = vinyl
    b.sticker = sticker
    if (layers) b.layers = layers
    else delete b.layers
    if (graphics) b.graphics = graphics
    else delete b.graphics
    this.panel = panel
    this.selected = selected
    this.items = artwork(b)
    this.drawing = false
    this.finish()
    return true
  }
  private save(next: Graphic[], selected: number, continuous = false) {
    this.error = ''
    if (next.length > graphicLimit) {
      this.error = 'На машине уже ' + graphicLimit + ' рисунка. Удалите один, чтобы добавить новый.'
      return false
    }
    const before = this.snapshot()
    if (!setArtwork(this.build, next)) {
      this.error = 'Слишком много деталей. Укоротите штрих или уберите один из рисунков.'
      return false
    }
    if (!continuous || !this.editing) {
      this.history.push(before)
      if (this.history.length > 60) this.history.shift()
    }
    this.future = []
    this.editing = continuous
    this.selected = selected
    this.items = next
    return true
  }
  change(patch: Partial<Graphic>, continuous = false) {
    const item = this.current
    if (!item) return false
    const next = { ...item, ...patch }
    next.x = limit(next.x, -500, 500)
    next.y = limit(next.y, -500, 500)
    next.w = limit(next.w, 10, 7200)
    next.h = limit(next.h, 10, 7200)
    next.angle = limit(next.angle, -180, 180)
    next.opacity = limit(next.opacity, 1, 100)
    if (JSON.stringify(next) === JSON.stringify(item)) return false
    const all = this.items.slice()
    all[this.selected] = next
    return this.save(all, this.selected, continuous)
  }
  size(k: 'w' | 'h', v: number, continuous = false) {
    const cur = this.current
    const f = Math.min(7200 / Math.max(cur.w, cur.h), Math.max(10 / Math.min(cur.w, cur.h), v / cur[k]))
    return this.change(this.lock ? { w: cur.w * f, h: cur.h * f } : { [k]: v }, continuous)
  }
  selectPanel(panel: Panel) {
    this.finish()
    this.panel = panel
    this.drawing = false
    this.selected = lastMatch(this.items, (g) => onPanel(g, panel))
  }
  select(step: number) {
    this.finish()
    const list = this.items.map((_, i) => i).filter((i) => onPanel(this.items[i], this.panel))
    if (list.length) this.selected = list[(list.indexOf(this.selected) + step + list.length) % list.length]
    this.drawing = false
  }
  fit(item: Graphic, panel = this.panel) {
    const p = printSpaces[this.build.id][panel]
    const f = Math.min(1, (p.w * 870) / item.w, (p.h * 780) / item.h)
    const fitted = {
      ...item,
      panel,
      x: 0,
      y: 0,
      w: limit(item.w * f, 10, 7200),
      h: limit(item.h * f, 10, 7200),
    }
    return this.placement?.(fitted) ?? fitted
  }
  add(art: string, custom?: Graphic) {
    this.finish()
    this.drawing = false
    const item = this.fit(custom ?? makePrint(this.panel, art))
    if (
      this.items.some((e) => onPanel(e, this.panel) && screenX(e, this.panel) === item.x && e.y === item.y)
    ) {
      const i = this.items.filter((e) => onPanel(e, this.panel)).length
      item.y = limit(item.y + (item.y > 160 ? -1 : 1) * [80, 205, -205, 140, -140][i % 5], -450, 450)
      item.x = limit(item.x + [70, 48, -48, 120, -120][i % 5], -450, 450)
    }
    return this.save([...this.items, item], this.items.length)
  }
  moveTo(panel: Panel) {
    const item = this.current
    if (!item) return false
    const flags = twin[panel] ? item.flags : item.flags & ~paired
    const done = this.change({ ...this.fit(item, panel), flags })
    if (done) this.panel = panel
    return done
  }
  duplicate() {
    const item = this.current
    if (!item) return false
    const duplicate = {
      ...item,
      x: item.x + (item.x > 380 ? -60 : 60),
      y: item.y + (item.y > 350 ? -100 : 100),
    }
    return this.save([...this.items, duplicate], this.items.length)
  }
  remove() {
    const next = this.items.filter((_, i) => i !== this.selected)
    return (
      !!this.current &&
      this.save(
        next,
        lastMatch(next, (g) => onPanel(g, this.panel)),
      )
    )
  }
  clear() {
    return this.items.length > 0 && this.save([], -1)
  }
  order(top: boolean) {
    if (!this.current) return false
    const next = this.items.slice()
    const item = next.splice(this.selected, 1)[0]
    if (top) next.push(item)
    else next.unshift(item)
    return this.save(next, top ? next.length - 1 : 0)
  }
  nudge(dx: number, dy: number) {
    const g = this.current
    return !!g && this.change({ x: g.x + (g.panel === this.panel ? dx : -dx), y: g.y + dy })
  }
  hit(x: number, y: number, padding = 0) {
    const { w, h } = this.chart
    return lastMatch(this.items, (item) => {
      if (!onPanel(item, this.panel)) return false
      const dx = (x - screenX(item, this.panel)) * w,
        dy = (item.y - y) * h
      const a = (item.angle * Math.PI) / 180,
        cs = Math.cos(a),
        sn = Math.sin(a)
      return (
        Math.abs(dx * cs + dy * sn) < item.w / 2 + padding &&
        Math.abs(dy * cs - dx * sn) < item.h / 2 + padding
      )
    })
  }
  start(x: number, y: number, kind: Grip) {
    this.editing = false
    const item = this.current
    if (!item && kind !== 'draw') return
    this.drag = { x, y, item, kind, points: [[x, y]] }
  }
  move(x: number, y: number) {
    if (!this.drag) return false
    const d = this.drag,
      { item } = d,
      { w, h } = this.chart
    if (d.kind === 'draw') {
      const last = d.points.at(-1)!
      if (Math.hypot((x - last[0]) * w, (y - last[1]) * h) > 9) d.points.push([x, y])
      return false
    }
    if (d.kind === 'move')
      return this.change(
        { x: item.x + (item.panel === this.panel ? 1 : -1) * (x - d.x), y: item.y + y - d.y },
        true,
      )
    const cx = screenX(item, this.panel),
      cy = item.y
    const a = (d.x - cx) * w,
      b = (cy - d.y) * h
    const u = (x - cx) * w,
      v = (cy - y) * h
    if (d.kind === 'rotate') {
      const angle = item.angle + ((Math.atan2(v, u) - Math.atan2(b, a)) * 180) / Math.PI
      return this.change({ angle: ((angle + 540) % 360) - 180 }, true)
    }
    const f = Math.min(7200 / Math.max(item.w, item.h), Math.hypot(u, v) / Math.max(1, Math.hypot(a, b)))
    return this.change({ w: item.w * f, h: item.h * f }, true)
  }
  finish(draw = false) {
    const drag = this.drag
    this.drag = undefined
    this.editing = false
    if (!draw || drag?.kind !== 'draw') return false
    const pts = drag.points,
      xs = pts.map((a) => a[0]),
      ys = pts.map((a) => a[1])
    const xmin = Math.min(...xs),
      xmax = Math.max(...xs),
      ymin = Math.min(...ys),
      ymax = Math.max(...ys)
    const item = makePrint(this.panel, 'pen')
    item.x = limit((xmin + xmax) / 2, -500, 500)
    item.y = limit((ymin + ymax) / 2, -500, 500)
    item.w = Math.max(10, Math.round((xmax - xmin) * this.chart.w + this.brush))
    item.h = Math.max(10, Math.round((ymax - ymin) * this.chart.h + this.brush))
    item.color = this.ink
    item.data = alphabet[this.brush / 2 - 1]
    const count = limit(pts.length, 2, 128)
    for (let k = 0; k < count; k++) {
      const [x, y] = pts[Math.round((k * (pts.length - 1)) / (count - 1))]
      item.data += alphabet[xmax === xmin ? 32 : limit(((x - xmin) * 63) / (xmax - xmin), 0, 63)]
      item.data += alphabet[ymax === ymin ? 32 : limit(((ymax - y) * 63) / (ymax - ymin), 0, 63)]
    }
    return this.save([...this.items, item], this.items.length)
  }
}
