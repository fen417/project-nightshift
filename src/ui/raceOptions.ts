import { events, kinds, type Kind } from '../../shared/race'

// Keep event IDs and the authoritative playlist intact: this is presentation only.
const modes = Object.keys(kinds) as Kind[]
const modeOrder = new Map(modes.map((mode, i) => [mode, i]))
export const sortedRaceIds = (ids: readonly number[]) => [...ids].sort((a, b) =>
  modeOrder.get(events[a].kind)! - modeOrder.get(events[b].kind)! ||
  events[b].length - events[a].length || a - b,
)

export const raceDistance = (metres: number) => (metres / 1000).toLocaleString('ru-RU', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
}) + ' км'

export function raceOptions(ids: readonly number[], capacity?: (id: number) => number) {
  const sorted = sortedRaceIds(ids)
  return modes.map(mode => {
    const group = sorted.filter(id => events[id].kind === mode)
    if (!group.length) return ''
    return `<optgroup label="${kinds[mode]}">${group.map(id =>
      `<option value="${id}">${events[id].title} · ${capacity&&mode==='duel'?'2 × '+raceDistance(events[id].length/2):raceDistance(events[id].length)}${capacity ? ' · до ' + capacity(id) + ' пил.' : ''}</option>`
    ).join('')}</optgroup>`
  }).join('')
}
