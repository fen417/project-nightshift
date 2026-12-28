import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import type { Scene } from '@babylonjs/core/scene'
import type { Build } from '../../shared/catalog'
import { readPrintImage } from '../../shared/printImage'
import { vinylMotifs } from '../../shared/vinylShapes'
import { atlasWidth, atlasHeight, stickerUvRect } from '../../shared/stickerAtlas'
import {
  alphabet,
  flipX,
  flipY,
  monochrome,
  onPanel,
  panelKeys,
  penWidth,
  readGraphic,
  screenX,
  type Graphic,
  type Panel,
} from '../../shared/graphics'
import { printSpaces, sheetSize, type Chart } from '../../shared/printSpace'
import { stickerSource } from './livery'
import { drawTemplate } from './printTemplates'

type Ctx = CanvasRenderingContext2D
let transfer: HTMLCanvasElement | undefined
const imports = new Map<string, HTMLCanvasElement>()
function imported(g: Ctx, item: Graphic) {
  const tint = item.flags & monochrome
  const key = (tint ? item.color : '') + item.data
  let image = imports.get(key)
  if (!image) {
    const decoded = readPrintImage(item.data, true)
    if (!decoded?.pixels) return
    image = document.createElement('canvas')
    image.width = decoded.width
    image.height = decoded.height
    const ctx = image.getContext('2d')!
    const frame = ctx.createImageData(image.width, image.height)
    frame.data.set(decoded.pixels)
    ctx.putImageData(frame, 0, 0)
    if (tint) {
      ctx.globalCompositeOperation = 'source-in'
      ctx.fillStyle = item.color
      ctx.fillRect(0, 0, image.width, image.height)
    }
    if (imports.size >= 24) imports.delete(imports.keys().next().value!)
    imports.set(key, image)
  }
  g.drawImage(image, 0, 0, 640, 160)
}
function logo(g: Ctx, id: number, color?: string) {
  const [x, y, w, h] = stickerUvRect(id)!
  const sx = x * atlasWidth,
    sy = (1 - y - h) * atlasHeight,
    sw = w * atlasWidth,
    sh = h * atlasHeight
  if (!color) {
    g.drawImage(stickerSource(), sx, sy, sw, sh, 0, 0, 640, 160)
    return
  }
  if (!transfer) {
    transfer = document.createElement('canvas')
    transfer.width = 640
    transfer.height = 160
  }
  const t = transfer.getContext('2d')!
  t.clearRect(0, 0, 640, 160)
  t.drawImage(stickerSource(), sx, sy, sw, sh, 0, 0, 640, 160)
  // Preserve dark internal marks (and negative lettering) on badges.
  t.globalCompositeOperation = 'multiply'
  t.fillStyle = color
  t.fillRect(0, 0, 640, 160)
  t.globalCompositeOperation = 'destination-in'
  t.drawImage(stickerSource(), sx, sy, sw, sh, 0, 0, 640, 160)
  t.globalCompositeOperation = 'source-over'
  g.drawImage(transfer, 0, 0)
}
function motif(g: Ctx, id: number, color: string, x = 0, y = 0, w = 640, h = 160) {
  g.fillStyle = color
  for (const polygon of vinylMotifs[id].polygons) {
    g.beginPath()
    for (const [u, v] of polygon) g.lineTo(x + (u + 1) * w * 0.5, y + (1 - v) * h * 0.5)
    g.fill()
  }
}
const pairs = [
  [0, 0],
  [2, 0],
  [2, 16],
  [4, 0],
  [4, 4],
  [6, 3],
  [5, 1],
  [7, 7],
  [8, 8],
  [9, 9],
  [4, 2],
  [13, 11],
]
function factory(g: Ctx, id: number, c: string, a: string) {
  const [primary, secondary] = pairs[id]
  if (id === 1 || id === 3) return motif(g, primary, c)
  motif(g, primary, c, 0, 4, 640, 123)
  if (id === 10) {
    for (const x of [0, 426]) motif(g, 2, a, x, 85, 214, 75)
    return
  }
  if (id === 5 || id === 6 || id === 11) motif(g, secondary, a, id === 11 ? 325 : 0, 28, 315, 126)
  else motif(g, secondary, a, 22, 58, 562, 100)
}
function caption(g: Ctx, i: number, text: string, color: string, accent: string) {
  const family = ['"Exo 2 Variable"', 'Oswald', '"IBM Plex Mono"', 'Georgia', '"Exo 2 Variable"', 'Georgia'][
    i
  ]
  g.font = (i === 5 ? 'italic ' : '') + (i === 2 ? '600' : '900') + ' 112px ' + family + ',Arial,sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const m = g.measureText(text)
  const slope = i === 0 ? -0.22 : 0
  g.translate(320, 80)
  g.transform(1, 0, slope, 1, 0, 0)
  const wide = Math.min(604 / Math.max(1, m.width), text.length < 4 ? 3 : 2)
  const high = Math.min(1.8, 136 / Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent))
  g.scale(wide, high)
  g.translate(0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
  if (i === 4) {
    g.lineJoin = 'round'
    g.lineWidth = 8
    g.strokeStyle = accent
    g.strokeText(text, 0, 0)
  }
  g.fillStyle = color
  g.fillText(text, 0, 0)
}
function pen(g: Ctx, item: Graphic) {
  g.translate(-item.w / 2, -item.h / 2)
  g.strokeStyle = item.color
  g.lineWidth = Math.min(penWidth(item.data), item.w, item.h)
  g.lineJoin = g.lineCap = 'round'
  const pad = g.lineWidth / 2
  g.beginPath()
  if (item.data.length === 5 && item.data.slice(1, 3) === item.data.slice(3)) {
    g.fillStyle = item.color
    g.arc(item.w / 2, item.h / 2, pad, 0, Math.PI * 2)
    g.fill()
    return
  }
  for (let j = 1; j < item.data.length; j += 2) {
    const x = pad + (alphabet.indexOf(item.data[j]) * (item.w - 2 * pad)) / 63
    const y = pad + (alphabet.indexOf(item.data[j + 1]) * (item.h - 2 * pad)) / 63
    g.lineTo(x, y)
  }
  g.stroke()
}
// Context in millimetres, centred at the selected item's anchor.
export function drawGraphic(g: Ctx, item: Graphic) {
  g.save()
  g.rotate((item.angle * Math.PI) / 180)
  g.globalAlpha *= item.opacity / 100
  g.scale(item.flags & flipX ? -1 : 1, item.flags & flipY ? -1 : 1)
  if (item.art === 'pen') pen(g, item)
  else {
    g.scale(item.w / 640, item.h / 160)
    g.translate(-320, -80)
    const n = Number(item.art.slice(1))
    switch (item.art[0]) {
      case 'i':
        imported(g, item)
        break
      case 's':
        logo(g, n, item.flags & monochrome ? item.color : undefined)
        break
      case 'v':
        motif(g, n, item.color)
        break
      case 't':
        drawTemplate(g, n, item.color, item.accent)
        break
      case 'f':
        factory(g, n, item.color, item.accent)
        break
      case 'w':
        caption(g, n, item.data, item.color, item.accent)
        break
    }
  }
  g.restore()
}
// Canvas pixels in the editor and UV cells on the car use identical transforms.
export function drawPanel(
  g: Ctx,
  items: Graphic[],
  panel: Panel,
  zone: Chart,
  width: number,
  height: number,
) {
  g.save()
  g.beginPath()
  g.rect(0, 0, width, height)
  g.clip()
  g.translate(width * 0.5, height * 0.5)
  g.scale(width / (1000 * zone.w), height / (1000 * zone.h))
  for (const item of items) {
    if (!onPanel(item, panel)) continue
    g.save()
    g.translate(screenX(item, panel) * zone.w, -item.y * zone.h)
    drawGraphic(g, item)
    g.restore()
  }
  g.restore()
}
export class PrintSheet {
  readonly texture: DynamicTexture
  private key = ''
  constructor(
    scene: Scene,
    b: Build,
    private size: number,
  ) {
    this.texture = new DynamicTexture('Garage artwork', size, scene, true)
    this.texture.hasAlpha = true
    this.texture.anisotropicFilteringLevel = 4
    this.paint(b)
  }
  paint(b: Build) {
    const key = JSON.stringify(b.graphics)
    if (this.key === key) return
    this.key = key
    const items = (b.graphics ?? []).map(readGraphic)
    const g = this.texture.getContext() as Ctx
    g.save()
    g.scale(this.size / sheetSize, this.size / sheetSize)
    g.clearRect(0, 0, sheetSize, sheetSize)
    for (const panel of panelKeys) {
      if (!items.some((item) => onPanel(item, panel))) continue
      const zone = printSpaces[b.id][panel]
      g.save()
      g.translate(zone.left, zone.top)
      drawPanel(g, items, panel, zone, zone.width, zone.height)
      g.restore()
    }
    g.restore()
    this.texture.update()
  }
}
