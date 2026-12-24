import { models, type Build } from './catalog'
export type NeonPreset = { name: string; color: string; secondary?: string; mode?: 'pulse' | 'cycle' }

// Append-only IDs; the original ice, rose and lime remain exactly where saved profiles expect them.
export const neonPresets: readonly NeonPreset[] = [
  { name: 'Нет', color: '#000000' },
  { name: 'Лёд', color: '#00c9ff' },
  { name: 'Роза', color: '#ff0a75' },
  { name: 'Лайм', color: '#6eff08' },
  { name: 'Ультрафиолет', color: '#9a42ff' },
  { name: 'Лазурит', color: '#365dff' },
  { name: 'Огонь', color: '#ff451a' },
  { name: 'Янтарь', color: '#ffb72c' },
  { name: 'Белый лёд', color: '#d9f4ff' },
  { name: 'Мята', color: '#21ffba' },
  { name: 'Малиновый', color: '#db25e4' },
  { name: 'Алый', color: '#ff2339' },
  { name: 'Золото', color: '#ffe46a' },
  { name: 'Дымчатый', color: '#8b9ed6' },
  { name: 'Пульс · лиловый', color: '#a34eff', mode: 'pulse' },
  { name: 'Пульс · бирюза', color: '#00e6ca', mode: 'pulse' },
  { name: 'Перелив · закат', color: '#ff7829', secondary: '#f124bc', mode: 'cycle' },
  { name: 'Перелив · полярный', color: '#16ebc5', secondary: '#8e53ff', mode: 'cycle' },
  { name: 'Перелив · кибер', color: '#46a0ff', secondary: '#fef060', mode: 'cycle' },
]

const rgb = (s: string): [number, number, number] => {
  const n = Number.parseInt(s.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const neonColors = neonPresets.map(
  ({ color, secondary }) => [rgb(color), secondary ? rgb(secondary) : undefined] as const,
)

/** Smooth fades only; no strobes. Static profiles retain stable light in all graphic tiers. */
export function neonLight(id: number, seconds: number, out: { x: number; y: number; z: number }) {
  const preset = neonPresets[id] ?? neonPresets[0]
  const [a, b] = neonColors[id] ?? neonColors[0]
  const phase = Number.isFinite(seconds) ? seconds : 0
  const fade = preset.mode === 'pulse' ? 0.73 + 0.27 * Math.cos((phase * Math.PI) / 2.8) : 1
  const blend = preset.mode === 'cycle' ? 0.5 - 0.5 * Math.cos((phase * Math.PI) / 4.0) : 0
  out.x = fade * (a[0] + ((b?.[0] ?? a[0]) - a[0]) * blend)
  out.y = fade * (a[1] + ((b?.[1] ?? a[1]) - a[1]) * blend)
  out.z = fade * (a[2] + ((b?.[2] ?? a[2]) - a[2]) * blend)
  return out
}

export const options = {
  finish: ['Покрытие', 'Металлик', 'Сатин', 'Глянец'],
  vinyl: [
    'Винил',
    'Нет',
    'Контраст',
    'Свет',
    'Ралли',
    'Спринт',
    'Разлом',
    'Шахматы',
    'Кибер',
    'Пламя',
    'Северное сияние',
    'Туринг',
    'Орбита',
  ],
  sticker: [
    'Наклейка',
    'Нет',
    'Мастерская',
    'Лиора 07',
    'Закат',
    'After Hours',
    'Redline',
    'Liora Drift',
    'Neon Crew',
    'Midnight Circuit',
    'Night Run',
    'Harbour Works',
    'Ghost Run',
    'Touge Club',
    'Boost Lab',
    'Vega Racing',
    'Nocturne',
  ],
  neon: ['Неон', ...neonPresets.map((preset) => preset.name)],
  tint: ['Тонировка', 'Лёгкая', 'Средняя', 'Тёмная'],
  roof: ['Крыша', 'Кузов', 'Акцент'],
  hood: ['Капот', 'Базовый', 'Контраст', 'Жабры'],
  wing: ['Спойлер', 'Нет', 'Sprint', 'Circuit'],
  front: ['Передний бампер', 'Сток', 'Blade', 'Vector'],
  rear: ['Задний бампер', 'Сток', 'Blade', 'Vortex'],
  skirts: ['Пороги', 'Сток', 'Low', 'Aero'],
  body: ['Арки', 'Сток', 'Расширенные'],
  rims: ['Диски', 'Vector', 'Gold', 'Graphite'],
  compound: ['Профиль шин', 'Sport', 'Низкий', 'Touring'],
  height: ['Посадка кузова', 'Сток', '−27 мм', '−54 мм'],
}
export type Feature = keyof typeof options
export const features = Object.keys(options) as Feature[]
export const appearance: (Feature | 'paint' | 'accent' | 'plate')[] = [
  'paint',
  'accent',
  'plate',
  ...features,
]
export const prices: Record<(typeof appearance)[number], number> = {
  plate: 0,
  paint: 350,
  accent: 150,
  finish: 450,
  vinyl: 250,
  sticker: 120,
  neon: 350,
  tint: 160,
  roof: 200,
  hood: 420,
  wing: 600,
  front: 450,
  rear: 450,
  skirts: 320,
  body: 600,
  rims: 750,
  compound: 480,
  height: 250,
}
export function variants(id: number, k: Feature) {
  const shape = models[id].shape
  if (k === 'wing' && shape === 'suv') return 2
  if (k === 'height' && (shape === 'sport' || shape === 'gt')) return 2
  if (k === 'front' && shape === 'hatch') return 2
  return options[k].length - 1
}
export function fitGear(b: Build, index: number, step: number) {
  const gears = models[b.id].gears
  if (!Number.isInteger(index) || index < 0 || index >= gears.length || !(step === 1 || step === -1))
    return false
  const target = +(b.gearing[index] + 0.02 * step).toFixed(2)
  const ratio = target * gears[index]
  if (target < 0.9 || target > 1.1) return false
  if (index > 0 && gears[index - 1] * b.gearing[index - 1] <= ratio + 0.01) return false
  if (index + 1 < gears.length && gears[index + 1] * b.gearing[index + 1] >= ratio - 0.01) return false
  b.gearing[index] = target
  return true
}
