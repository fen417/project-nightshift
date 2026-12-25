import { events, kinds, type Kind } from '../../shared/race'
import { onlineEvent } from '../../shared/onlineCourses'

// Keep career and online event IDs intact; sort each playlist by actual length.
const modes = Object.keys(kinds) as Kind[]
const modeOrder = new Map(modes.map((mode, i) => [mode, i]))
export const sortedRaceIds = (ids: readonly number[], online = false) =>
  [...ids].sort(
    (a, b) =>
      modeOrder.get(events[a].kind)! - modeOrder.get(events[b].kind)! ||
      (online ? onlineEvent(b) : events[b]).length - (online ? onlineEvent(a) : events[a]).length ||
      a - b,
  )

export const raceDistance = (metres: number) =>
  (metres / 1000).toLocaleString('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + ' км'

export function raceOptions(ids: readonly number[], capacity?: (id: number) => number) {
  const sorted = sortedRaceIds(ids, !!capacity)
  return modes
    .map((mode) => {
      const group = sorted.filter((id) => events[id].kind === mode)
      if (!group.length) return ''
      return `<optgroup label="${kinds[mode]}">${group
        .map((id) => {
          const e = capacity ? onlineEvent(id) : events[id]
          return `<option value="${id}">${e.title} · ${capacity && mode === 'duel' ? '2 × ' + raceDistance(e.length / 2) : raceDistance(e.length)}${capacity ? ' · до ' + capacity(id) + ' чел.' : ''}</option>`
        })
        .join('')}</optgroup>`
    })
    .join('')
}
