export interface Model {
  name: string
  shape: 'coupe' | 'fastback' | 'hatch' | 'gt' | 'sedan' | 'sport' | 'suv' | 'yarix' | 'volf' | 'verto' | 'kaddy'
  paint: string
  price: number
  rep: number
  kg: number
  hp: number
  nm: number
  max: number
  drive: 'RWD' | 'FWD' | 'AWD'
  grip: number
  brake: number
  spring: number
  drag: number
  gears: number[]
  cylinders: number
}
export const models: Model[] = [
  {
    name: 'Sora R',
    shape: 'coupe',
    paint: '#d7e5ef',
    price: 5200,
    rep: 0,
    kg: 1280,
    hp: 265,
    nm: 325,
    max: 235,
    drive: 'RWD',
    grip: 1.15,
    brake: 12,
    spring: 33,
    drag: 0.44,
    gears: [3.6, 2.3, 1.65, 1.26, 1, 0.83],
    cylinders: 6,
  },
  {
    name: 'Pico S',
    shape: 'hatch',
    paint: '#34d6ca',
    price: 5700,
    rep: 0,
    kg: 1050,
    hp: 228,
    nm: 269,
    max: 211,
    drive: 'FWD',
    grip: 1.21,
    brake: 12.2,
    spring: 28,
    drag: 0.42,
    gears: [3.72, 2.44, 1.72, 1.28, 0.99],
    cylinders: 4,
  },
  {
    name: 'Kestrel V8',
    shape: 'fastback',
    paint: '#ff6126',
    price: 12300,
    rep: 160,
    kg: 1640,
    hp: 398,
    nm: 531,
    max: 262,
    drive: 'RWD',
    grip: 1.09,
    brake: 11.8,
    spring: 40,
    drag: 0.51,
    gears: [3.25, 2.08, 1.45, 1.12, 0.91, 0.74],
    cylinders: 8,
  },
  {
    name: 'Oria LX',
    shape: 'sedan',
    paint: '#8fa3ff',
    price: 16100,
    rep: 240,
    kg: 1580,
    hp: 354,
    nm: 434,
    max: 251,
    drive: 'AWD',
    grip: 1.2,
    brake: 12.9,
    spring: 35,
    drag: 0.41,
    gears: [3.9, 2.51, 1.79, 1.36, 1.05, 0.86, 0.72],
    cylinders: 6,
  },
  {
    name: 'Terra X',
    shape: 'suv',
    paint: '#f1b44f',
    price: 17400,
    rep: 320,
    kg: 1980,
    hp: 448,
    nm: 591,
    max: 228,
    drive: 'AWD',
    grip: 1.11,
    brake: 11.6,
    spring: 41,
    drag: 0.68,
    gears: [3.92, 2.35, 1.62, 1.21, 0.96, 0.79],
    cylinders: 8,
  },
  {
    name: 'Velis GT',
    shape: 'gt',
    paint: '#a571ff',
    price: 24600,
    rep: 440,
    kg: 1380,
    hp: 416,
    nm: 496,
    max: 275,
    drive: 'RWD',
    grip: 1.28,
    brake: 14.1,
    spring: 39,
    drag: 0.39,
    gears: [3.54, 2.17, 1.62, 1.28, 0.97, 0.79],
    cylinders: 8,
  },
  {
    name: 'Ion Z10',
    shape: 'sport',
    paint: '#f42449',
    price: 37000,
    rep: 620,
    kg: 1420,
    hp: 590,
    nm: 670,
    max: 313,
    drive: 'AWD',
    grip: 1.32,
    brake: 15.2,
    spring: 44,
    drag: 0.36,
    gears: [3.33, 2.15, 1.54, 1.2, 0.98, 0.78, 0.66],
    cylinders: 10,
  },
  {
    name: 'Yarix SCP-10',
    shape: 'yarix',
    paint: '#e14c42',
    price: 1850,
    rep: 0,
    kg: 880,
    hp: 70,
    nm: 90,
    max: 155,
    drive: 'FWD',
    grip: 1.01,
    brake: 10.4,
    spring: 26,
    drag: 0.387,
    gears: [4.19, 2.47, 1.7, 1.31, 1.064],
    cylinders: 4,
  },
  {
    name: 'Volf Plus',
    shape: 'volf',
    paint: '#3e86bc',
    price: 3400,
    rep: 0,
    kg: 1295,
    hp: 102,
    nm: 148,
    max: 180,
    drive: 'FWD',
    grip: 1.08,
    brake: 11.1,
    spring: 30,
    drag: 0.429,
    gears: [4.02, 2.32, 1.57, 1.2, 0.966],
    cylinders: 4,
  },
  {
    name: 'Koralla Verto',
    shape: 'verto',
    paint: '#b6c5ba',
    price: 4150,
    rep: 0,
    kg: 1415,
    hp: 129,
    nm: 170,
    max: 195,
    drive: 'FWD',
    grip: 1.05,
    brake: 11.4,
    spring: 31,
    drag: 0.464,
    gears: [3.93, 2.43, 1.66, 1.22, 0.972],
    cylinders: 4,
  },
  {
    name: 'Volf Kaddy Maxi',
    shape: 'kaddy',
    paint: '#727879',
    price: 4850,
    rep: 0,
    kg: 1650,
    hp: 102,
    nm: 250,
    max: 168,
    drive: 'FWD',
    grip: 1.06,
    brake: 11.3,
    spring: 34,
    drag: 0.516,
    gears: [4.19, 2.53, 1.72, 1.29, 1.042, 0.848, 0.697],
    cylinders: 4,
  },
]
export const dimensions: Record<Model['shape'], [number, number]> = {
  coupe: [1, 1],
  hatch: [0.91, 0.872],
  sedan: [0.984, 1.046],
  fastback: [1.044, 1.084],
  gt: [1.025, 1.04],
  sport: [1.08, 1.007],
  suv: [1.04, 1.079],
  yarix: [0.86, 2.37 / 2.68],
  volf: [0.909, 2.578 / 2.68],
  verto: [0.915, 2.75 / 2.68],
  kaddy: [0.935, 3.006 / 2.68],
}

export function wheelRadius(shape: Model['shape']) {
  return shape === 'yarix' ? 0.292 : shape === 'volf' || shape === 'kaddy' ? 0.316 : shape === 'verto' ? 0.32 : 0.34
}
export function highRoof(shape: Model['shape']) {
  return shape === 'suv' || shape === 'hatch' || shape === 'yarix' || shape === 'volf' || shape === 'verto' || shape === 'kaddy'
}
export const parts = {
  engine: 'Мотор',
  turbo: 'Турбина',
  intake: 'Впуск',
  exhaust: 'Выпуск',
  gearbox: 'Коробка',
  springs: 'Подвеска',
  tires: 'Шины',
  brakes: 'Тормоза',
  diff: 'Самоблокирующийся дифференциал',
  weight: 'Облегчение',
}
export type Upgrade = keyof typeof parts
export type Wear = [number, number, number, number]
export const plateText = (value: unknown) =>
  typeof value === 'string'
    ? value
        .toUpperCase()
        .replace(/[^0-9A-ZА-ЯЁ]/gu, '')
        .slice(0, 8)
    : ''

export const wheelSites = [
  [-0.83, 1.34],
  [0.83, 1.34],
  [-0.83, -1.34],
  [0.83, -1.34],
]
export type VinylSurface = 'both' | 'left' | 'right' | 'hood' | 'roof' | 'rear'
export interface VinylPlacement { u: number; v: number; scale: number; angle: number }
export interface VinylLayer {
  motif: number
  color: string
  slide: number
  rise: number
  size: number
  angle: number
  surface?: VinylSurface
  placement?: VinylPlacement
  decal?: number
  mirror?: boolean
}
export interface Build {
  // Whitelisted local and multiplayer workshop settings; raw stats never come from peers.
  aero?: number
  layers?: VinylLayer[]
  graphics?: import('./graphics').GraphicRecord[]
  plate: string
  id: number
  service?: 'taxi' | 'maintenance'
  paint: string
  finish: number
  sticker: number
  accent: string
  wing: number
  rims: number
  compound: number
  hood: number
  body: number
  roof: number
  front: number
  rear: number
  skirts: number
  vinyl: number
  neon: number
  tint: number
  height: number
  ratio: number
  gearing: number[]
  mods: Record<Upgrade, number>
  wear: Wear
}
export function stock(id = 0): Build {
  return {
    id,
    plate: '',
    paint: models[id].paint,
    accent: id === 0 ? '#141820' : '#162139',
    finish: 0,
    sticker: 0,
    compound: 0,
    wing: id === 0 ? 1 : 0,
    rims: [0, 2, 2, 0, 2, 1, 2, 0, 0, 0, 0][id],
    hood: 0,
    body: 0,
    roof: id === 0 ? 1 : 0,
    front: 0,
    rear: 0,
    skirts: 0,
    vinyl: id === 0 ? 1 : 0,
    neon: 0,
    tint: 1,
    height: 0,
    ratio: 1,
    gearing: models[id].gears.map(() => 1),
    mods: Object.fromEntries(Object.keys(parts).map((k) => [k, 0])) as Build['mods'],
    wear: [0, 0, 0, 0],
  }
}
// Matched service-brake pressure and longitudinal tyre reserve; handbrake is independent.
export const serviceBrakeGain = 1.4
export function tune(b: Build): Model {
  const m = models[b.id],
    u = b.mods,
    power = 1 + 0.07 * u.engine + 0.085 * u.turbo + 0.022 * u.intake + 0.026 * u.exhaust
  return {
    ...m,
    kg: m.kg * (1 - 0.042 * u.weight),
    hp: Math.round(m.hp * power),
    nm: m.nm * power,
    max: (m.max * (1 + 0.34 * (power - 1) + 0.025 * u.gearbox)) / b.ratio / (b.gearing.at(-1) ?? 1),
    gears: m.gears.map((g, i) => g * b.ratio * (b.gearing[i] ?? 1)),
    grip: m.grip + 0.065 * u.tires + [0, 0.035, -0.025][b.compound],
    brake: (m.brake + 1.8 * u.brakes) * serviceBrakeGain,
    spring: m.spring + 3 * u.springs,
  }
}
