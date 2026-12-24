// Local garage records: never use model colour, plate, wall-clock or network data.
// Stored heat is dormant police notoriety; Pursuit.heat and Profile.wanted
// remain the transient pressure of an actual, witnessed pursuit.
import type { Outcome } from '../shared/police/pursuit'
import { isPoliceMilestone, readPoliceMilestones } from './policeMilestones'

export type PoliceRecord = {
  heat: number
  bounty: number
  escapes: number
  arrests: number
  highest: number
  streak: number
  milestones: string[]
}
export type PoliceBook = Record<number, PoliceRecord>
export interface PolicePilot {
  cars: readonly { id: number }[]
  police?: PoliceBook
  policeMilestones?: string[]
}
const cap = 499
const counterCap = 100_000_000
const emptyMilestones = Object.freeze([]) as unknown as string[]
const emptyRecord: PoliceRecord = Object.freeze({
  heat: 0,
  bounty: 0,
  escapes: 0,
  arrests: 0,
  highest: 0,
  streak: 0,
  milestones: emptyMilestones,
})
export const policeRecord = (p: { police?: PoliceBook }, id: number): PoliceRecord =>
  p.police?.[id] ?? emptyRecord

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const valid = (v: unknown, hi: number, whole = true): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= hi && (!whole || Number.isInteger(v)) ? v : 0
const count = (v: unknown) => valid(v, counterCap)
const add = (a: number, b: number) => Math.min(counterCap, a + b)
export function readPoliceBook(raw: unknown, cars: PolicePilot['cars']): PoliceBook | undefined {
  if (!object(raw)) return
  const book: PoliceBook = {},
    attributed = new Set<string>()
  for (const { id } of cars) {
    const r = raw[id]
    if (!object(r)) continue
    const escapes = count(r.escapes),
      milestones = (readPoliceMilestones(r.milestones) ?? []).filter((key) => !attributed.has(key))
    const entry: PoliceRecord = {
      heat: valid(r.heat, cap, false),
      bounty: count(r.bounty),
      escapes,
      arrests: count(r.arrests),
      highest: valid(r.highest, 5),
      streak: Math.min(escapes, count(r.streak)),
      milestones,
    }
    for (const id of milestones) attributed.add(id)
    if (Object.values(entry).some((v) => (Array.isArray(v) ? v.length !== 0 : v > 0))) book[id] = entry
  }
  if (Object.keys(book).length) return book
}

// Credits and fame stay separate. Bounty rewards completed evidence rather than
// spectacle in progress, and is never itself a spendable balance.
export function recordPursuit(p: PolicePilot, id: number, o: Outcome): PoliceRecord | undefined {
  if (
    !p.cars.some((c) => c.id === id) ||
    typeof o.busted !== 'boolean' ||
    !Number.isInteger(o.level) ||
    o.level < 1 ||
    o.level > 5 ||
    !Number.isSafeInteger(o.disabled) ||
    o.disabled < 0 ||
    !Number.isSafeInteger(o.seconds) ||
    o.seconds <= 0 ||
    !Number.isSafeInteger(o.credits) ||
    (o.busted ? o.credits > 0 : o.credits < 0)
  )
    return
  const before = policeRecord(p, id)
  const next: PoliceRecord = {
    ...before,
    heat: o.busted
      ? Math.floor(before.heat * 0.4)
      : Math.min(
          cap,
          before.heat +
            32 +
            14 * o.level +
            Math.min(24, o.disabled * 4) +
            Math.min(12, Math.floor(o.seconds / 10)),
        ),
    escapes: add(before.escapes, o.busted ? 0 : 1),
    arrests: add(before.arrests, o.busted ? 1 : 0),
    highest: Math.max(before.highest, o.level),
    streak: o.busted ? 0 : add(before.streak, 1),
    bounty: o.busted
      ? before.bounty
      : add(before.bounty, 300 * o.level + 150 * Math.min(o.disabled, 10) + Math.min(450, 3 * o.seconds)),
    milestones: [...before.milestones],
  }
  ;(p.police ??= {})[id] = next
  return next
}

// Decay only on genuine local free-roam distance measured by the simulation.
// The calling Roam excludes both active pursuit and the frame of its outcome.
export function coolPoliceBook(p: PolicePilot, drivingId: number, meters: number) {
  if (!p.police || !p.cars.some((c) => c.id === drivingId) || !Number.isFinite(meters) || meters <= 0) return
  for (const { id } of p.cars) {
    const r = p.police[id]
    if (!r || r.heat <= 0) continue
    r.heat = Math.max(0, r.heat - (meters / 1000) * (id === drivingId ? 12 : 50))
  }
}

// A missing global ledger cannot cause a double reward for attributed stamps.
// No profile keys are introduced for legacy garage saves without police history.
export function policeMilestoneLedger(raw: unknown, book?: PoliceBook) {
  const ids = [
    ...new Set([
      ...(readPoliceMilestones(raw) ?? []),
      ...Object.values(book ?? {}).flatMap((r) => r.milestones.filter(isPoliceMilestone)),
    ]),
  ]
  return ids.length ? ids : undefined
}

// Active pursuit belongs to the selected owned build, including a legacy
// save carrying only the old wanted integer. Menus, paint and profile setup
// cannot pass the in-flight chase to a different vehicle.
type WantedPilot = { wanted: number; car: number; wantedCar?: number }
export const wantedVehicle = (p: WantedPilot) => (p.wanted > 0 ? (p.wantedCar ?? p.car) : undefined)
export const canSwitchPoliceCar = (p: WantedPilot, id: number) =>
  wantedVehicle(p) === undefined || wantedVehicle(p) === id
