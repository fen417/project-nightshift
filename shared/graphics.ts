import { vinylMotifs } from './vinylShapes'
import { stickerCount } from './stickerAtlas'
import { alphabet, readPrintImage } from './printImage'
export { alphabet } from './printImage'

// Keys and artwork numbers are save data. Append rather than renumber.
export const panels = {
  left: 'Левый борт',
  right: 'Правый борт',
  hood: 'Капот',
  roof: 'Крыша',
  front: 'Передний бампер',
  rear: 'Задняя часть',
  windshield: 'Лобовое стекло',
  backglass: 'Заднее стекло',
  leftGlass: 'Левые стёкла',
  rightGlass: 'Правые стёкла',
} as const
export type Panel = keyof typeof panels
export const panelKeys = Object.keys(panels) as Panel[]
export const twin: Partial<Record<Panel, Panel>> = {
  left: 'right',
  right: 'left',
  leftGlass: 'rightGlass',
  rightGlass: 'leftGlass',
}
export const isGlass = (p: Panel) => p === 'windshield' || p === 'backglass' || p.endsWith('Glass')
export const templates = [
  'Полярная ночь',
  'Финишная прямая',
  'Перевал 86',
  'Восход',
  'Турбо',
  'Северный ветер',
  'Кобальт',
  'Чёрный флаг',
  'Частота',
  'Метеор',
  'Бортовой 27',
  'Контур',
  'Крыло',
  'Три вершины',
  'Два берега',
  'Закат в Лиоре',
  'Пит-стоп',
  'Волна',
  'Ветка сакуры',
  'Феникс',
  'Сектор 03',
  'Встречный поток',
  'Неоновый змей',
  'Стартовая решётка',
] as const
export const typefaces = ['Гонки', 'Узкий', 'Техно', 'Классика', 'Контур', 'Курсив'] as const
export const flipX = 1,
  paired = 2,
  monochrome = 4,
  flipY = 8
export const graphicLimit = 32
export const graphicBudget = 3600
// Pen strings carry the line width (in two-millimetre steps), followed by
// pairs of six-bit coordinates in the local bounding box of the stroke.
export const penWidth = (data: string) => 2 * (alphabet.indexOf(data[0]) + 1)
export const cleanCaption = (s: string) =>
  s
    .slice(0, 96)
    .replace(/[^0-9a-zа-яё .,!?:_+№#@%*()=~·/'–—-]/giu, '')
    .slice(0, 28)

// A compact transport record keeps a full workshop of ten cars within the
// existing peer join limit. Positions are thousandths from the panel centre
// (positive right/up as viewed from outside), dimensions in millimetres.
export type GraphicRecord = [
  panel: Panel,
  art: string,
  x: number,
  y: number,
  width: number,
  height: number,
  angle: number,
  color: string,
  accent: string,
  opacity: number,
  flags: number,
  data?: string,
]
export interface Graphic {
  panel: Panel
  art: string
  x: number
  y: number
  w: number
  h: number
  angle: number
  color: string
  accent: string
  opacity: number
  flags: number
  data: string
}
export const readGraphic = ([
  panel,
  art,
  x,
  y,
  w,
  h,
  angle,
  color,
  accent,
  opacity,
  flags,
  data = '',
]: GraphicRecord): Graphic => ({ panel, art, x, y, w, h, angle, color, accent, opacity, flags, data })
export const graphicRecord = (g: Graphic): GraphicRecord => {
  const r: GraphicRecord = [
    g.panel,
    g.art,
    g.x,
    g.y,
    g.w,
    g.h,
    g.angle,
    g.color,
    g.accent,
    g.opacity,
    g.flags,
  ]
  if (g.data) r.push(g.data)
  return r
}
export function baseGraphic(panel: Panel, art: string): Graphic {
  return {
    panel,
    art,
    x: 0,
    y: 0,
    w: 960,
    h: 260,
    angle: 0,
    color: '#f3f6ff',
    accent: '#26e3cc',
    opacity: 100,
    flags: 0,
    data: '',
  }
}
export function onPanel(g: Graphic, p: Panel) {
  return g.panel === p || (!!(g.flags & paired) && twin[g.panel] === p)
}
// A paired print keeps lettering upright on both sides and follows the
// same physical point of the car. The separate mirror button flips its ink.
export const screenX = (g: Graphic, p: Panel) => (g.panel === p ? g.x : -g.x)
const between = (v: unknown, lo: number, hi: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
const hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v)
const validPrint = (v: unknown): v is GraphicRecord => {
  if (!Array.isArray(v) || (v.length !== 11 && v.length !== 12)) return false
  const [panel, art, x, y, w, h, turn, c, a, alpha, flags, data] = v
  if (
    typeof panel !== 'string' ||
    !panelKeys.includes(panel as Panel) ||
    typeof art !== 'string' ||
    !between(x, -500, 500) ||
    !between(y, -500, 500) ||
    !between(w, 10, 7200) ||
    !between(h, 10, 7200) ||
    !between(turn, -180, 180) ||
    !hex(c) ||
    !hex(a) ||
    !between(alpha, 1, 100) ||
    !between(flags, 0, 15) ||
    (flags & paired && !twin[panel as Panel])
  )
    return false
  if (art === 'img') return !!readPrintImage(data)
  if (art === 'pen')
    return (
      typeof data === 'string' &&
      data.length >= 5 &&
      data.length <= 257 &&
      data.length % 2 === 1 &&
      /^[A-Za-z0-9_-]+$/.test(data)
    )
  if (!/^[vstwf](0|[1-9]\d?)$/.test(art)) return false
  const n = Number(art.slice(1))
  if (art[0] === 'w')
    return (
      n < typefaces.length &&
      typeof data === 'string' &&
      data.length <= 28 &&
      !!data.trim() &&
      cleanCaption(data) === data
    )
  if (v.length !== 11) return false
  if (art[0] === 's') return n > 0 && n < stickerCount
  if (art[0] === 'f') return n > 0 && n <= 11
  if (art[0] === 'v') return n < vinylMotifs.length
  return n < templates.length
}
export function readGraphics(raw: unknown): GraphicRecord[] {
  if (!Array.isArray(raw)) return []
  const out: GraphicRecord[] = []
  let size = 1
  for (const entry of raw.slice(0, graphicLimit)) {
    if (!validPrint(entry)) continue
    // Only serialize the checked scalar tuple, never an arbitrary object.
    const normalized = graphicRecord(readGraphic(entry))
    size += 1 + JSON.stringify(normalized).length
    if (size > graphicBudget) break
    out.push(normalized)
  }
  return out
}
