// Local career evidence only. No scores, payouts, plate text, or pilot names arrive over the network.
// A garage owns at most one build per catalog ID. Repainting it cannot clear its history.
import { aliases, challenges } from '../shared/challenges'
import { events, type Run } from '../shared/race'
import type { Outcome } from '../shared/police/pursuit'
import type { HotRun } from '../shared/police/hotRun'

export type FameBook = Record<number, string[]>
interface Pilot {
  credits: number
  car: number
  cars: { id: number }[]
  fame?: FameBook
}
const values = new Map<string, number>()
events.forEach((e, i) => {
  values.set('win.' + i, 10 + e.area * 2)
  values.set('risk.' + i, 16 + e.area * 2)
})
for (let i = 1; i <= 5; i++) values.set('escape.' + i, i * 6)
values.set('gap', 28)
values.set('hot.12', 55)
values.set('hot.26', 80)

export function readFame(raw: unknown, cars: { id: number }[]): FameBook | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
  const book: FameBook = {}
  for (const { id } of cars) {
    const list = (raw as Record<string, unknown>)[id]
    if (!Array.isArray(list)) continue
    const keys = [
      ...new Set(list.slice(0, 220).filter((k): k is string => typeof k === 'string' && values.has(k))),
    ]
    if (keys.length) book[id] = keys
  }
  return Object.keys(book).length ? book : undefined
}
export const points = (stamps: readonly string[] = []) => stamps.reduce((n, k) => n + (values.get(k) ?? 0), 0)
const risks = (stamps: string[]) => stamps.filter((x) => x.startsWith('risk.')).map((x) => +x.slice(5))
export const dossiers = [
  {
    name: aliases[0],
    score: 55,
    prize: 950,
    title: 'Двойная смена',
    goal: 'Выиграй два разных заезда с их бонусными целями без возврата на трассу.',
    progress: (s: string[]) => Math.min(2, risks(s).length),
    target: 2,
  },
  {
    name: aliases[1],
    score: 135,
    prize: 1650,
    title: 'Зелёный коридор',
    goal: 'В одной городской погоне пройди в размеченный просвет заслона без контакта и заверши отрыв.',
    progress: (s: string[]) => Number(s.includes('gap')),
    target: 1,
  },
  {
    name: aliases[2],
    score: 250,
    prize: 2100,
    title: 'Два почерка',
    goal: 'Выиграй дрифт и радары с бонусными целями без возврата на трассу. Обе победы нужны на одной машине.',
    progress: (s: string[]) =>
      ['drift', 'trap'].filter((k) => risks(s).some((i) => events[i]?.kind === k)).length,
    target: 2,
  },
  {
    name: aliases[3],
    score: 415,
    prize: 2800,
    title: 'Двойной эфир',
    goal: 'Заверши оба контракта «Адреналин» на одной машине: финиш, отрыв, укрытие.',
    progress: (s: string[]) => ['hot.12', 'hot.26'].filter((x) => s.includes(x)).length,
    target: 2,
  },
]
export const claimed = (p: Pilot, i: number) =>
  Object.values(p.fame ?? {}).some((s) => dossiers[i].progress(s) >= dossiers[i].target)
export function dossierRank(score: number) {
  return 1 + dossiers.filter((x) => x.score >= score).length
}
export interface FameResult {
  gained: number
  credits: number
  calls: string[]
}
function award(p: Pilot, id: number, proof: string[]): FameResult {
  const result: FameResult = { gained: 0, credits: 0, calls: [] }
  if (!p.cars.some((c) => c.id === id)) return result
  const old = p.fame?.[id] ?? []
  const fresh = [...new Set(proof.filter((k) => values.has(k) && !old.includes(k)))]
  if (!fresh.length) return result
  const previously = dossiers.map((_, i) => claimed(p, i))
  const book = (p.fame ??= {})
  book[id] = [...old, ...fresh]
  result.gained = points(fresh)
  for (const [i, d] of dossiers.entries())
    if (!previously[i] && d.progress(book[id]) >= d.target) {
      result.calls.push(d.name + ' · ' + d.title)
      result.credits += d.prize
    }
  p.credits += result.credits
  return result
}
export function fileRace(p: Pilot, id: number, r: Run) {
  // Only a verified local finish of a normal event. No bypass for failed, skipped,
  // boss/supplemental or network runs and no retroactive guess at the car in old PBs.
  const i = events.indexOf(r.event)
  const ok =
    i >= 0 && r.done && !r.failed && r.position === 1 && r.time > 0 && r.gate === r.gates.length && !r.resets
  return award(p, id, ok ? ['win.' + i, ...(challenges[i].qualifies(r) ? ['risk.' + i] : [])] : [])
}
export function fileChase(p: Pilot, id: number, o: Outcome) {
  const proof: string[] = []
  if (!o.busted && o.level >= 1 && o.level <= 5) {
    for (let tier = 1; tier <= o.level; tier++) proof.push('escape.' + tier)
    if (o.cleanPass) proof.push('gap')
  }
  return award(p, id, proof)
}
export function fileContract(p: Pilot, id: number, run: HotRun) {
  return award(p, id, run.phase === 'safe' && run.finish ? ['hot.' + run.contract.id] : [])
}
