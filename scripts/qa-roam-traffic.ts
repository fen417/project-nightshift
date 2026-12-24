// Headless, deterministic local traffic density survey. --full uses the normal fixed-step Session.
import R from '#rapier'
import { Session } from '../shared/session'
import { stock } from '../shared/catalog'
import { idle } from '../shared/physics'
import { cityLink, distance, roads, roadNames } from '../shared/roads'
import { isLumenRoad } from '../shared/lumen'
import { upcoming } from '../shared/roadGraph'
await R.init()
const full = process.argv.includes('--full')
const game = new Session(stock(), 'Balanced', 2, undefined, true)
const tr = game.traffic!
const clearAt = (ri: number, s: number) => roads[ri].at(s)
const spots = [22, 24, 33, 35, 45, 46, 47, 50, 51, 0, 10, 15, 16, 17].map((ri) => ({
  ri,
  name: roadNames[ri],
  p: clearAt(ri, roads[ri].length * 0.5),
  count: 0,
  sum: 0,
  empties: 0,
  frames: 0,
}))
const group = (ri: number) =>
  isLumenRoad(ri) ? 'lumen' : cityLink(ri) ? 'links' : ri < 14 ? 'oldCity' : 'outer'
const groupCounts = () =>
  tr.drivers.reduce((a, d) => ((a[group(d.ri)] = (a[group(d.ri)] ?? 0) + 1), a), {} as Record<string, number>)
const initial = groupCounts()
let maxWait = 0,
  who = {},
  min = Infinity,
  visited = new Set<number>(),
  ticks = 0
const now = performance.now()
for (let i = 0; i < (full ? 18000 : 3600); i++) {
  if (full) game.tick(idle)
  else tr.tick((i + 1) * 0.05, 0.05, game.player)
  if (i % (full ? 25 : 5)) continue
  for (const [j, d] of tr.drivers.entries()) {
    visited.add(d.ri)
    if (d.wait > maxWait) {
      maxWait = d.wait
      who = { t: i * (full ? 0.01 : 0.05), ri: d.ri, j, node: upcoming(d)?.node }
    }
    for (let k = 0; k < j; k++) min = Math.min(min, distance(d.c, tr.drivers[k].c))
  }
  for (const a of spots) {
    const n = tr.drivers.filter((d) => distance(a.p, d.c) < 150).length
    if (!ticks) a.count = n
    a.sum += n
    a.frames++
    if (!n) a.empties++
  }
  ticks++
}
console.log(
  JSON.stringify(
    {
      full,
      wallMs: performance.now() - now,
      count: tr.drivers.length,
      initial,
      visited: visited.size,
      min,
      maxWait,
      who,
      minCovered: Math.min(...tr.drivers.map((d) => d.covered)),
      spots: spots.map(({ ri, count, name, sum, frames, empties }) => ({
        ri,
        name,
        initial: count,
        mean: +(sum / frames).toFixed(2),
        emptyFraction: +(empties / frames).toFixed(3),
      })),
    },
    null,
    2,
  ),
)
game.dispose()
