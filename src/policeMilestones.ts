// One-time pilot rewards for completed local police outcomes. The per-car
// record is updated by the pursuit authority first; neither UI nor live heat
// can award these bonuses. Keep this module independent of profile decoding.
import type { Outcome } from '../shared/police/pursuit'

interface StampRecord {
  escapes: number
  streak: number
  bounty: number
  milestones: string[]
}
interface Pilot {
  cars: readonly { id: number }[]
  police?: Record<number, StampRecord>
  policeMilestones?: string[]
  rep: number
  credits: number
}

export const policeMilestones = [
  { id: 'heat2', leader: 'Мика', title: 'Частота под угрозой', goal: 'Уйти от погони уровня 2 или выше.', credits: 350, rep: 25, target: 1 },
  { id: 'heat4', leader: 'Ян', title: 'Красный эфир', goal: 'Уйти от погони уровня 4 или выше.', credits: 650, rep: 40, target: 1 },
  { id: 'streak3', leader: 'Ида', title: 'Три чистых эфира', goal: 'Три отрыва подряд на одной машине без задержания.', credits: 600, rep: 35, target: 3 },
  { id: 'bounty5000', leader: 'Вега', title: 'Под прицелом города', goal: 'Набрать 5 000 очков боунти на одной машине успешными отрывами.', credits: 900, rep: 50, target: 5000 },
] as const
export type PoliceMilestoneId = (typeof policeMilestones)[number]['id']
export const isPoliceMilestone = (value: unknown): value is PoliceMilestoneId =>
  typeof value === 'string' && policeMilestones.some(m => m.id === value)

export function readPoliceMilestones(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return
  const list = [...new Set(raw.filter(isPoliceMilestone))]
  return list.length ? list : undefined
}
export function claimedPoliceMilestones(p: Pick<Pilot, 'policeMilestones' | 'police' | 'cars'>) {
  // Redundant attribution makes an old payment survive a partial import that
  // omitted the global ledger. Deleted vehicles still retain global stamps.
  const stamps = new Set(readPoliceMilestones(p.policeMilestones) ?? [])
  for (const c of p.cars)
    for (const id of readPoliceMilestones(p.police?.[c.id]?.milestones) ?? [])
      stamps.add(id)
  return stamps
}

export function policeMilestoneProgress(id: PoliceMilestoneId, record: StampRecord) {
  if (record.milestones.includes(id)) return policeMilestones.find(m => m.id === id)!.target
  // Reaching a live tier, even the highest previously recorded, is NOT
  // escaping it. A tier challenge is a single verified outcome.
  return id === 'streak3' ? Math.min(3, record.streak)
    : id === 'bounty5000' ? Math.min(5000, record.bounty) : 0
}
export function awardPoliceMilestones(p: Pilot, carId: number, outcome: Outcome) {
  const reward = { credits: 0, rep: 0, calls: [] as string[] }
  const record = p.police?.[carId]
  if (!record || !p.cars.some(c => c.id === carId) || record.escapes < 1 || outcome.busted !== false ||
      !Number.isSafeInteger(outcome.seconds) || outcome.seconds <= 0 || !Number.isInteger(outcome.level) ||
      outcome.level < 1 || outcome.level > 5 || !Number.isSafeInteger(outcome.disabled) || outcome.disabled < 0 ||
      !Number.isSafeInteger(outcome.credits) || outcome.credits < 0)
    return reward
  const claimed = claimedPoliceMilestones(p)
  for (const m of policeMilestones) {
    if (claimed.has(m.id)) continue
    const ready = m.id === 'heat2' ? outcome.level >= 2 : m.id === 'heat4' ? outcome.level >= 4
      : policeMilestoneProgress(m.id, record) >= m.target
    if (!ready) continue
    claimed.add(m.id)
    record.milestones.push(m.id)
    reward.credits += m.credits
    reward.rep += m.rep
    reward.calls.push(m.leader + ' · ' + m.title)
  }
  if (claimed.size) p.policeMilestones = [...claimed]
  // Match profile encoding limits even for an imported pilot near the cap.
  reward.credits = Math.min(reward.credits, Math.max(0, 1e9 - p.credits))
  reward.rep = Math.min(reward.rep, Math.max(0, 1e8 - p.rep))
  p.credits += reward.credits
  p.rep += reward.rep
  return reward
}
