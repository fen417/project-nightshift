import type { Scene } from '@babylonjs/core/scene'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { facilities } from '../../shared/curbs'
import { streetPrints } from './scenery/streetPrints'
import { shopSign } from './scenery/shopSigns'
import { type Pose } from '../../shared/roads'
import { Batch, pt } from './geometry'
import { paintPrint, Print, shortTiles, upright } from './prints'
import { drawCanopy, drawWindow } from './shopWindows'
import { noteCanopy } from './scenery/canopySites'

// Four columns. Nine rows of signs, four of window dioramas, one deep row of trees.
// Border pixels are reserved for mip filtering, even on the smallest road signs.
const labels = [
  'NIGHTSHIFT',
  'LIORA • FM',
  '',
  '',
  'NOVA 24',
  'ПОЛЮС',
  'HAZE',
  'APEX 09',
  'ЛУНА',
  'P   ПАРКИНГ',
  'CIRCA',
  'МЕТРО',
  '98.6',
  'СМЕНА',
  'РОТОР',
  'ФИНИШ',
  ...facilities.slice(0, 10).map((f) => f.name.toUpperCase()),
  'СИТИ',
  'СЕВЕРНАЯ ЛИНИЯ',
  'СОСНОВЫЙ КРЯЖ',
  'ПОРТ ОНИКС',
  'САД • МАРКЕТ',
  'ОРБИТА',
  'КАФЕ 24',
  'МЕРИДИАН',
  'ОНИКС',
  'ТРАНЗИТ',
]
const hues = [
  '#52f6df',
  '#ff9662',
  '#74fff1',
  '#74fff1',
  '#ffa24b',
  '#a6e8ff',
  '#fc73b6',
  '#ff644b',
  '#ffe376',
  '#a6caff',
  '#d4a6ff',
  '#ffc675',
  '#ff575e',
  '#ffaf58',
  '#a2c2da',
  '#e5ffff',
]
const district = ['#60eefa', '#ffbc68', '#d9acff', '#3beace']
export const fascia = (id: number) =>
  id < 10 ? 16 + id : id < 13 ? Print.Marina + id - 10 : Print.Mirage + id - 13
export const atlasTile = (id: number) => (id >= Print.Astra ? shortTiles[id - Print.Astra] : id)
const serviceAt = (id: number) =>
  id >= Print.Mirage && id <= Print.Coke
    ? facilities[13 + id - Print.Mirage]
    : id >= Print.Marina && id <= Print.Smelter
      ? facilities[10 + id - Print.Marina]
      : id >= 16 && id < 26
        ? facilities[id - 16]
        : undefined
function palette(id: number) {
  if (id < 16) return hues[id]
  const f = serviceAt(id)
  if (f) return f.shop ? '#92bdff' : '#ffae57'
  if (id < 30) return district[id - 26]
  return ['#8dffbc', '#daabff', '#ffc093', '#8cbbe2', '#59d2ce', '#d19b54'][id - 30]
}

type Paint = CanvasRenderingContext2D
function wordmark(g: Paint, id: number) {
  const c = palette(id)
  const f = serviceAt(id)
  const street = id >= 26 && id < 30
  const light = id === 15 || id === 4 || id === 13 || id === 32
  const ink = light ? '#091c2e' : c,
    base = light ? c : '#081422'
  g.fillStyle = base
  g.fillRect(0, 0, 512, 128)
  g.fillStyle = ink
  g.strokeStyle = ink
  g.lineWidth = 4
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (id === 2 || id === 3) {
    if (id === 3) {
      g.translate(512, 0)
      g.scale(-1, 1)
    }
    for (let i = 0; i < 3; i++) {
      const x = i * 156 + 39
      g.beginPath()
      for (const [a, b] of [
        [0, 14],
        [64, 14],
        [114, 64],
        [64, 114],
        [0, 114],
        [50, 64],
      ])
        g.lineTo(x + a, b)
      g.fill()
    }
    return
  }
  if (id === 15) {
    for (const side of [7, 444])
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 8; j++) {
          if ((i + j) % 2 === 0) g.fillRect(side + i * 15, j * 16, 15, 16)
        }
  }
  if (f || street) {
    const sub = f ? (f.shop ? 'СЕРВИС' : 'АЗС') : 'ЛИОРА'
    g.fillStyle = c
    g.fillRect(5, 6, 105, 116)
    g.fillStyle = '#0b1b2c'
    g.font = 'italic 900 56px "Exo 2 Variable", Arial'
    if (f?.shop) {
      g.save()
      g.translate(55, 52)
      g.rotate(0.79)
      g.fillRect(-6, -20, 12, 54)
      g.beginPath()
      g.arc(0, -16, 18, 0, Math.PI * 2)
      g.fill()
      g.beginPath()
      g.arc(0, 29, 10, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = c
      g.fillRect(-8, -36, 16, 22)
      g.beginPath()
      g.arc(0, 29, 4, 0, Math.PI * 2)
      g.fill()
      g.restore()
    } else if (f) {
      g.fillRect(31, 24, 39, 52)
      g.fillRect(25, 73, 51, 6)
      g.strokeStyle = g.fillStyle
      g.lineWidth = 6
      g.beginPath()
      g.moveTo(66, 50)
      g.lineTo(76, 50)
      g.lineTo(76, 65)
      g.bezierCurveTo(76, 76, 88, 76, 88, 64)
      g.lineTo(88, 38)
      g.lineTo(75, 26)
      g.stroke()
      g.fillStyle = c
      g.fillRect(36, 29, 29, 17)
      g.fillStyle = '#0b1b2c'
    } else g.fillText(String(id - 25).padStart(2, '0'), 56, 51, 87)
    g.font = 'bold 19px Arial'
    g.fillText(sub, 56, 97, 91)
    g.fillStyle = '#faeee3'
    g.font = '600 73px Oswald, Arial'
    g.fillText(f ? f.name.toUpperCase() : labels[id], 308, 54, 372)
    g.fillStyle = c
    g.fillRect(124, 103, 373, 5)
    return
  }
  if (id === 0) {
    g.transform(1, 0, -0.22, 1, 21, 0)
    for (let i = 0; i < 3; i++) g.fillRect(9 + 17 * i, 33, 12, 62)
    g.fillStyle = '#f6fffb'
    g.font = '1000 83px "Exo 2 Variable", Arial'
    g.fillText(labels[id], 281, 65, 419)
    return
  }
  if (shopSign(g, id, labels[id], c)) return
  if (id % 4 === 2) {
    g.strokeRect(10, 10, 492, 108)
    g.shadowColor = c
    g.shadowBlur = 16
  }
  if (id % 4 === 0 && !light) for (const x of [18, 475]) g.fillRect(x, 20, 18, 88)
  g.font = id % 3 === 0 ? 'italic 900 94px "Exo 2 Variable", Arial' : '600 91px Oswald, Arial'
  g.fillText(labels[id], 256, 62, id === 15 ? 334 : 418)
}

export function cityAtlas(scene: Scene) {
  const t = new DynamicTexture('street atlas', { width: 2048, height: 2048 }, scene, true)
  t.anisotropicFilteringLevel = 4
  const g = t.getContext() as Paint
  for (let i = 0; i < 56; i++) {
    g.save()
    g.translate((i % 4) * 512, Math.floor(i / 4) * 128)
    g.beginPath()
    g.rect(0, 0, 512, i >= 52 ? 384 : 128)
    g.clip()
    const split = shortTiles.indexOf(i)
    if (split >= 0) {
      g.save()
      g.scale(0.5, 1)
      wordmark(g, i)
      g.restore()
      g.translate(256, 0)
      const print = Print.Astra + split
      if (serviceAt(print)) {
        g.scale(0.5, 1)
        wordmark(g, print)
      } else paintPrint(g, print)
    } else if (i < 36) {
      if (i === 2) g.scale(224 / 512, 1)
      if (i === 27 || i === 15) g.scale(0.5, 1)
      if (i !== 3) wordmark(g, i)
    }
    else if (i < 52) drawWindow(g, i - 36)
    else drawCanopy(g, i - 52)
    g.restore()
  }
  streetPrints(g)
  t.update()
  // The four rows already belong to the interior dioramas. Keep the painted
  // fallback for slow connections and leave slot 15 (the fruit stand) intact.
  const rooms = new Image()
  rooms.decoding = 'async'
  rooms.onload = () => {
    if (scene.isDisposed || !t.getInternalTexture() || rooms.width !== 2048 || rooms.height !== 512) return
    g.drawImage(rooms, 0, 0, 2048, 384, 0, 1152, 2048, 384)
    g.drawImage(rooms, 0, 384, 1536, 128, 0, 1536, 1536, 128)
    t.update()
  }
  rooms.src = new URL('../../assets/materials/shop-interiors.webp', import.meta.url).href
  return t
}

export function sign(
  b: Batch,
  p: Pose,
  y: number,
  w: number,
  id: number,
  h = w / 4,
  kind = 3,
  color = 0xffffff,
) {
  const a = w * 0.5,
    l = h * 0.5
  const extra = id >= Print.Astra
  const tile = id === 3 ? 2 : atlasTile(id)
  // Preserve exact original cards/UVs; only note their physical site for
  // the optional High/Ultra near canopy layer. Crossed copies deduplicate.
  if(kind===9 && id>=52 && id<=55)noteCanopy(b,{foot:[p.x,y-h*.475,p.z],height:h,width:w,species:id-52,yaw:p.yaw},b.pos.length)
  const width = tile === 2 ? 224 / 2048 : extra || tile === 27 || tile === 15 || shortTiles.includes(tile) ? 0.125 : 0.25
  const rows = tile >= 52 ? 3 : 1
  const bleed = 3 / 2048
  const points = [pt(p, y - l, -a), pt(p, y - l, a), pt(p, y + l, a), pt(p, y + l, -a)]
  if (upright(id)) points.push(points.shift()!)
  b.quad(
    points[0],
    points[1],
    points[2],
    points[3],
    color,
    kind,
    (id === 3 ? -1 : 1) * (width - 2 * bleed),
    rows / 16 - 2 * bleed,
    (tile % 4) / 4 + (id === 3 ? width - bleed : bleed) + (extra ? 0.125 : 0),
    1 - (Math.floor(tile / 4) + rows) / 16 + bleed,
  )
}
