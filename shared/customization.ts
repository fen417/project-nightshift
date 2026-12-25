import { models, type Build } from './catalog'
export type NeonPreset = {
  name: string
  color: string
  secondary?: string
  tertiary?: string
  mode?: 'pulse' | 'cycle' | 'spectrum'
  fixture?: 'tube' | 'blade' | 'opal'
}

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
  // 0.33: warm, cool, pastel and saturated kits, with three actual diffuser profiles.
  { name: 'Кобальт', color: '#1437ff', fixture: 'blade' },
  { name: 'Электрик', color: '#197dff', fixture: 'blade' },
  { name: 'Арктика', color: '#64ddff', fixture: 'opal' },
  { name: 'Изумруд', color: '#05e64a', fixture: 'blade' },
  { name: 'Нефрит', color: '#00a98b', fixture: 'tube' },
  { name: 'Лимон', color: '#c9ff15', fixture: 'blade' },
  { name: 'Персик', color: '#ffad72', fixture: 'opal' },
  { name: 'Медный', color: '#ee672b', fixture: 'tube' },
  { name: 'Коралл', color: '#ff6c65', fixture: 'opal' },
  { name: 'Пурпур', color: '#e600d4', fixture: 'blade' },
  { name: 'Лаванда', color: '#ba9dff', fixture: 'opal' },
  { name: 'Сакура', color: '#ff8ac8', fixture: 'opal' },
  { name: 'Кремовый', color: '#ffe8bf', fixture: 'opal' },
  { name: 'Холодный белый', color: '#f5f5ff', fixture: 'blade' },
  { name: 'Пульс · янтарь', color: '#ffad24', mode: 'pulse', fixture: 'tube' },
  { name: 'Пульс · кобальт', color: '#345aff', mode: 'pulse', fixture: 'blade' },
  { name: 'Перелив · синтвейв', color: '#ff23ad', secondary: '#5530ff', mode: 'cycle', fixture: 'blade' },
  { name: 'Перелив · вулкан', color: '#ff2344', secondary: '#ffd347', mode: 'cycle', fixture: 'tube' },
  { name: 'Перелив · лагуна', color: '#00ffdb', secondary: '#104fff', mode: 'cycle', fixture: 'opal' },
  { name: 'Перелив · вишня', color: '#ff235d', secondary: '#ea53ff', mode: 'cycle', fixture: 'tube' },
  { name: 'Спектр · Ночной город', color: '#227bff', secondary: '#8c32ff', tertiary: '#ff2699', mode: 'spectrum', fixture: 'blade' },
  { name: 'Спектр · Тропики', color: '#7dff06', secondary: '#14f7ce', tertiary: '#1497ff', mode: 'spectrum', fixture: 'opal' },
  { name: 'Спектр · Горизонт', color: '#fa387c', secondary: '#ff7b26', tertiary: '#ffd85d', mode: 'spectrum', fixture: 'tube' },
  { name: 'Спектр · Аврора', color: '#27ff9c', secondary: '#4b71ff', tertiary: '#c84eff', mode: 'spectrum', fixture: 'opal' },
]

const rgb = (s: string): [number, number, number] => {
  const n = Number.parseInt(s.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const neonColors = neonPresets.map(
  ({ color, secondary, tertiary }) => {
    const a = rgb(color)
    return [a, secondary ? rgb(secondary) : a, tertiary ? rgb(tertiary) : a] as const
  },
)

/** Smooth fades only; no strobes. Static profiles retain stable light in all graphic tiers. */
export function neonLight(id: number, seconds: number, out: { x: number; y: number; z: number }) {
  const preset = neonPresets[id] ?? neonPresets[0]
  const colors = neonColors[id] ?? neonColors[0]
  let [a, b] = colors
  const phase = Number.isFinite(seconds) ? seconds : 0
  const fade = preset.mode === 'pulse' ? 0.73 + 0.27 * Math.cos(((phase % 5.6) * Math.PI) / 2.8) : 1
  let blend = preset.mode === 'cycle' ? 0.5 - 0.5 * Math.cos(((phase % 8) * Math.PI) / 4.0) : 0
  if (preset.mode === 'spectrum') {
    // Four seconds per transition; cosine interpolation reaches all three
    // palette stops with zero velocity, including the wrap to the first.
    const segment = ((phase % 12 + 12) % 12) / 4
    const i = Math.floor(segment)
    a = colors[i]
    b = colors[(i + 1) % 3]
    blend = 0.5 - 0.5 * Math.cos(Math.PI * (segment - i))
  }
  out.x = fade * (a[0] + (b[0] - a[0]) * blend)
  out.y = fade * (a[1] + (b[1] - a[1]) * blend)
  out.z = fade * (a[2] + (b[2] - a[2]) * blend)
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
    'Kaido Works',
    'Kitsune Drift',
    'Hoshi Racing',
    'Shinkai Speed',
    'Iron Apex',
    'Delta 86',
    'Nightline 03',
    'Cobalt Motorsport',
    'Signal 404',
    'Copper Row',
    'Rain Circuit',
    'Rift Customs',
    'Onyx Performance',
    'East Dock 24',
    'Lumen Division',
    'Static Shock',
    'Peak Attack',
    'Afterlane GP',
    'Street Spec',
    'Phantom 99',
    '1С',
  ],
  neon: ['Неон', ...neonPresets.map((preset) => preset.name)],
  tint: ['Тонировка', 'Лёгкая', 'Средняя', 'Тёмная'],
  roof: ['Крыша', 'Кузов', 'Акцент'],
  hood: ['Капот', 'Базовый', 'Контраст', 'Жабры', 'Power Dome', 'Extractor', 'Twin Turbo', 'Side Vents', 'Carbon GT'],
  wing: ['Спойлер', 'Нет', 'Sprint', 'Circuit', 'Ducktail', 'Touring', 'Club Sport', 'Time Attack', 'Swan Lip', 'GT Twin'],
  front: ['Передний бампер', 'Сток', 'Blade', 'Vector', 'Street Lip', 'Apex', 'Track Splitter', 'Air Scoop', 'Time Attack', 'GT Valance'],
  rear: ['Задний бампер', 'Сток', 'Blade', 'Vortex', 'Street Lip', 'Apex', 'Track Diffuser', 'Air Scoop', 'Time Attack', 'GT Valance'],
  skirts: ['Пороги', 'Сток', 'Low', 'Aero', 'Street', 'Carbon Rail', 'Circuit', 'Sculpt', 'Track Fin', 'GT Skirt'],
  body: ['Арки', 'Сток', 'Расширенные', 'Rolled', 'Carbon', 'Wide Track', 'Rivet', 'Rally Wide'],
  rims: ['Диски', 'Vector', 'Gold', 'Graphite', 'Forged 5', 'Twin-6', 'Mesh 10', 'Aero Disc', 'Deep Dish', 'Rally 8', 'Turbine', 'Cross 4', 'Motorsport 12', 'Y-Split'],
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
  if (k === 'height' && (shape === 'sport' || shape === 'gt')) return 2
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
