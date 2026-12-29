import { readPoliceBook, policeMilestoneLedger, type PoliceBook } from '../policeCareer'
import { readFame, type FameBook } from '../fame'
import { readCrowns, type CrownStamp } from "../careerKings"
import { models, stock } from '../../shared/catalog'
import { readCar } from '../../shared/buildCodec'
export { readCar } from '../../shared/buildCodec'
import { hasCrewReward, readCrowns as studioReadCrowns } from '../careerKings'
import { aeroKits, readDesignBook, type DesignBook } from '../../shared/garageStudio'
import { districts, events, optionalRace, Run } from '../../shared/race'
import { clamp, roads } from '../../shared/roads'

import { contracts, depots, stamp } from '../world/venues'

import { courseVersion } from '../../shared/network'
import { driverName } from '../../shared/driverName'
// Optional keys keep pre-0.21 pilots byte-for-field compatible. Only a guest
// created by this version carries a pending flag; missing never means "new".
export type Difficulty = 0 | 1 | 2
export const isDifficulty = (v: unknown): v is Difficulty => v === 0 || v === 1 || v === 2
// Stable career ids whose route or drag traffic changed in course version 3.
// Online-only extensions have no effect on the career stopwatch.
const retiredV2 = new Set([4, 5, 6, 7, 8, 9, 13, 14, 16, 19, 22, 24, 25, 27, 28, 29, 38])
export const fresh = () => ({
  ...({} as { careerPending?: true; nameChosen?: true; difficulty?: Difficulty; designs?: DesignBook; fame?: FameBook; police?: PoliceBook; policeMilestones?: string[]; wantedCar?: number }),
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
  retiredRecords: {} as Record<number, number>,
  retiredScores: {} as Record<number, number>,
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
export const safeName = driverName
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
  if (data.nameChosen === true && driverName(data.name)) p.nameChosen = true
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
  p.legacyDistricts = previous.filter(
    (area) => p.wins.filter((i) => !optionalRace(events[i]) && events[i].area === area).length >= 2,
  )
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
  // Keep the original short courses and the superseded v2 results separate.
  // A driver may have records in all three editions of the same event.
  const current = data.courseVersion === p.courseVersion
  const v2 = data.courseVersion === 2
  const copyBest = (id: number, times: unknown, scores: unknown,
    records: Profile['records'], points: Profile['scores']) => {
    const t = object(times) ? scalar(times[id], 0, 0, 86400) : 0
    const score = object(scores) ? scalar(scores[id], 0, 0, 1e7) : 0
    if (t) records[id] = t
    if (score) points[id] = score
  }
  for (const i of p.wins) {
    if (i < 16) copyBest(i, current || v2 ? data.previousRecords : data.records,
      current || v2 ? data.previousScores : data.scores, p.previousRecords, p.previousScores)
    if (!current && !v2) continue
    if (retiredV2.has(i)) {
      copyBest(i, v2 ? data.records : data.retiredRecords, v2 ? data.scores : data.retiredScores,
        p.retiredRecords, p.retiredScores)
      if (v2) continue
    }
    copyBest(i, data.records, data.scores, p.records, p.scores)
    const t = p.records[i]
    if (!t) continue
    const splits = object(data.sections) ? data.sections[i] : null
    if (
      Array.isArray(splits) &&
      splits.length === new Run(events[i]).gates.length &&
      splits.every((v, j) => scalar(v, 0, 0, t) > 0 && (!j || v > splits[j - 1])) &&
      t === splits.at(-1)
    )
      p.sections[i] = splits.slice()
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

// Ten cars, each with three saved designs and UTF-8 captions, can exceed
// 200 KB even without whitespace. Keep a bounded import and compact big files.
export const saveLimit = 320_000
export function parseSave(raw: string | null): Profile | null {
  if (!raw || raw.length > saveLimit) return null
  try {
    const data: unknown = JSON.parse(raw)
    return decodeProfile(object(data) && data.format === 'nightshift.1' ? data.profile : data)
  } catch {
    return null
  }
}
export function exportSave(profile: Profile) {
  const save = { format: 'nightshift.1', profile }
  const pretty = JSON.stringify(save, null, 2)
  return pretty.length > saveLimit / 2 ? JSON.stringify(save) : pretty
}
