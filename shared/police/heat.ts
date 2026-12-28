// One rating per car, shared by patrol response, the mirror in legacy saves
// and the dashboard. Having a history alone never initiates a pursuit.
export const maxHeat = 499
export function danger(heat: number) {
  return heat > 0 ? Math.min(5, 1 + Math.floor(heat / 100)) : 0
}

// Contact at speed raises the rating steadily. Hiding, being stationary or
// being out of sight never earns a promotion on a timer.
export function exposure(kph: number, limit: number, level: number) {
  const moving = Math.min(1, Math.max(0, (kph - 8) / 40))
  const excess = Math.min(1, Math.max(0, (kph - limit) / 100))
  return (moving * (1.35 + 2.05 * excess)) / (1 + 0.12 * (level - 1))
}

// Only count actual deployments. Failed site searches and changes of division
// cannot spend a spike slot or bring the next block closer.
export function blockInterval(level: number) {
  return [Infinity, Infinity, 55, 48, 41, 34][level]
}
export function withSpikes(level: number, eligible: number) {
  return level >= 3 && eligible >= (level === 5 ? 2 : 3)
}
