import { models, plateText, parts, stock, type Build, type Upgrade, type Wear } from './catalog'
import { features, variants } from './customization'
import { setStudio } from './garageStudio'

export const buildObject = (data: unknown): data is Record<string, unknown> =>
  !!data && typeof data === 'object' && !Array.isArray(data)
const scalar = (v: unknown, def: number, lo: number, hi: number, integer = false) =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi && (!integer || Number.isInteger(v)) ? v : def
const integer = (v: unknown, def: number, max: number) => scalar(v, def, 0, max, true)
const color = (v: unknown, def: string) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : def

// The same whitelist is used for local profile imports and authoritative setup.
export function readCar(data: unknown): Build | null {
  if (!buildObject(data)) return null
  const id = integer(data.id, -1, models.length - 1)
  if (id < 0) return null
  const car = stock(id)
  setStudio(car, data)
  car.plate = plateText(data.plate)
  car.paint = color(data.paint, car.paint)
  car.accent = color(data.accent, car.accent)
  for (const k of features) car[k] = integer(data[k], car[k], variants(id, k) - 1)
  if (buildObject(data.mods))
    for (const k of Object.keys(parts) as Upgrade[]) car.mods[k] = integer(data.mods[k], 0, 3)
  if (Array.isArray(data.wear)) {
    const w = data.wear
    car.wear = [0, 1, 2, 3].map(i => scalar(w[i], 0, 0, 1)) as Wear
  }
  car.ratio = scalar(data.ratio, 1, 0.9, 1.1)
  if (Array.isArray(data.gearing) && data.gearing.length === car.gearing.length) {
    const g = data.gearing.map(n => scalar(n, 1, 0.9, 1.1))
    const ratios = models[id].gears
    if (g.every((v, i) => i === 0 || v * ratios[i] + 0.009 < g[i - 1] * ratios[i - 1])) car.gearing = g
  }
  return car
}

// Compare only the small, fixed canonical shape; never recurse into arbitrary
// untrusted unknown keys. The authority does not accept raw stats, damage,
// special service roles, illegal upgrade levels or foreign model geometry.
function exact(expected: unknown, got: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(got) && expected.length === got.length &&
    expected.every((v, i) => exact(v, got[i]))
  if (buildObject(expected)) return buildObject(got) && Object.keys(expected).length === Object.keys(got).length &&
    Object.keys(expected).every(k => Object.prototype.hasOwnProperty.call(got, k) && exact(expected[k], got[k]))
  return expected === got
}
export function raceBuild(data: unknown, model: number): Build | undefined {
  const b = readCar(data)
  if (!b || b.id !== model) return
  b.wear = [0, 0, 0, 0]
  return b
}
export function validRaceBuild(data: unknown, model: number): data is Build {
  const b = raceBuild(data, model)
  return !!b && exact(b, data)
}
// At most one canonical, pristine build per catalog model. No profile,
// design book, career data or arbitrary properties may cross the wire.
// Undefined remains compatible with stock-only callers.
export function raceGarage(data: unknown): Map<number, Build> | undefined {
  if (data === undefined) return new Map()
  if (!Array.isArray(data) || data.length > models.length) return
  const garage = new Map<number, Build>()
  for (const row of data) {
    if (!buildObject(row) || typeof row.id !== 'number' || !Number.isInteger(row.id) ||
        !models[row.id] || garage.has(row.id) || !validRaceBuild(row, row.id)) return
    garage.set(row.id, raceBuild(row, row.id)!)
  }
  // A fixed ceiling also bounds the signaling/join payload. Measure only the
  // validated canonical objects, never stringify an untrusted cyclic value.
  if (JSON.stringify([...garage.values()]).length > 48000) return
  return garage
}
export const sameRaceBuild = (a: Build | undefined, b: Build | undefined) => exact(a, b)
