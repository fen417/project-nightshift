import {
  models,
  plateText,
  stock,
  tune,
  type Build,
  type VinylLayer,
  type VinylPlacement,
  type VinylSurface,
  type Upgrade,
} from './catalog'
import { appearance, features, options, prices, variants, type Feature } from './customization'
import { automaticShiftSeconds } from './vehicle/transmission'
import { splitTorque } from './vehicle/chassis'
import { vinylMotifs } from './vinylShapes'
import profiles from './bodyProfiles.json'
import {
  baseGraphic,
  flipX,
  graphicLimit,
  graphicRecord,
  paired,
  readGraphic,
  readGraphics,
  type Graphic,
} from './graphics'
import { printSpaces, projectX, projectY } from './printSpace'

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
  typeof v === 'number' && Number.isFinite(v)
    ? Math.round(Math.max(lo, Math.min(hi, v)) * 1000) / 1000
    : fallback
export const effectivePlacement = (l: VinylLayer): VinylPlacement =>
  l.placement ?? {
    u: l.slide * 0.08,
    v: l.rise * 0.16,
    scale: 0.72 + 0.22 * l.size,
    angle: l.angle * 10,
  }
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
  const l = (motif: number, color: string, slide: number, rise: number, size = 3, angle = 0): VinylLayer => ({
    motif,
    color,
    slide,
    rise,
    size,
    angle,
  })
  const a = b.accent
  switch (b.vinyl) {
    case 4:
      return [l(4, a, 0, 0), l(4, '#e8eaf0', 0, -1, 2)]
    case 5:
      return [l(6, a, 1, 0), l(3, '#ccd6e8', -3, 0, 2, 1)]
    case 6:
      return [l(5, '#e2e7ee', 0, 0), l(1, a, -4, 0, 1)]
    case 7:
      return [l(7, a, 0, 0), l(7, '#35f2db', 0, 1, 2)]
    case 8:
      return [l(8, '#ff582e', 1, 0), l(8, a, -2, 0, 2)]
    case 9:
      return [l(9, '#37dacd', 0, 0), l(9, '#ad70ff', -2, 1, 3)]
    case 10:
      return [l(4, a, 0, -1), l(2, '#f6cb58', 2, 1, 1), l(2, '#f6cb58', -3, 1, 1)]
    case 11:
      return [l(13, '#dbe5f0', -1, 0), l(11, a, 3, 0, 1)]
    default:
      return []
  }
}
/** Turn a selected ready vinyl into independently editable body-conforming
 * layers without adding any new network fields or changing saved preset IDs.
 * 4–11 already consist of these same cut-vinyl pieces; retain their legacy
 * geometry until a user moves one. The first three factory decals have baked
 * UV geometry: offer corresponding resizable vector designs instead.
 */
export function editablePreset(b: Build): VinylLayer[] {
  const l = (
    motif: number,
    color: string,
    surface: VinylSurface,
    u: number,
    v: number,
    scale: number,
    angle = 0,
  ): VinylLayer => ({
    motif,
    color,
    slide: 0,
    rise: 0,
    size: 1,
    angle: 0,
    surface,
    placement: { u, v, scale, angle },
  })
  const a = b.accent
  if ((b.id === 0 || b.id === 3 || b.id === 5 || b.id === 6) && (b.vinyl === 1 || b.vinyl === 2)) {
    // Preserve each car's own pair of ribbons and handedness when the
    // two door skins become individually editable.
    const ink = b.vinyl === 2 ? '#e8f6ff' : a
    const right =
      b.id === 3 ? l(47, ink, 'right', 0, 0.049, 1.88)
        : b.id === 6 ? l(46, ink, 'right', 0.135, -0.026, 1.8)
          : b.id === 5 ? l(45, ink, 'right', -0.005, 0.217, 1.96)
            : l(44, ink, 'right', -0.368, 0.059, 2.3)
    return [right, { ...right, surface: 'left', mirror: true }]
  }
  switch (b.vinyl) {
    case 1:
      return [l(2, a, 'both', -0.1, 0, 1.5)]
    case 2:
      return [l(2, a, 'both', -0.1, 0, 1.5), l(16, '#e8f6ff', 'both', -0.1, 0.16, 1.3)]
    case 3:
      return [
        l(4, a, 'both', 0, -0.42, 2.3),
        l(4, a, 'hood', 0, 0, 1.25, 90),
        l(4, a, 'roof', 0, 0, 1.25, 90),
        l(4, a, 'rear', 0, 0.1, 0.8, 90),
      ]
    default:
      return presetFilms(b)
  }
}
export const canEditPreset = (b: Build) =>
  b.vinyl > 0 && editablePreset(b).length + (b.layers?.length ?? 0) <= MAX_VINYL_LAYERS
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
            ...(vinylSurfaces.includes(row.surface as VinylSurface)
              ? { surface: row.surface as VinylSurface }
              : {}),
            ...(obj(row.placement)
              ? {
                  placement: {
                    u: decimal(row.placement.u, -1, 1, 0),
                    v: decimal(row.placement.v, -1, 1, 0),
                    scale: decimal(row.placement.scale, 0.15, 2.3, 0.94),
                    angle: decimal(row.placement.angle, -180, 180, 0),
                  },
                }
              : {}),
            ...(field(row.decal, 1, options.sticker.length - 2, 0) ? { decal: row.decal as number } : {}),
            ...(row.mirror === true ? { mirror: true } : {}),
          },
        ],
  )
}
export function setStudio(b: Build, data: { aero?: unknown; layers?: unknown; graphics?: unknown }) {
  const aero = field(data.aero, 0, aeroKits.length - 1, 0),
    graphics = readGraphics(data.graphics),
    layers = graphics.length ? [] : readLayers(data.layers)
  if (aero) b.aero = aero
  else delete b.aero
  if (layers.length) b.layers = layers
  else delete b.layers
  if (graphics.length) b.graphics = graphics.slice(0, graphicLimit - factoryPrints(b).length)
  else delete b.graphics
}
export type Design = Pick<Build, Feature | 'plate' | 'paint' | 'accent' | 'aero' | 'layers' | 'graphics'>
export type DesignBook = Partial<Record<number, (Design | null)[]>>
export function snapshot(b: Build): Design {
  const d = Object.fromEntries(appearance.map((k) => [k, b[k]])) as unknown as Design
  if (b.aero) d.aero = b.aero
  if (b.layers?.length) d.layers = readLayers(b.layers)
  if (b.graphics?.length) d.graphics = readGraphics(b.graphics)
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
  // A saved print can be claimed only once. A conversion, deletion or move
  // in the drawing order is free; a duplicate is a new print.
  const remaining = artwork(a).map(graphicKey)
  for (const item of factoryPrints(b)) {
    const i = remaining.indexOf(graphicKey(item))
    if (i >= 0) remaining.splice(i, 1)
  }
  let prints = 0
  for (const item of [
    ...(b.layers ?? []).map((l) => legacyGraphic(b, l)),
    ...(b.graphics ?? []).map(readGraphic),
  ]) {
    const i = remaining.indexOf(graphicKey(item))
    if (i < 0) prints += printPrice(item.art)
    else remaining.splice(i, 1)
  }
  return (
    appearance.reduce(
      (n, k) => n + (a[k] === b[k] || ((k === 'vinyl' || k === 'sticker') && !b[k]) ? 0 : prices[k]),
      0,
    ) +
    ((a.aero ?? 0) !== (b.aero ?? 0) ? aeroKits[b.aero ?? 0].price : 0) +
    prints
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

// Bridge pre-0.63 saves without rewriting them on inspection. Factory panels
// keep their original baked geometry until the player changes that particular
// design. All movable legacy pieces share the new coordinate system on edit.
function legacyGraphic(b: Build, l: VinylLayer): Graphic {
  const surface = l.surface ?? 'both',
    panel = surface === 'both' ? 'left' : surface
  const chart = printSpaces[b.id][panel],
    p = profiles[models[b.id].shape]
  const place = effectivePlacement(l),
    side = chart.uz !== 0,
    rear = panel === 'rear',
    hood = panel === 'hood'
  const old = !l.surface && !l.placement && !l.decal && !l.mirror
  const base = baseGraphic(panel, l.decal ? 's' + l.decal : 'v' + l.motif)
  const lo = hood ? p.screen + 0.04 : p.sail + 0.03,
    hi = hood ? p.front_end - 0.12 : p.crown - 0.03
  const x = side ? 0 : place.u * (hood || rear ? 0.78 : p.roof_width * 0.92)
  const y = side
    ? p.clearance + 0.48 * (p.belt - p.clearance) + (old ? l.rise * 0.052 : place.v * 0.325)
    : (p.clearance + p.boot) * 0.5 + place.v * (p.boot - p.clearance) * 0.46
  const z = side
    ? old
      ? l.slide * 0.14
      : place.u * 1.75
    : (lo + hi) * 0.5 + place.v * Math.max(0.12, (hi - lo) * 0.49)
  const center = (n: number) => Math.max(-500, Math.min(500, Math.round(n * 1000)))
  const reverse = old && panel === 'left'
  return {
    ...base,
    x: center(projectX(chart, x, z)),
    y: center(projectY(chart, y, z)),
    w: Math.round((side ? 1180 : rear ? 980 : 1140) * place.scale),
    h: Math.round(
      (side ? (l.decal ? 400 : 230) : rear ? (l.decal ? 340 : 230) : l.decal ? 500 : 490) * place.scale,
    ),
    // Legacy hood graphics used the nose-up view of the roof.
    angle: hood
      ? ((360 - Math.round(place.angle)) % 360) - 180
      : Math.round(place.angle) * (reverse ? 1 : -1),
    color: l.color.toLowerCase(),
    flags: (surface === 'both' ? paired : 0) | (!!l.mirror !== reverse ? flipX : 0),
  }
}
export const printPrice = (art: string) =>
  art.startsWith('s') ? prices.sticker : /^[tf]/.test(art) ? prices.vinyl : 180
const graphicKey = (item: Graphic) => JSON.stringify(graphicRecord(item))
function factoryPrints(b: Build) {
  const parts = editablePreset(b).map((l) => legacyGraphic(b, l))
  if (b.sticker) {
    const g = baseGraphic('left', 's' + b.sticker),
      p = printSpaces[b.id].left
    parts.push({
      ...g,
      x: Math.round(projectX(p, 0, 0) * 1000),
      y: Math.round(projectY(p, 0.5145, 0) * 1000),
      w: 814,
      h: 291,
      flags: paired,
    })
  }
  return parts
}
export function artwork(b: Build): Graphic[] {
  return [
    ...factoryPrints(b),
    ...(b.layers ?? []).map((l) => legacyGraphic(b, l)),
    ...(b.graphics ?? []).map(readGraphic),
  ]
}
export function setArtwork(b: Build, all: Graphic[]) {
  if (all.length > graphicLimit) return false
  const baked = factoryPrints(b)
  const retained = baked.every((p, i) => all[i] && graphicKey(p) === graphicKey(all[i]))
  const records = all.slice(retained ? baked.length : 0).map(graphicRecord)
  if (readGraphics(records).length !== records.length) return false
  if (!retained) b.vinyl = b.sticker = 0
  delete b.layers
  if (records.length) b.graphics = records
  else delete b.graphics
  return true
}
