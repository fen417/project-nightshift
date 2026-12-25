import type { Kind } from '../../shared/race'

/** Presentation-only snapshot of a classified entrant. Progress uses the same
 * timing chainage as the authority (including completed laps and mapped forks). */
export interface Entrant {
  name: string
  position: number
  progress: number
  time: number
  speed: number
  score: number
  done: boolean
  failed: boolean
}
export type GapUnit = 'time' | 'distance'
export const gapUnit = (raceTime: number): GapUnit =>
  Math.floor((Math.max(0, raceTime) + 1e-7) / 3) % 2 === 0 ? 'time' : 'distance'

/** A positive gap is ahead of the local player, a negative one trails them.
 * Estimate seconds using both racers' observed pace, not Euclidean distance
 * or closing speed (which is undefined when both drive at the same speed). */
export function approximateGap(other: Entrant, own: Entrant, unit: GapUnit) {
  if (other.failed || own.failed) return undefined
  const distance = other.progress - own.progress
  if (unit === 'distance') return distance
  if (other.done && own.done) return own.time - other.time
  const pace = (r: Entrant) => {
    const current = Math.max(0, r.speed)
    const average = r.time >= 1 && r.progress >= 1 ? r.progress / r.time : current
    return 0.3 * current + 0.7 * average
  }
  // The floor prevents an unstarted/stopped field from producing infinities
  // and huge jumps; the UI explicitly labels seconds as an estimate.
  const metresPerSecond = Math.max(5, Math.min(130, (pace(other) + pace(own)) / 2))
  return distance / metresPerSecond
}

const signed = (n: number, decimals: number, suffix: string) => {
  const value = Math.round(Math.abs(n) * 10 ** decimals) / 10 ** decimals
  return (value ? (n > 0 ? '+' : '−') : '') + value.toFixed(decimals).replace('.', ',') + ' ' + suffix
}

export function standingsRows(entries: readonly Entrant[], kind: Kind, raceTime: number, staging: boolean, fixedDistance = false) {
  const unit = fixedDistance ? 'distance' : gapUnit(raceTime)
  const scored = kind === 'drift' || kind === 'trap'
  const rows = entries
    .map((entry, seat) => {
      const own = seat === 0
      const delta = (staging&&!fixedDistance) || own ? undefined : approximateGap(entry, entries[0], unit)
      return {
        seat,
        position: entry.position,
        name: entry.name,
        own,
        failed: entry.failed,
        done: entry.done,
        status: entry.failed ? (kind === 'knockout' ? 'Выбыл' : 'Сход') : entry.done ? 'Финиш' : '',
        score: scored
          ? kind === 'drift'
            ? Math.floor(entry.score) + ' очк.'
            : String(Math.round(entry.score * 10) / 10).replace('.', ',') + ' км/ч'
          : '',
        gap: own
          ? 'ВЫ'
          : delta === undefined
            ? '—'
            : signed(delta, unit === 'time' ? 1 : 0, unit === 'time' ? 'с' : 'м'),
        direction:
          delta === undefined || Math.abs(delta) < (unit === 'time' ? 0.05 : 0.5) ? 0 : Math.sign(delta),
      }
    })
    .sort((a, b) => a.position - b.position || a.seat - b.seat)
  return { unit, rows }
}
