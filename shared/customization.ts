import { models, type Build } from './catalog'
export const options = {
  finish: ['Покрытие', 'Металлик', 'Сатин', 'Глянец'],
  vinyl: ['Винил', 'Нет', 'Контраст', 'Свет', 'Ралли'],
  sticker: ['Наклейка', 'Нет', 'Мастерская', 'Лиора 07', 'Закат'],
  neon: ['Неон', 'Нет', 'Лёд', 'Роза', 'Лайм'],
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
