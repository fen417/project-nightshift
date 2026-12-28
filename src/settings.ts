import { namedGraphics, validRecipe } from './graphicsProfile'
import type { Assist } from '../shared/physics'
export const bindings = {
  gas: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  hand: 'Space',
  shiftUp: 'KeyX',
  shiftDown: 'KeyZ',
  reset: 'KeyR',
  camera: 'KeyC',
  look: 'KeyQ',
  map: 'KeyM',
  use: 'KeyE',
  track: 'KeyN',
  photo: 'KeyP',
  phone: 'KeyT',
  nitro: 'ShiftLeft',
}
export type Key = keyof typeof bindings
export const names: Record<Key, string> = {
  gas: 'Газ',
  brake: 'Тормоз / назад',
  left: 'Влево',
  right: 'Вправо',
  hand: 'Ручник',
  shiftUp: 'Драг · передача вверх',
  shiftDown: 'Драг · передача вниз',
  reset: 'На трассу',
  camera: 'Камера',
  look: 'Оглянуться',
  map: 'Карта города',
  use: 'Действие в городе',
  track: 'Следующий трек',
  photo: 'Фоторежим',
  phone: 'Сообщения Мики',
  nitro: 'Нитро',
}
export const defaults = {
  quality: 2,
  customActive: false,
  customSaved: false,
  customRecipe: namedGraphics(2),
  resolution: 0,
  renderPercent: 100,
  mode: 'Balanced' as Assist,
  difficulty: 1,
  weather: 5,
  sensitivity: 0.95,
  dead: 0.13,
  fov: 65,
  cabinFov: 70,
  hoodFov: 64,
  bumperFov: 69,
  follow: 8.6,
  chaseHeight: 0,
  seatDepth: 0,
  seatHeight: 0,
  hoodHeight: 0,
  bumperHeight: 0,
  offset: 0,
  music: 0.35,
  shuffleTracks: true,
  districtMusic: false,
  radioText: true,
  engine: 0.46,
  world: 0.4,
  police: 0.61,
  ui: 0.4,
  guide: true,
  adaptive: true,
  windscreen: true,
  contactShade: true,
  wetReflection: true,
  carShadows: true,
  keys: { ...bindings },
  stats: false,
}
export type Settings = typeof defaults
export function read<T>(name: string, initial: T): T {
  try {
    const data: unknown = JSON.parse(localStorage.getItem('nightshift.' + name) || '{}')
    const copy = structuredClone(initial)
    if (data && typeof data === 'object' && !Array.isArray(data) && copy && typeof copy === 'object') {
      for (const k of Object.keys(copy) as (keyof T)[]) {
        const value = (data as T)[k]
        if (typeof value === typeof copy[k] && value !== null) Reflect.set(copy, k, value)
      }
    }
    return copy
  } catch {
    return structuredClone(initial)
  }
}
export function write(name: string, value: unknown) {
  try {
    localStorage.setItem('nightshift.' + name, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
const range: Record<
  Exclude<
    keyof Settings,
    | 'keys'
    | 'customActive'
    | 'customSaved'
    | 'customRecipe'
    | 'mode'
    | 'guide'
    | 'adaptive'
    | 'stats'
    | 'windscreen'
    | 'districtMusic'
    | 'shuffleTracks'
    | 'radioText'
    | 'contactShade'
    | 'wetReflection'
    | 'carShadows'
  >,
  [number, number]
> = {
  quality: [0, 3],
  difficulty: [0, 2],
  resolution: [0, 8],
  renderPercent: [50, 150],
  weather: [0, 5],
  sensitivity: [0.3, 1.4],
  dead: [0, 0.4],
  fov: [48, 85],
  cabinFov: [55, 88],
  hoodFov: [48, 88],
  bumperFov: [48, 90],
  follow: [5, 16],
  chaseHeight: [-0.45, 0.8],
  seatDepth: [-0.075, 0.1],
  seatHeight: [-0.045, 0.05],
  hoodHeight: [-0.07, 0.16],
  bumperHeight: [-0.16, 0.34],
  offset: [-1, 2],
  music: [0, 1],
  engine: [0, 1],
  world: [0, 1],
  police: [0, 1],
  ui: [0, 1],
}
export function restoreSettings(data: Settings) {
  const s = structuredClone(defaults)
  for (const k of Object.keys(range) as (keyof typeof range)[]) {
    const [lo, hi] = range[k]
    if (Number.isFinite(data[k]) && data[k] >= lo && data[k] <= hi)
      s[k] =
        k === 'difficulty' || k === 'quality' || k === 'weather' || k === 'resolution'
          ? Math.round(data[k])
          : data[k]
  }
  if (['Arcade', 'Balanced', 'Simulation'].includes(data.mode)) s.mode = data.mode
  for (const k of [
    'adaptive',
    'stats',
    'guide',
    'windscreen',
    'districtMusic',
    'shuffleTracks',
    'radioText',
    'contactShade',
    'wetReflection',
    'carShadows',
  ] as const)
    if (typeof data[k] === 'boolean') s[k] = data[k]
  s.customSaved = data.customSaved === true || data.customActive === true
  s.customRecipe = validRecipe(data.customRecipe, s.quality)
  s.customActive = data.customActive === true
  if (s.customActive) s.quality = s.customRecipe.base
  // Legacy 0.18 profiles with disabled effects retain their actual appearance and become editable.
  if (
    !s.customActive &&
    ((s.quality >= 2 && (!s.contactShade || !s.wetReflection)) || (s.quality >= 1 && !s.carShadows))
  ) {
    s.customRecipe = namedGraphics(s.quality)
    s.customRecipe.temporal = 0
    s.customRecipe.ao &&= s.contactShade
    s.customRecipe.ssr &&= s.wetReflection
    // Old non-custom settings had the same implicit MSAA fallback when
    // SSAO and SSR were both disabled on High or Ultra.
    if (s.quality >= 2 && !s.customRecipe.ao && !s.customRecipe.ssr)
      s.customRecipe.msaa = s.quality - 1
    if (!s.carShadows) s.customRecipe.shadow = 0
    s.customSaved = true
    s.customActive = true
  }
  const chosen = new Set<string>()
  for (const k of Object.keys(bindings) as Key[]) {
    const value = data.keys?.[k]
    if (
      typeof value === 'string' &&
      /^[a-zA-Z][a-zA-Z0-9]{0,27}$/.test(value) &&
      value !== 'Escape' &&
      !chosen.has(value)
    ) {
      s.keys[k] = value
      chosen.add(value)
    }
  }
  // Add new commands without taking an existing player's binding.
  const occupied = new Set(
    Object.entries(s.keys)
      .filter(([key]) => key !== 'track' && key !== 'photo' && key !== 'phone' && key !== 'nitro')
      .map(([, v]) => v),
  )
  for (const key of ['track', 'photo', 'phone', 'nitro'] as const) {
    if (occupied.has(s.keys[key])) {
      s.keys[key] = [bindings[key], 'KeyB', 'KeyT', 'KeyO', 'KeyU', ...Object.values(bindings)].find(
        (k) => !occupied.has(k),
      )!
    }
    occupied.add(s.keys[key])
  }
  if (new Set(Object.values(s.keys)).size !== Object.keys(bindings).length) s.keys = { ...bindings }
  return s
}
export const settings = restoreSettings(read('settings', defaults))
