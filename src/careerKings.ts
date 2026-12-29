import { kings } from '../shared/streetKings'
import { events, finale, optionalRace, rivalCount } from '../shared/race'

export interface CrownStamp {
  area: number
  after: number
  best: number
  inherited?: true
}
type Pilot = { wins: number[]; legacyDistricts: number[]; crowns: CrownStamp[] }
export function hasCrewReward(p: Omit<Pilot, 'crowns'> & { crowns?: CrownStamp[] }, id: string) {
  const area = kings.findIndex((k) => k.id === id)
  return area >= 0 && (p.crowns ?? readCrowns(undefined, p)).some((c) => c.area === area)
}
// Count first victories by stable public event ID. The port finale is a boss
// even when launched through the original public event rather than the duel card.
export const districtGoals = { wins: 6, rivals: 2 } as const
export function qualifiesForDuel(wins: number, rivals: number) {
  return wins >= districtGoals.wins && rivals >= districtGoals.rivals
}
export function districtQualification(ids: readonly number[], area: number) {
  const qualified = [...new Set(ids)].filter(
    i => i !== finale && events[i]?.area === area && !events[i].crown && !optionalRace(events[i]),
  )
  const wins = qualified.length, rivals = qualified.filter(i => rivalCount(events[i]) > 0).length
  return { wins, rivals, ready: qualifiesForDuel(wins, rivals) }
}
export function qualifierTally(q: ReturnType<typeof districtQualification>) {
  return `Победы ${Math.min(q.wins, districtGoals.wins)}/${districtGoals.wins} · с соперниками ${Math.min(q.rivals, districtGoals.rivals)}/${districtGoals.rivals}`
}
// Preserve actual captures from 0.23 and earlier, not unplayed districts or future wins.
export function oldCapture(p: Pick<Pilot, 'wins' | 'legacyDistricts'>, area: number) {
  let n = 0,
    head = p.legacyDistricts.includes(area)
  for (const [j, id] of p.wins.entries()) {
    const e = events[id]
    if (!e || optionalRace(e) || e.area !== area) continue
    if (rivalCount(e)) head = true
    if (++n >= 2 && head) return j + 1
  }
  return 0
}
export function readCrowns(raw: unknown, p: Pick<Pilot, 'wins' | 'legacyDistricts'>): CrownStamp[] {
  if (raw === undefined)
    return kings.flatMap((_, area) => {
      const after = oldCapture(p, area)
      return after ? [{ area, after, best: 0, inherited: true }] : []
    })
  if (!Array.isArray(raw)) return []
  const out: CrownStamp[] = []
  for (const row of raw.slice(0, 12)) {
    if (
      !row ||
      !Number.isInteger(row.area) ||
      !kings[row.area] ||
      out.some((q) => q.area === row.area) ||
      !Number.isInteger(row.after) ||
      row.after < 2 ||
      row.after > p.wins.length ||
      p.wins.slice(0, row.after).filter((i) => !optionalRace(events[i]) && events[i].area === row.area).length < 2
    )
      continue
    const best = Number.isFinite(row.best) && row.best > 0 && row.best < 86400 ? row.best : 0
    if (row.inherited === true && oldCapture(p, row.area))
      out.push({ area: row.area, after: row.after, best, inherited: true })
    else if (best) out.push({ area: row.area, after: row.after, best })
  }
  return out
}
