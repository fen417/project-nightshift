// Original shop identities. The letterforms below are geometry in the existing city batch:
// no font loads, separate materials, HTML labels or glowing rectangles facing the camera.
import { offset, type Pose } from '../../../shared/roads'
import type { Front } from '../frontage'

export interface RetailParcel {
  id: string
  block: string
  row: number
  col: number
  side: 'north' | 'south' | 'west' | 'east'
  index: number
  front: Pose
  baseY: number
  width: number
  seed: number
  shop: boolean
  forecourt: number
}
export type Use =
  | 'coffee'
  | 'trattoria'
  | 'noodles'
  | 'bakery'
  | 'records'
  | 'books'
  | 'florist'
  | 'tailor'
  | 'lighting'
  | 'grocer'
export interface Tenant {
  use: Use
  word: string
  ink: number
  paint: number
  wood: number
  lamp: number
  backdrop: number
}
export const tenants: readonly Tenant[] = [
  {
    use: 'coffee',
    word: 'VELA',
    ink: 0x284741,
    paint: 0xc8bc96,
    wood: 0x826246,
    lamp: 0xf8cf94,
    backdrop: 0,
  },
  {
    use: 'trattoria',
    word: 'CANTO',
    ink: 0x623c3a,
    paint: 0xe8c899,
    wood: 0x714e37,
    lamp: 0xe9b26f,
    backdrop: 14,
  },
  {
    use: 'noodles',
    word: 'UME',
    ink: 0x543633,
    paint: 0xe6a382,
    wood: 0x73563b,
    lamp: 0xffbd80,
    backdrop: 6,
  },
  {
    use: 'bakery',
    word: 'MICA',
    ink: 0x795344,
    paint: 0xeee0b9,
    wood: 0x926d4a,
    lamp: 0xf6d799,
    backdrop: 4,
  },
  {
    use: 'records',
    word: 'SIDE B',
    ink: 0x323b4b,
    paint: 0xa5b9a8,
    wood: 0x605249,
    lamp: 0xbdd1c4,
    backdrop: 3,
  },
  {
    use: 'books',
    word: 'FOLIO',
    ink: 0x464d47,
    paint: 0xdbcea2,
    wood: 0x76604a,
    lamp: 0xf1d9ac,
    backdrop: 1,
  },
  {
    use: 'florist',
    word: 'RAIZ',
    ink: 0x3f574a,
    paint: 0xc3c69e,
    wood: 0x72614b,
    lamp: 0xe1d7aa,
    backdrop: 11,
  },
  {
    use: 'tailor',
    word: 'TRAMA',
    ink: 0x50434d,
    paint: 0xcebbc0,
    wood: 0x776857,
    lamp: 0xd8c5bb,
    backdrop: 7,
  },
  {
    use: 'lighting',
    word: 'HALO',
    ink: 0x3f4e53,
    paint: 0xc3cacf,
    wood: 0x726155,
    lamp: 0xe2ddcb,
    backdrop: 13,
  },
  {
    use: 'grocer',
    word: 'KIOSK',
    ink: 0x4b574c,
    paint: 0xe1d29b,
    wood: 0x80664e,
    lamp: 0xe5d99e,
    backdrop: 9,
  },
]
// One coffee counter may belong to a quiet independent bakery next door, not
// the twentieth outlet of a single chain. A few anchor names are curated by street.
const names: Record<Use, readonly string[]> = {
  coffee: ['VELA', 'ПАР', 'АРКА', 'ЛУЧ', 'KOPA', 'ДВОЕ', 'VOLTA', 'УТРО'],
  trattoria: ['CANTO', 'RIVA', 'PORTO', 'SERA', 'SOLE', 'PANE', 'BRERA'],
  noodles: ['UME', 'KAI', 'NORI', 'YUZU', 'MISO', 'BAMBU'],
  bakery: ['MICA', 'СЛОЙ', 'ХЛЕБ', 'СДОБА', 'КОЛОС', 'ПЕКАРЬ'],
  records: ['SIDE B', 'ИГЛА', 'BASS', 'RPM', 'FONO', 'ПЕТЛЯ'],
  books: ['FOLIO', 'ТОМ', 'ЛИСТ', 'ПОЛКА', 'КНИГИ', 'КНИГА'],
  florist: ['RAIZ', 'ЛИПА', 'VERDE', 'СТЕБЕЛЬ', 'ФЛОРА', 'ИРИС'],
  tailor: ['TRAMA', 'ШОВ', 'ФАСОН', 'МЕРА', 'ТКАНЬ', 'MODE'],
  lighting: ['HALO', 'LUX', 'СЕТЬ', 'ЛЮКС', 'ЛАМПА', 'LITO'],
  grocer: ['KIOSK', 'УГОЛ', 'РАЙОН', 'СОТКА', 'РЯД', 'САД'],
}
export interface Bay {
  parcel: RetailParcel
  front: Pose
  w: number
  slot: number
  key: number
  t: Tenant
  service: boolean
  shelter: boolean
}
export function retailBays(p: RetailParcel): Bay[] {
  if (!p.shop || p.width < 6.7) return []
  const span = p.width - 1.35
  const n = Math.max(1, Math.min(3, Math.round(span / 13.5)))
  const seed = p.seed,
    prime = p.row === 1 && p.col === 2 && p.side === 'north'
  const arts = p.row === 2 && p.col === 3
  const choose = prime ? [0, 1, 3, 2] : arts ? [5, 4, 2, 7, 6] : [0, 3, 4, 5, 1, 6, 8, 2, 7, 9]
  const side = ['north', 'south', 'east', 'west'].indexOf(p.side)
  const weights = Array.from({ length: n }, (_, i) => 0.91 + (((seed % 31) + i * 17) % 27) / 100)
  const total = weights.reduce((a, b) => a + b, 0)
  let left = -span / 2
  return weights.map((v, i) => {
    const width = (span * v) / total,
      cx = left + width / 2
    left += width
    const id =
      choose[
        (p.row * 7 + p.col * 3 + p.index * (arts ? 1 : 3) + side * 4 + i * (prime ? 1 : 3)) % choose.length
      ]
    const service = !prime && !arts && n > 1 && i === n - 1 && (p.index + side + p.row + p.col) % 3 === 0
    const shelter =
      !i &&
      p.index === 1 &&
      ((p.row === 0 && p.col === 1 && p.side === 'north') ||
        (p.row === 2 && p.col === 2 && p.side === 'south') ||
        (p.row === 0 && p.col === 3 && p.side === 'south'))
    const base = tenants[id],
      list = names[base.use],
      key = (seed % 65521) + 29 * i
    const keepName =
      i === 0 && p.index === 1 && p.side === 'north' && (prime || arts || (p.row === 0 && p.col === 1))
    const word = keepName ? base.word : list[Math.floor(((key * 0.61803398875) % 1) * list.length)]
    return {
      parcel: p,
      front: offset(p.front, cx, 0),
      w: width - 0.12,
      slot: i,
      key,
      t: { ...base, word },
      service,
      shelter,
    }
  })
}
// Each sequence is a polyline in a 4×6 signmaker's grid. Straight stems, diagonals
// and curved counters keep lettering legible without instancing a mesh per glyph.
const glyph: Readonly<Record<string, string>> = {
  A: '06 20 46;14 34',
  B: '06 00 30 41 42 33 03;33 44 45 36 06',
  C: '41 30 10 01 05 16 36 45',
  D: '06 00 20 41 45 26 06',
  E: '40 00 06 46;03 33',
  F: '06 00 40;03 33',
  H: '00 06;40 46;03 43',
  I: '00 40;20 26;06 46',
  K: '00 06;40 03 46',
  L: '00 06 46',
  M: '06 00 23 40 46',
  N: '06 00 46 40',
  O: '10 30 41 45 36 16 05 01 10',
  R: '06 00 30 41 42 33 03;23 46',
  S: '41 30 10 01 02 44 45 36 16 05',
  T: '00 40;20 26',
  U: '00 05 16 36 45 40',
  V: '00 26 40',
  Z: '00 40 06 46',
}
const alphabet: Record<string, string> = {
  ...glyph,
  '0':'10 30 41 45 36 16 05 01 10',
  '1':'02 20 26;06 46',
  '2':'01 10 30 41 42 05 06 46',
  '3':'00 40 23 33 44 45 36 06',
  '4':'36 30 04 44',
  '5':'40 00 03 33 44 45 36 06',
  '6':'40 10 01 05 16 36 45 44 33 03',
  '7':'00 40 16',
  '8':'10 30 41 42 33 13 02 01 10;13 04 05 16 36 45 44 33',
  '9':'43 13 02 01 10 30 41 45 36 06',
  G: '41 30 10 01 05 16 36 45 43 23',
  P: '06 00 30 41 42 33 03',
  X: '00 46;40 06',
  Y: '00 23 40;23 26',
  W: '00 16 23 36 40',
  А: glyph.A,
  В: glyph.B,
  Д: '06 16 20 40 46;06 46;05 07;45 47',
  Е: glyph.E,
  К: glyph.K,
  И: '00 06 40 46',
  Й: '00 06 40 46;10 21 30',
  Л: '06 20 40 46',
  М: glyph.M,
  Н: glyph.H,
  О: glyph.O,
  П: '06 00 40 46',
  Р: '06 00 30 41 42 33 03',
  С: glyph.C,
  Т: glyph.T,
  У: '00 23 40;23 06',
  Ф: '20 26;11 31 42 44 35 15 04 02 11',
  Х: '00 46;40 06',
  Ч: '00 02 13 43;40 46',
  Ш: '00 06 46 40;20 26',
  Ь: '00 06 36 45 44 33 03',
  Ю: '00 06;03 13;20 30 41 45 36 26 15 11 20',
  Я: '46 40 10 01 02 13 43;23 06',
  Б: '40 00 06 36 45 44 33 03',
  Г: '06 00 40',
}
const paths = Object.fromEntries(
  Object.entries(alphabet).map(([key, value]) => [
    key,
    value.split(';').map((path) => path.split(' ').map((v) => [Number(v[0]), Number(v[1])] as const)),
  ]),
)
export function signWriting(
  a: Front,
  name: string,
  cx: number,
  h: number,
  z: number,
  cap: number,
  col: number,
) {
  const step = cap * 0.9,
    width = name.length * step,
    line = cap * 0.072
  for (let i = 0; i < name.length; i++) {
    const X = cx - width * 0.5 + i * step + 0.1 * cap
    for (const path of paths[name[i]] ?? [])
      for (let j = 1; j < path.length; j++) {
        const x1 = X + (path[j - 1][0] * cap) / 6,
          y1 = h + cap * 0.5 - (path[j - 1][1] * cap) / 6
        const x2 = X + (path[j][0] * cap) / 6,
          y2 = h + cap * 0.5 - (path[j][1] * cap) / 6,
          len = Math.hypot(x2 - x1, y2 - y1)
        const dx = (line * (y2 - y1)) / len,
          dy = (line * (x1 - x2)) / len
        a.b.quad(
          a.at(x1 - dx, y1 - dy, z),
          a.at(x2 - dx, y2 - dy, z),
          a.at(x2 + dx, y2 + dy, z),
          a.at(x1 + dx, y1 + dy, z),
          col,
          2,
        )
      }
  }
}
