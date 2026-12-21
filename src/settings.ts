import type { Assist } from '../shared/physics'
export const bindings = {
  gas: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  hand: 'Space',
  reset: 'KeyR',
  camera: 'KeyC',
  look: 'KeyQ',
}
export type Key = keyof typeof bindings
export const names: Record<Key, string> = {
  gas: 'Газ',
  brake: 'Тормоз / назад',
  left: 'Влево',
  right: 'Вправо',
  hand: 'Ручник',
  reset: 'На трассу',
  camera: 'Камера',
  look: 'Оглянуться',
}
export const defaults = {
  quality: 2,
  mode: 'Balanced' as Assist,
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
  music: 0.23,
  engine: 0.46,
  world: 0.4,
  ui: 0.4,
  guide: true,
  adaptive: true,
  keys: { ...bindings },
  stats: false,
}
export type Settings = typeof defaults
export function read<T>(name: string, initial: T): T {
  try {
    return Object.assign({}, initial, JSON.parse(localStorage.getItem('nightshift.' + name) || '{}'))
  } catch {
    return initial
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
export const settings = read('settings', defaults)
