import { plateText, stock, tune, type Build, type VinylLayer, type VinylPlacement, type VinylSurface, type Upgrade } from './catalog'
import { appearance, features, options, prices, variants, type Feature } from './customization'
import { automaticShiftSeconds } from './vehicle/transmission'
import { splitTorque } from './vehicle/chassis'
import { vinylMotifs } from './vinylShapes'

export const coatings = [
  '#f0f2e6',
  '#22d9d5',
  '#ff612e',
  '#b6ee43',
  '#ab86ff',
  '#242536',
  '#ff5297',
  '#f1b24e',
  '#f74043',
  '#426fff',
  '#79c7ff',
  '#41f698',
  '#bfc6d3',
  '#8042c4',
  '#fff27a',
  '#22a388',
]
export const marks = vinylMotifs.map((motif) => motif.name)
export const markShapes = vinylMotifs.map((motif) => motif.polygons)
export const MAX_VINYL_LAYERS = 12
export const vinylSurfaces = ['both', 'left', 'right', 'hood', 'roof', 'rear'] as const
export const aeroKits = [
  { name: 'Без пакета', price: 0, reward: '', hint: '' },
  { name: 'Клубный', price: 650, reward: '', hint: 'Двухсекционный передний сплиттер' },
  { name: 'Неон', price: 950, reward: 'crew-mika', hint: 'Мика · передняя губа и парные клыки' },
  { name: 'Рельс', price: 890, reward: 'crew-yan', hint: 'Ян · широкие пороги с боковыми плавниками' },
  { name: 'Перевал', price: 730, reward: 'crew-ida', hint: 'Ида · раллийные брызговики с ремешками' },
  { name: 'Литейная', price: 1100, reward: 'crew-vega', hint: 'Вега · задний диффузор с пятью каналами' },
] as const
const field = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : fallback
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const color = (v: unknown, fallback: string) =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback
const decimal = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(lo, Math.min(hi, v)) * 1000) / 1000 : fallback
export const effectivePlacement = (l: VinylLayer): VinylPlacement => l.placement ?? ({
  u: l.slide * .08, v: l.rise * .16, scale: .72 + .22 * l.size, angle: l.angle * 10,
})
export const newLayer = (index: number): VinylLayer => {
  const l: VinylLayer = {
  motif: index % marks.length,
  color: coatings[index % coatings.length],
  slide: [-1, 1, 0, -3, 3, 0][index % 6],
  rise: [-1, 0, 1, 1, -1, 0][index % 6],
  size: 1,
  angle: 0,
  }
  return { ...l, surface: 'both', placement: effectivePlacement(l) }
}
// Shared projected preset recipes. Preserve old rendering and layer IDs.
export function presetFilms(b: Build): VinylLayer[] {
  const l = (motif: number, color: string, slide: number, rise: number, size = 3, angle = 0): VinylLayer =>
    ({ motif, color, slide, rise, size, angle })
  const a = b.accent
  switch (b.vinyl) {
    case 4: return [l(4, a, 0, 0), l(4, '#e8eaf0', 0, -1, 2)]
    case 5: return [l(6, a, 1, 0), l(3, '#ccd6e8', -3, 0, 2, 1)]
    case 6: return [l(5, '#e2e7ee', 0, 0), l(1, a, -4, 0, 1)]
    case 7: return [l(7, a, 0, 0), l(7, '#35f2db', 0, 1, 2)]
    case 8: return [l(8, '#ff582e', 1, 0), l(8, a, -2, 0, 2)]
    case 9: return [l(9, '#37dacd', 0, 0), l(9, '#ad70ff', -2, 1, 3)]
    case 10: return [l(4, a, 0, -1), l(2, '#f6cb58', 2, 1, 1), l(2, '#f6cb58', -3, 1, 1)]
    case 11: return [l(13, '#dbe5f0', -1, 0), l(11, a, 3, 0, 1)]
    default: return []
  }
}
/** Turn a selected ready vinyl into independently editable body-conforming
 * layers without adding any new network fields or changing saved preset IDs.
 * 4–11 already consist of these same cut-vinyl pieces; retain their legacy
 * geometry until a user moves one. The first three factory decals have baked
 * UV geometry: offer corresponding resizable vector designs instead.
 */
export function editablePreset(b: Build): VinylLayer[] {
  const l = (motif: number, color: string, surface: VinylSurface, u: number, v: number, scale: number, angle = 0): VinylLayer =>
    ({ motif, color, slide:0, rise:0, size:1, angle:0, surface, placement:{u,v,scale,angle} })
  const a = b.accent
  if ((b.id === 0 || b.id === 5) && (b.vinyl === 1 || b.vinyl === 2)) {
    // Preserve each coupe's own pair of ribbons and handedness when the
    // two door skins become individually editable.
    const ink = b.vinyl === 2 ? '#e8f6ff' : a
    const right = b.id === 5 ? l(45, ink, 'right', -0.005, 0.217, 1.96) : l(44, ink, 'right', -0.368, 0.059, 2.3)
    return [right, { ...right, surface: 'left', mirror: true }]
  }
  switch (b.vinyl) {
    case 1: return [l(2,a,'both',-.10,0,1.5)]
    case 2: return [l(2,a,'both',-.10,0,1.5), l(16,'#e8f6ff','both',-.10,.16,1.3)]
    case 3: return [l(4,a,'both',0,-.42,2.3), l(4,a,'hood',0,0,1.25,90), l(4,a,'roof',0,0,1.25,90), l(4,a,'rear',0,.1,.8,90)]
    default: return presetFilms(b)
  }
}
export const canEditPreset = (b: Build) => b.vinyl > 0 && editablePreset(b).length + (b.layers?.length ?? 0) <= MAX_VINYL_LAYERS
/** Atomic draft-only transfer; the installed car remains unchanged until Apply. */
export function unpackVinyl(b: Build) {
  const parts = editablePreset(b)
  if (!parts.length || parts.length + (b.layers?.length ?? 0) > MAX_VINYL_LAYERS) return false
  b.layers = readLayers([...parts, ...(b.layers ?? [])])
  b.vinyl = 0
  return true
}
export function readLayers(v: unknown): VinylLayer[] {
  if (!Array.isArray(v)) return []
  return v.slice(0, MAX_VINYL_LAYERS).flatMap((row) =>
    !obj(row)
      ? []
      : [
          {
            motif: field(row.motif, 0, marks.length - 1, 0),
            color: color(row.color, coatings[0]),
            slide: field(row.slide, -4, 4, 0),
            rise: field(row.rise, -2, 2, 0),
            size: field(row.size, 0, 3, 1),
            angle: field(row.angle, -3, 3, 0),
            ...(vinylSurfaces.includes(row.surface as VinylSurface) ? { surface: row.surface as VinylSurface } : {}),
            ...(obj(row.placement) ? { placement: {
              u: decimal(row.placement.u, -1, 1, 0),
              v: decimal(row.placement.v, -1, 1, 0),
              scale: decimal(row.placement.scale, .15, 2.3, .94),
              angle: decimal(row.placement.angle, -180, 180, 0),
            } } : {}),
            ...(field(row.decal, 1, options.sticker.length - 2, 0) ? { decal: row.decal as number } : {}),
            ...(row.mirror === true ? { mirror: true } : {}),
          },
        ],
  )
}
export function setStudio(b: Build, data: { aero?: unknown; layers?: unknown }) {
  const aero = field(data.aero, 0, aeroKits.length - 1, 0),
    layers = readLayers(data.layers)
  if (aero) b.aero = aero
  else delete b.aero
  if (layers.length) b.layers = layers
  else delete b.layers
}
export type Design = Pick<Build, Feature | 'plate' | 'paint' | 'accent' | 'aero' | 'layers'>
export type DesignBook = Partial<Record<number, (Design | null)[]>>
export function snapshot(b: Build): Design {
  const d = Object.fromEntries(appearance.map((k) => [k, b[k]])) as unknown as Design
  if (b.aero) d.aero = b.aero
  if (b.layers?.length) d.layers = readLayers(b.layers)
  return d
}
export function readDesignBook(v: unknown, cars: Build[]): DesignBook | undefined {
  if (!obj(v)) return
  const out: DesignBook = {}
  for (const c of cars) {
    const a = v[c.id]
    if (!Array.isArray(a)) continue
    const rows = a.slice(0, 3).map((s) => {
      if (!obj(s)) return null
      const b = stock(c.id)
      b.paint = color(s.paint, b.paint)
      b.accent = color(s.accent, b.accent)
      b.plate = plateText(s.plate)
      for (const k of features) b[k] = field(s[k], 0, variants(c.id, k) - 1, b[k])
      setStudio(b, s)
      return snapshot(b)
    })
    if (rows.some(Boolean)) out[c.id] = rows
  }
  return Object.keys(out).length ? out : undefined
}
export function applyDesign(b: Build, d: Design) {
  for (const k of appearance) Object.assign(b, { [k]: d[k] })
  setStudio(b, d)
}
export const hasStyleChange = (a: Build, b: Build) =>
  JSON.stringify(snapshot(a)) !== JSON.stringify(snapshot(b))
export function installCost(a: Build, b: Build) {
  const old = a.layers ?? [],
    next = b.layers ?? []
  // Charge per newly printed/edited layer, never for removal or a pure reorder.
  const remaining = old.map((layer) => JSON.stringify(layer))
  if (a.vinyl && !b.vinyl) remaining.push(...readLayers(editablePreset(a)).map(layer => JSON.stringify(layer)))
  let prints = 0
  for (const layer of next) {
    const i = remaining.indexOf(JSON.stringify(layer))
    if (i < 0) prints++
    else remaining.splice(i, 1)
  }
  return (
    appearance.reduce((n, k) => n + (a[k] === b[k] || (k === 'vinyl' && b.vinyl === 0) ? 0 : prices[k]), 0) +
    ((a.aero ?? 0) !== (b.aero ?? 0) ? aeroKits[b.aero ?? 0].price : 0) +
    180 * prints
  )
}
export function compareParts(b: Build, k: Upgrade) {
  if (!(k in b.mods) || b.mods[k] >= 3) return []
  const next = { ...b, mods: { ...b.mods, [k]: b.mods[k] + 1 } }
  const measure = (v: Build) => {
    const m = tune(v)
    // Probe the actual physics limited-slip transfer at saturated axle slip and equal nominal load.
    const f = m.drive === 'FWD',
      torque = 1000,
      base = splitTorque(m.drive, f, 0, 0, torque)
    const cap = (splitTorque(m.drive, f, v.mods.diff, 100, torque) / base - 1) * 100
    return [
      ['Мощность', 'л. с.', m.hp, 0],
      ['Момент', 'Н·м', m.nm, 0],
      ['Масса', 'кг', m.kg, 0],
      ['Предел передачи', 'км/ч', m.max, 1],
      ['Сцепление (сухо)', 'μ', m.grip, 3],
      ['Торможение', 'м/с²', m.brake, 1],
      ['Жёсткость', 'кН/м', m.spring, 1],
      ['Лимит перераспр. момента', '%', cap, 0],
      ['Переключение АКП', 'мс', automaticShiftSeconds(1, 2, v.mods.gearbox, m.shape) * 1000, 0],
    ] as const
  }
  const old = measure(b)
  return measure(next).flatMap(([name, unit, val, dec], i) =>
    Math.abs(val - old[i][2]) < 1e-6
      ? []
      : [{ name, unit, before: old[i][2].toFixed(dec), after: val.toFixed(dec) }],
  )
}
