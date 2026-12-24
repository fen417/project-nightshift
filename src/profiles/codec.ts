import { readPoliceBook, policeMilestoneLedger, type PoliceBook } from '../policeCareer'
import { readFame, type FameBook } from '../fame'
import { readCrowns, type CrownStamp } from "../careerKings"
import { plateText, models, parts, stock, type Build, type Upgrade, type Wear } from '../../shared/catalog'
import { hasCrewReward, readCrowns as studioReadCrowns } from '../careerKings'
import { aeroKits, readDesignBook, setStudio, type DesignBook } from '../../shared/garageStudio'
import { variants, features } from '../../shared/customization'
import { districts, events, Run } from '../../shared/race'
import { clamp, roads } from '../../shared/roads'

import { contracts, depots, stamp } from '../world/venues'

import { courseVersion } from '../../shared/network'
// Optional keys keep pre-0.21 pilots byte-for-field compatible. Only a guest
// created by this version carries a pending flag; missing never means "new".
export type Difficulty = 0 | 1 | 2
export const isDifficulty = (v: unknown): v is Difficulty => v === 0 || v === 1 || v === 2
export const fresh = () => ({
  ...({} as { careerPending?: true; difficulty?: Difficulty; designs?: DesignBook; fame?: FameBook; police?: PoliceBook; policeMilestones?: string[]; wantedCar?: number }),
  credits: 6500,
  rep: 0,
  car: 0,
  cars: [stock()],
  wins: [] as number[],
  crowns: [] as CrownStamp[],
  legacyDistricts: [] as number[],
  courseVersion,
  previousRecords: {} as Record<number, number>,
  previousScores: {} as Record<number, number>,
  records: {} as Record<number, number>,
  bonuses: [] as number[],
  scores: {} as Record<number, number>,
  sections: {} as Record<number, number[]>,
  badges: [] as string[],
  name: 'Пилот',
  selected: 0,
  street: undefined as { ri: number; s: number; dir: number } | undefined,
  races: 0,
  wanted: 0,
  escapes: 0,
  arrests: 0,
  takedowns: 0,
  maxHeat: 0,
  distance: 0,
  driftBest: 0,
  topSpeed: 0,
  discovered: [] as number[],
  jobs: [] as string[],
  inbox: [] as string[],
  smsRead: [] as string[],
  smsSeen: [] as string[],
  smsRoutes: [] as string[],
})
export type Profile = ReturnType<typeof fresh>

function object(data: unknown): data is Record<string, unknown> {
  return !!data && typeof data === 'object' && !Array.isArray(data)
}
const scalar = (v: unknown, def: number, lo: number, hi: number, integer = false) =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi && (!integer || Number.isInteger(v))
    ? v
    : def
const integer = (v: unknown, def = 0, max = 100_000_000) => scalar(v, def, 0, max, true)
const validColor = (v: unknown, def: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : def)
const list = (v: unknown, max: number) =>
  Array.isArray(v) ? [...new Set(v.map((id) => integer(id, -1, max)).filter((n) => n >= 0))] : []
const safeList = (v: unknown) =>
  Array.isArray(v)
    ? [
        ...new Set<string>(
          v.filter((k) => typeof k === 'string' && /^[a-z0-9._-]{1,48}$/i.test(k)).slice(0, 512),
        ),
      ]
    : []
export const safeName = (v: unknown) =>
  typeof v === 'string'
    ? v
        .trim()
        .replace(/[^\p{L}\p{N} _-]/gu, '')
        .slice(0, 18)
        .trim()
    : ''
export function readCar(data: unknown): Build | null {
  if (!object(data)) return null
  const id = integer(data.id, -1, models.length - 1)
  if (id < 0) return null
  const car = stock(id)
  setStudio(car, data)
  car.plate = plateText(data.plate)
  car.paint = validColor(data.paint, car.paint)
  car.accent = validColor(data.accent, car.accent)
  for (const k of features) car[k] = integer(data[k], car[k], variants(id, k) - 1)
  if (object(data.mods))
    for (const k of Object.keys(parts) as Upgrade[]) car.mods[k] = integer(data.mods[k], 0, 3)
  if (Array.isArray(data.wear)) {
    const w = data.wear
    car.wear = [0, 1, 2, 3].map((i) => scalar(w[i], 0, 0, 1)) as Wear
  }
  car.ratio = scalar(data.ratio, 1, 0.9, 1.1)
  if (Array.isArray(data.gearing) && data.gearing.length === car.gearing.length) {
    const g = data.gearing.map((n) => scalar(n, 1, 0.9, 1.1))
    const stockRatios = models[id].gears
    if (g.every((v, i) => i === 0 || v * stockRatios[i] + 0.009 < g[i - 1] * stockRatios[i - 1]))
      car.gearing = g
  }
  return car
}

// Only whitelisted fields enter the UI. Old v1 builds lack some components and
// inherit their stock settings. Invalid roots are not overwritten on startup.
export function decodeProfile(data: unknown): Profile | null {
  if (
    !object(data) ||
    !Array.isArray(data.cars) ||
    !Array.isArray(data.wins) ||
    !Number.isSafeInteger(data.credits)
  )
    return null
  const p = fresh()
  if (data.careerPending === true) p.careerPending = true
  if (isDifficulty(data.difficulty)) p.difficulty = data.difficulty
  p.cars = []
  for (const item of data.cars.slice(0, models.length * 2)) {
    const c = readCar(item)
    if (c && !p.cars.some((row) => row.id === c.id)) p.cars.push(c)
  }
  if (!p.cars.length) return null
  const police = readPoliceBook(data.police, p.cars)
  if (police) p.police = police
  const milestones = policeMilestoneLedger(data.policeMilestones, police)
  if (milestones) p.policeMilestones = milestones
  const fame = readFame(data.fame, p.cars)
  if (fame) p.fame = fame
  const designs = readDesignBook(data.designs,p.cars)
  if (designs) p.designs = designs
  p.car = p.cars.find((c) => c.id === data.car)?.id ?? p.cars[0].id
  p.name = safeName(data.name) || 'Пилот'
  p.credits = integer(data.credits, -1, 1_000_000_000)
  if (p.credits < 0) return null
  p.rep = integer(data.rep, 0)
  p.wins = list(data.wins, events.length - 1)
  // Only pre-0.20 profiles lack this field. Keep the districts those
  // players already owned, without exempting their future victories.
  const previous = data.legacyDistricts === undefined
    ? districts.map((_, i) => i)
    : list(data.legacyDistricts, districts.length - 1)
  p.legacyDistricts = previous.filter((area) => p.wins.filter((i) => !events[i].lumen && events[i].area === area).length >= 2)
  p.crowns = readCrowns(data.crowns,p)
  const next = events.findIndex((_, i) => !p.wins.includes(i))
  p.selected = integer(data.selected, clamp(next, 0, events.length - 1), events.length - 1)
  if (object(data.street)) {
    const ri = integer(data.street.ri, -1, roads.length - 1)
    if (ri >= 0) {
      const s = scalar(data.street.s, -1, 0, roads[ri].length)
      if (s >= 0) p.street = { ri, s, dir: data.street.dir === -1 ? -1 : 1 }
    }
  }
  p.wanted = integer(data.wanted, 0, 499)
  // New active saves retain their actual car. Old wanted-only imports
  // resume on their selected car without adding keys until real play.
  if (p.wanted && p.cars.some((c) => c.id === data.wantedCar)) {
    p.wantedCar = data.wantedCar as number
    p.car = p.wantedCar
  }
  p.escapes = integer(data.escapes)
  p.arrests = integer(data.arrests)
  p.takedowns = integer(data.takedowns)
  p.maxHeat = integer(data.maxHeat, 0, 5)
  p.races = integer(data.races, p.wins.length)
  p.distance = scalar(data.distance, 0, 0, 1e12)
  p.driftBest = integer(data.driftBest)
  p.topSpeed = integer(data.topSpeed, 0, 600)
  p.discovered = list(data.discovered, depots.length - 1)
  p.jobs = safeList(data.jobs).filter((k) => contracts.some((_, i) => k === stamp(i)))
  p.inbox = safeList(data.inbox)
  const message = /^(call|retry|boss[0-3]|win[0-9]{1,2})$/
  p.smsRead = safeList(data.smsRead).filter((x) => message.test(x))
  p.smsSeen = safeList(data.smsSeen).filter((x) => message.test(x))
  p.smsRoutes = safeList(data.smsRoutes).filter((x) => {
    const [key, id] = x.split('-')
    return message.test(key) && /^\d\d?$/.test(id) && Number(id) < events.length
  })
  p.bonuses = list(data.bonuses, events.length - 1).filter((i) => p.wins.includes(i))
  // Short courses had the same event ids. Keep their PBs out of the new
  // comparison clock, without deleting the driver's original results.
  const sameCourses = data.courseVersion === p.courseVersion
  const oldTimes = sameCourses ? data.previousRecords : data.records,
    oldScores = sameCourses ? data.previousScores : data.scores
  for (const i of p.wins) {
    if (i >= 16) continue
    const t = object(oldTimes) ? scalar(oldTimes[i], 0, 0, 86400) : 0
    const score = object(oldScores) ? scalar(oldScores[i], 0, 0, 1e7) : 0
    if (t) p.previousRecords[i] = t
    if (score) p.previousScores[i] = score
  }
  if (sameCourses && object(data.scores)) {
    for (const i of p.wins) {
      const score = scalar(data.scores[i], 0, 0, 1e7)
      if (score) p.scores[i] = score
    }
  }
  if (sameCourses && object(data.records)) {
    for (const i of p.wins) {
      const t = scalar(data.records[i], 0, 0, 86400)
      if (!t) continue
      p.records[i] = t
      const splits = object(data.sections) ? data.sections[i] : null
      if (
        Array.isArray(splits) &&
        splits.length === new Run(events[i]).gates.length &&
        splits.every((v, j) => scalar(v, 0, 0, t) > 0 && (!j || v > splits[j - 1])) &&
        t === splits.at(-1)
      )
        p.sections[i] = splits.slice()
    }
  }
  if (Array.isArray(data.badges))
    p.badges = [
      ...new Set<string>(
        data.badges
          .filter((v) => typeof v === 'string' && /^[\p{L}\p{N} .!_—-]{1,48}$/u.test(v))
          .slice(0, 96),
      ),
    ]
  // Reject forged locks on imported appearances; drafts are also checked again on install.
  if (p.cars.some(car=>car.aero) || p.designs) {
    const unlocks = { ...p, crowns: studioReadCrowns(data.crowns,p) }
    const available = (aero = 0) => !aeroKits[aero].reward || hasCrewReward(unlocks,aeroKits[aero].reward)
    for (const car of p.cars) if (!available(car.aero)) delete car.aero
    for (const rows of Object.values(p.designs ?? {})) for (const d of rows ?? [])
      if (d && !available(d.aero)) delete d.aero
  }
  return p
}

export function parseSave(raw: string | null): Profile | null {
  if (!raw || raw.length > 200_000) return null
  try {
    const data: unknown = JSON.parse(raw)
    return decodeProfile(object(data) && data.format === 'nightshift.1' ? data.profile : data)
  } catch {
    return null
  }
}
export function exportSave(profile: Profile) {
  return JSON.stringify({ format: 'nightshift.1', profile }, null, 2)
}
