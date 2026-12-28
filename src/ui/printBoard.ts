import { Matrix } from '@babylonjs/core/Maths/math.vector'
import { Ray } from '@babylonjs/core/Culling/ray.core'
import { screenX, type Graphic, type Panel } from '../../shared/graphics'
import { printSpaces, sheetSize, type Chart } from '../../shared/printSpace'
import { printGuide } from '../rendering/modelLibrary'
import { drawPanel } from '../rendering/printArt'
import { bumperMask, printLocation, printTag } from '../rendering/printUV'
import type { View } from '../rendering/view'
import type { PrintProject, Grip } from './printProject'

type Change = (what: 'select' | 'drag' | 'done') => void
const guideSize = 1024
// Rasterize triangles with the same winding so overlapping panels form a
// union. No wheel cutouts, pillars or slanted glass edges are guessed by UI.
async function guide(project: PrintProject) {
  const mesh = await printGuide(project.build)
  const { indices, uvs } = mesh
  const mask = document.createElement('canvas')
  mask.width = mask.height = guideSize
  const ctx = mask.getContext('2d', { willReadFrequently: true })!,
    path = new Path2D()
  for (let i = 0; i < indices.length; i += 3) {
    const a = 2 * indices[i],
      b = 2 * indices[i + 1],
      c = 2 * indices[i + 2]
    if (uvs[a] < printTag) continue
    const ax = uvs[a],
      ay = uvs[a + 1],
      bx = uvs[b],
      by = uvs[b + 1],
      cx = uvs[c],
      cy = uvs[c + 1]
    const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (!cross) continue
    path.moveTo(ax, ay)
    if (cross > 0) {
      path.lineTo(bx, by)
      path.lineTo(cx, cy)
    } else {
      path.lineTo(cx, cy)
      path.lineTo(bx, by)
    }
    path.closePath()
  }
  ctx.setTransform(guideSize, 0, 0, -guideSize, -printTag * guideSize, (1 + printTag) * guideSize)
  ctx.fillStyle = '#eef7ff'
  ctx.fill(path)
  const scale = guideSize / sheetSize
  for (const panel of ['front', 'rear'] as const) {
    const c = printSpaces[project.build.id][panel]
    const w = c.width * scale,
      h = c.height * scale
    ctx.putImageData(new ImageData(bumperMask(mesh, c, w, h), w, h), c.left * scale, c.top * scale)
  }
  return mask
}

// Find a readable starting spot on irregular grilles and beside glass
// pillars. It is only a suggestion at insertion, never a limit on dragging.
function placePrint(mask: HTMLCanvasElement, c: Chart, item: Graphic) {
  if (!['front', 'rear', 'leftGlass', 'rightGlass'].includes(item.panel)) return item
  const s = guideSize / sheetSize
  const { data, width, height } = mask
    .getContext('2d')!
    .getImageData(c.left * s, c.top * s, c.width * s, c.height * s)
  const angle = (item.angle * Math.PI) / 180,
    cs = Math.abs(Math.cos(angle)),
    sn = Math.abs(Math.sin(angle))
  const w = (item.w * cs + item.h * sn) / (1000 * c.w),
    h = (item.h * cs + item.w * sn) / (1000 * c.h)
  let best = 0,
    spot = item
  for (const k of [1, 0.88, 0.76, 0.64, 0.52, 0.42, 0.34, 0.26]) {
    if (k < best) break
    const rx = k * w * 0.5,
      ry = k * h * 0.5
    for (let x = -0.4; x <= 0.401; x += 0.04)
      for (let y = -0.42; y <= 0.421; y += 0.03) {
        if (Math.abs(x) + rx > 0.5 || Math.abs(y) + ry > 0.5) continue
        let covered = 0
        for (let row = -3; row <= 3; row++)
          for (let col = -5; col <= 5; col++) {
            const u = Math.floor((0.5 + x + 0.19 * col * rx) * width),
              v = Math.floor((0.5 - y + 0.31 * row * ry) * height)
            if (data[4 * (v * width + u) + 3] > 128) covered++
          }
        const score = k * Math.pow(covered / 77, 7) * (1 - 0.63 * Math.abs(x) - 0.18 * Math.abs(y))
        if (score <= best) continue
        best = score
        spot = {
          ...item,
          x: Math.round(x * 1000),
          y: Math.round(y * 1000),
          w: Math.max(10, Math.round(item.w * k)),
          h: Math.max(10, Math.round(item.h * k)),
        }
      }
  }
  return spot
}
export class PrintBoard {
  private mask?: HTMLCanvasElement
  private observer: ResizeObserver
  private centerX = 0
  private centerY = 0
  private w = 1
  private h = 1
  private factor = 1
  private panX = 0
  private panY = 0
  private lastPanel?: Panel
  private panning?: { x: number; y: number }
  private pointer?: number
  private handles: { x: number; y: number; kind: Grip }[] = []
  private signals = new AbortController()
  constructor(
    private p: PrintProject,
    private board: HTMLCanvasElement,
    private zoomButton: HTMLButtonElement,
    view: View,
    private change: Change,
  ) {
    const { signal } = this.signals
    this.observer = new ResizeObserver(() => this.draw())
    this.observer.observe(board)
    this.draw()
    void guide(p)
      .then((m) => {
        if (!signal.aborted) {
          this.mask = m
          p.placement = (item) => placePrint(m, printSpaces[p.build.id][item.panel], item)
          this.draw()
        }
      })
      .catch(() => {
        /* The fallback shell remains editable offline. */
      })
    const point = (e: MouseEvent) => {
      const rect = board.getBoundingClientRect()
      const x = e.clientX - rect.left,
        y = e.clientY - rect.top
      const clip = (v: number) => Math.min(500, Math.max(-500, v))
      return {
        px: x,
        py: y,
        x: clip((1000 * (x - this.centerX)) / this.w),
        y: clip((1000 * (this.centerY - y)) / this.h),
      }
    }
    board.addEventListener(
      'wheel',
      (e) => {
        if (!e.deltaY || this.pointer !== undefined || e.ctrlKey || e.metaKey) return
        e.preventDefault()
        const { px, py } = point(e)
        this.zoom(e.deltaY < 0 ? Math.min(4, this.factor * 2) : Math.max(1, this.factor / 2), px, py)
      },
      { signal, passive: false },
    )
    board.onpointerdown = (e) => {
      if (this.pointer !== undefined || (e.button !== 0 && !(e.button === 1 && this.factor > 1))) return
      e.preventDefault()
      board.focus({ preventScroll: true })
      const { x, y, px, py } = point(e)
      const handle = this.handle(px, py, e.pointerType === 'touch' ? 19 : 12)
      const kind = p.drawing ? 'draw' : (handle?.kind ?? 'move')
      const hit = kind === 'move' ? p.hit(x, y, 18) : p.selected
      if (this.factor > 1 && (e.button === 1 || (kind === 'move' && hit < 0))) {
        this.panning = { x: px - this.panX, y: py - this.panY }
        this.pointer = e.pointerId
        board.setPointerCapture(e.pointerId)
        board.style.cursor = 'grabbing'
        return
      }
      if (kind === 'move' && hit < 0) {
        p.selected = -1
        this.change('select')
        return
      }
      p.selected = hit
      this.pointer = e.pointerId
      board.setPointerCapture(e.pointerId)
      p.start(x, y, kind)
      this.change('select')
    }
    board.onpointermove = (e) => {
      const { x, y, px, py } = point(e)
      if (e.pointerId !== this.pointer) {
        const h = this.handle(px, py, 12)
        board.style.cursor = p.drawing
          ? 'crosshair'
          : h?.kind === 'rotate'
            ? 'grab'
            : h
              ? 'nwse-resize'
              : p.hit(x, y, 18) >= 0
                ? 'move'
                : this.factor > 1
                  ? 'grab'
                  : 'default'
        return
      }
      if (this.panning) {
        this.panX = px - this.panning.x
        this.panY = py - this.panning.y
        this.draw()
        return
      }
      if (p.move(x, y)) this.change('drag')
      else this.draw()
    }
    board.onpointerup =
      board.onlostpointercapture =
      board.onpointercancel =
        (e) => {
          if (this.pointer !== e.pointerId) return
          this.pointer = undefined
          if (this.panning) {
            this.panning = undefined
            board.style.cursor = 'grab'
            return
          }
          if (e.type === 'pointerup') {
            const { x, y } = point(e)
            p.move(x, y)
          }
          p.finish(e.type === 'pointerup')
          this.change('done')
        }
    // Outside a print the normal orbit and pinch controls keep working.
    // Picking the actual transparent pane also handles wrapped quarter glass.
    const canvas = view.engine.getRenderingCanvas()!
    const pick = (e: PointerEvent) => {
      const targets = view.vehicles[0]?.printTargets
      if (!targets?.length || view.inspection) return
      const box = canvas.getBoundingClientRect()
      const ray = Ray.CreateNew(
        e.clientX - box.left,
        e.clientY - box.top,
        box.width,
        box.height,
        Matrix.IdentityReadOnly,
        view.camera.getViewMatrix(),
        view.camera.getProjectionMatrix(),
      )
      const hit = ray.intersectsMeshes(targets)[0]
      const uv = hit?.getTextureCoordinates()
      return uv ? printLocation(p.build.id, uv.x, uv.y) : undefined
    }
    let drag: number | undefined
    const options = { signal, capture: true }
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (this.pointer !== undefined || e.button !== 0 || p.drawing || !board.isConnected) return
        const hit = pick(e)
        if (!hit) return
        const old = p.panel
        p.panel = hit.panel
        const i = p.hit(hit.x, hit.y, 10)
        if (i === -1) {
          p.panel = old
          return
        }
        p.selected = i
        drag = this.pointer = e.pointerId
        e.stopImmediatePropagation()
        e.preventDefault()
        canvas.setPointerCapture(drag)
        p.start(hit.x, hit.y, 'move')
        this.change('select')
      },
      options,
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerId !== drag) return
        e.stopImmediatePropagation()
        const hit = pick(e)
        if (hit?.panel === p.panel && p.move(hit.x, hit.y)) this.change('drag')
      },
      options,
    )
    const up = (e: PointerEvent) => {
      if (drag !== e.pointerId) return
      drag = this.pointer = undefined
      p.finish()
      this.change('done')
    }
    canvas.addEventListener('pointerup', up, options)
    canvas.addEventListener('pointercancel', up, options)
    canvas.addEventListener('lostpointercapture', up, options)
  }
  private handle(x: number, y: number, radius: number) {
    // Even on a phone, reserve the middle of a small badge for moving it.
    const item = this.p.current
    if (
      item &&
      Math.hypot(
        x - this.centerX - (screenX(item, this.p.panel) * this.w) / 1000,
        y - this.centerY + (item.y * this.h) / 1000,
      ) < 10
    )
      return
    return this.handles.find((a) => Math.hypot(x - a.x, y - a.y) < radius)
  }
  zoom(factor = this.factor === 4 ? 1 : this.factor * 2, x?: number, y?: number) {
    if (factor === this.factor || this.pointer !== undefined) return
    const item = this.p.current
    const fx = x === undefined ? (item ? screenX(item, this.p.panel) / 1000 : 0) : (x - this.centerX) / this.w
    const fy = y === undefined ? (item ? -item.y / 1000 : 0) : (y - this.centerY) / this.h
    const scale = factor / this.factor
    this.panX = (x === undefined ? 0 : x - this.board.clientWidth / 2) - fx * this.w * scale
    this.panY = (y === undefined ? 0 : y - this.board.clientHeight / 2) - fy * this.h * scale
    this.factor = factor
    this.draw()
  }
  dispose() {
    this.signals.abort()
    this.observer.disconnect()
    this.p.placement = undefined
    this.p.finish()
  }
  draw() {
    const canvas = this.board,
      p = this.p,
      c = p.chart
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    const dpi = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round(width * dpi),
      h = Math.round(height * dpi)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const g = canvas.getContext('2d')!
    g.setTransform(dpi, 0, 0, dpi, 0, 0)
    g.clearRect(0, 0, width, height)
    const padding = height < 105 ? 9 : 17
    if (this.lastPanel !== p.panel) {
      this.lastPanel = p.panel
      this.factor = 1
    }
    const label = this.zoomButton.querySelector('span')!
    if (label.textContent !== this.factor + '×') label.textContent = this.factor + '×'
    this.zoomButton.setAttribute('aria-pressed', String(this.factor > 1))
    const ratio = this.factor * Math.min((width - 32) / c.w, (height - padding * 2) / c.h)
    this.w = Math.max(1, c.w * ratio)
    this.h = Math.max(1, c.h * ratio)
    const bound = (v: number, size: number, view: number) => {
      const max = Math.max(0, (size - view) / 2 + padding)
      return this.factor === 1 ? 0 : Math.max(-max, Math.min(max, v))
    }
    this.panX = bound(this.panX, this.w, width)
    this.panY = bound(this.panY, this.h, height)
    this.centerX = width / 2 + this.panX
    this.centerY = height / 2 + this.panY
    const x0 = this.centerX - this.w / 2,
      y0 = this.centerY - this.h / 2
    g.save()
    g.translate(x0, y0)
    if (this.mask) {
      const f = guideSize / sheetSize
      g.drawImage(this.mask, c.left * f, c.top * f, c.width * f, c.height * f, 0, 0, this.w, this.h)
      g.globalCompositeOperation = 'source-in'
    }
    const fill = g.createLinearGradient(0, 0, 0, this.h)
    fill.addColorStop(0, '#566e86')
    fill.addColorStop(0.32, '#334d67')
    fill.addColorStop(1, '#20324e')
    g.fillStyle = fill
    g.fillRect(0, 0, this.w, this.h)
    g.globalCompositeOperation = 'source-atop'
    drawPanel(g, p.items, p.panel, c, this.w, this.h)
    g.globalCompositeOperation = 'source-over'
    g.strokeStyle = '#c3e1ff4d'
    g.lineWidth = 1
    g.setLineDash([4, 5])
    g.beginPath()
    g.moveTo(this.w * 0.5, 0)
    g.lineTo(this.w * 0.5, this.h)
    g.moveTo(0, this.h * 0.5)
    g.lineTo(this.w, this.h * 0.5)
    g.stroke()
    g.restore()
    this.handles = []
    const item = p.current
    if (p.drawing) {
      if (p.drag?.kind === 'draw') {
        g.strokeStyle = p.ink
        g.lineWidth = Math.max(1, (p.brush * ratio) / 1000)
        g.lineJoin = g.lineCap = 'round'
        g.beginPath()
        for (const [x, y] of p.drag.points)
          g.lineTo(this.centerX + (x * this.w) / 1000, this.centerY - (y * this.h) / 1000)
        g.stroke()
      }
      return
    }
    if (!item) return
    const angle = (item.angle * Math.PI) / 180,
      cs = Math.cos(angle),
      sn = Math.sin(angle)
    const x = this.centerX + (screenX(item, p.panel) * this.w) / 1000,
      y = this.centerY - (item.y * this.h) / 1000
    const rx = Math.max(12, (item.w * ratio) / 2000),
      ry = Math.max(8, (item.h * ratio) / 2000)
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    g.strokeStyle = '#ccff48'
    g.lineWidth = 1.4
    g.setLineDash([5, 3])
    g.strokeRect(-rx, -ry, 2 * rx, 2 * ry)
    g.setLineDash([])
    const handle = (dx: number, dy: number, kind: Grip) => {
      this.handles.push({ x: x + dx * cs - dy * sn, y: y + dy * cs + dx * sn, kind })
      g.fillStyle = '#0a1428'
      g.lineWidth = 2
      g.beginPath()
      if (kind === 'rotate') g.arc(dx, dy, 5, 0, Math.PI * 2)
      else g.rect(dx - 4, dy - 4, 8, 8)
      g.fill()
      g.stroke()
    }
    handle(rx, ry, 'scale')
    handle(-rx, -ry, 'scale')
    const sign = y - ry < 26 ? 1 : -1
    g.beginPath()
    g.moveTo(0, ry * sign)
    g.lineTo(0, (ry + 16) * sign)
    g.stroke()
    handle(0, (ry + 16) * sign, 'rotate')
    g.restore()
  }
}
