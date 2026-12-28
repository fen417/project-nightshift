import { Batch, type Point } from './geometry'

export type Legend = {
  text: string
  color: number
  base: number
  corners: [Point, Point, Point, Point]
}
export class TrimBatch extends Batch {
  constructor(readonly roadLod = false) {
    super()
  }
  readonly legends: Legend[] = []
}

// Reuse two strips below the live dials. All dashboard labels, radio,
// climate and gauges share a single mesh, texture upload and draw call.
export const atlasHeight = 320
export function keycaps(m: Batch, keys: Legend[], clock: boolean, ion = false) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = atlasHeight - 256
  const g = canvas.getContext('2d')!
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const ink = (c: number) => '#' + c.toString(16).padStart(6, '0')
  const cell = 64
  for (const [i, key] of keys.entries()) {
    const x = (i % 16) * cell,
      y = Math.floor(i / 16) * 32
    g.fillStyle = ink(key.base)
    g.fillRect(x, y, cell, 32)
    g.fillStyle = 'rgba(0,0,0,0.29)'
    g.fillRect(x, y, cell, 32)
    const [a, b, , d] = key.corners
    const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    const ratio = distance(a, b) / distance(a, d)
    g.save()
    g.translate(x + 32, y + 16)
    g.scale(2 / ratio, 1)
    g.font = 'bold 22px Arial'
    g.fillStyle = ink(key.color)
    g.fillText(key.text, 0, 1, 26 * ratio)
    g.restore()
    m.quad(
      ...key.corners,
      0xffffff,
      7,
      60 / 1024,
      28 / atlasHeight,
      (x + 2) / 1024,
      1 - (256 + y + 30) / atlasHeight,
    )
  }
  if (clock) {
    // The last two cells on each row are free on the saloon.
    const count = 32
    const start = m.pos.length / 3
    for (let j = 0; j < count; j++) {
      const x = Math.cos((j * 2 * Math.PI) / count),
        y = Math.sin((j * 2 * Math.PI) / count)
      m.pos.push(0.44 + 0.0288 * x, 0.755 + 0.0288 * y, 0.3915)
      m.col.push(1, 1, 1, 7)
      m.norm.push(0, 0, -1)
      m.uv.push((992 + 31 * x) / 1024, (32 + 31 * y) / atlasHeight)
      if (j >= 2) m.idx.push(start, start + j - 1, start + j)
    }
  }
  return (ctx: CanvasRenderingContext2D, selector: string, t: number) => {
    ctx.drawImage(canvas, 0, 256)
    if (clock) {
      ctx.save()
      ctx.translate(992, 288)
      ctx.fillStyle = '#131820'
      ctx.fillRect(-32, -32, 64, 64)
      ctx.fillStyle = '#efd7ad'
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6)
        ctx.fillRect(-1, -26, 2, i % 3 ? 3 : 5)
      }
      for (const [period, hand, width] of [
        [43200, 14, 3],
        [3600, 21, 2],
        [60, 24, 1],
      ]) {
        ctx.save()
        ctx.rotate(((t + 22 * 3600 + 16 * 60) * 2 * Math.PI) / period)
        ctx.fillStyle = period === 60 ? '#f67950' : '#f5e2c8'
        ctx.fillRect(-width * 0.5, -hand, width, hand + 3)
        ctx.restore()
      }
      ctx.restore()
    }
    const index = keys.findIndex((key) => key.text === selector)
    if (index < 0) return
    const x = (index % 16) * cell,
      y = 256 + Math.floor(index / 16) * 32
    ctx.save()
    ctx.fillStyle = ion ? '#e6293d' : selector === 'R' ? '#ff683d' : '#9eecc7'
    ctx.fillRect(x, y, cell, 32)
    ctx.fillStyle = ion ? '#ffffff' : '#101f26'
    ctx.font = 'bold 23px Arial'
    ctx.textBaseline = 'middle'
    ctx.translate(x + 32, y + 17)
    ctx.scale(2, 1)
    ctx.fillText(selector, 0, 0)
    ctx.restore()
  }
}

export function printKey(
  m: Batch,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: number,
  base: number,
  tilt = 0,
) {
  if (!(m instanceof TrimBatch)) return
  const p = (u: number, v: number): Point => [
    x + u * w * 0.5,
    y + v * h * 0.5 * Math.cos(tilt),
    z + v * h * 0.5 * Math.sin(tilt),
  ]
  m.legends.push({ text, color, base, corners: [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)] })
}
