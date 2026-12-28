import { alphabet, maxImageLength, maxImagePixels } from '../../shared/printImage'
import { graphicBudget, graphicRecord, type Graphic, type Panel } from '../../shared/graphics'
import { makePrint } from './printProject'

const pair = (n: number) => alphabet[n >> 6] + alphabet[n & 63]
const channels = [0, 1, 2, 3]
// Median cut on premultiplied components stops transparent backgrounds
// dominating the palette of a small logo. Keep transparent pixels separate.
function encode({ width, height, data }: ImageData) {
  const colors: number[][] = [],
    indices = new Uint8Array(width * height)
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]
    if (a < 24) continue
    colors.push([(data[i] * a) / 255, (data[i + 1] * a) / 255, (data[i + 2] * a) / 255, a, i / 4])
  }
  if (!colors.length) return ''
  const bucket = (points: number[][]) => {
    let range = 0,
      channel = 0
    for (const k of channels) {
      let lo = 255,
        hi = 0
      for (const c of points) {
        lo = Math.min(lo, c[k])
        hi = Math.max(hi, c[k])
      }
      if (hi - lo > range) {
        range = hi - lo
        channel = k
      }
    }
    return { points, channel, score: range * Math.sqrt(points.length) }
  }
  const groups = [bucket(colors)]
  while (groups.length < 15) {
    groups.sort((a, b) => b.score - a.score)
    const { points, channel, score } = groups[0]
    if (score < 1) break
    points.sort((a, b) => a[channel] - b[channel])
    let split = points.length >> 1
    while (split < points.length && points[split][channel] === points[split - 1][channel]) split++
    if (split === points.length) {
      split = points.length >> 1
      while (split > 1 && points[split][channel] === points[split - 1][channel]) split--
    }
    groups.splice(0, 1, bucket(points.slice(0, split)), bucket(points.slice(split)))
  }
  let result = pair(width) + pair(height) + 'AAAA'
  groups.forEach(({ points }, index) => {
    const mean = channels.map((k) => points.reduce((sum, c) => sum + c[k], 0) / points.length)
    for (const k of channels)
      result += alphabet[Math.min(63, Math.round((63 * mean[k]) / (k === 3 ? 255 : mean[3])))]
    for (const c of points) indices[c[4]] = index + 1
  })
  result = result.padEnd(68, 'A')
  for (let i = 0; i < indices.length;) {
    const c = indices[i]
    let length = 1
    while (length < 67 && indices[i + length] === c) length++
    result += alphabet[c + 16 * Math.min(3, length - 1)]
    if (length >= 4) result += alphabet[length - 4]
    i += length
  }
  return result
}

export async function importPicture(file: File, panel: Panel, items: Graphic[]) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024)
    throw Error('Подойдёт PNG, JPG или WebP до 12 МБ.')
  const room = graphicBudget - JSON.stringify(items.map(graphicRecord)).length - 180
  if (room < 260) throw Error('Для картинки мало места. Уберите один из рисунков.')
  const image = await createImageBitmap(file)
  try {
    const c = document.createElement('canvas')
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    const w = image.width,
      h = image.height
    const start = Math.min(1, 224 / Math.max(w, h), Math.sqrt(maxImagePixels / (w * h)))
    for (let scale = start; scale > start * 0.03; scale *= 0.79) {
      c.width = Math.max(1, Math.floor(w * scale))
      c.height = Math.max(1, Math.floor(h * scale))
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(image, 0, 0, c.width, c.height)
      const data = encode(ctx.getImageData(0, 0, c.width, c.height))
      if (!data) throw Error('Картинка полностью прозрачна.')
      if (data.length > Math.min(room, maxImageLength)) continue
      const target = Math.min(1050 / w, 600 / h)
      return {
        ...makePrint(panel, 'img'),
        w: Math.max(10, Math.round(target * w)),
        h: Math.max(10, Math.round(target * h)),
        data,
      }
    }
    throw Error('Упростите картинку или освободите место.')
  } finally {
    image.close()
  }
}
