// Reproducible multiplayer balance benchmark, through the actual authoritative room.
// No teleports, direct writes to cars, game/debug hooks or modification of venue rules.
// Run: node --import tsx scripts/qa-network-pace.ts [event ids...] [--all] [--reference-boost]
import assert from 'node:assert/strict'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { events, autopilot } from '../shared/race'
import { venues, type Result } from '../shared/network'
import { raceDriver } from './raceDriver'
import { idle } from '../shared/physics'
import { angle } from '../shared/roads'
const referenceBoost = process.argv.includes('--reference-boost')
const round = (x: number) => Math.round(x * 100) / 100
const middle = (xs: number[]) => {
  const sorted = [...xs].sort((x, y) => x - y)
  return sorted.length ? round((sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2) : null
}
function run(id: number) {
  const car = id === 0 ? 7 : id === 31 ? 6 : 2,
    seed = 147
  let podium: Result[] = []
  const h = new RaceHost(
    id,
    (notice) => {
      if (notice.type === 'end') podium = notice.body
    },
    seed,
  )
  const players = ['bench-a', 'bench-b']
  try {
    for (const p of players) assert.ok(h.join(p, car))
    assert.ok(h.setBots(players[0], 4))
    assert.equal(h.lobby.racers.length, 6)
    for (const p of players) h.toggle(p)
    for (const p of players) assert.ok(h.loaded(p))
    const s = h.game!,
      stats = s.runs.map(() => ({ peak: 0, gate45: 0, charge: 0 }))
    for (let n = 0; !h.ended && n < Math.max(6600, events[id].length * 2); n++) {
      for (let i = 0; i < 2; i++) {
        const r = s.runs[i],
          c = s.cars[i]
        if (r.done) continue
        // Two distinct input-only human stand-ins; not stationary obstacles at the grid.
        const cmd = s.countdown > 0 ? idle : i === 0 ? raceDriver(c, r, n * 4) : autopilot(c, r, 1, 1.12)
        let nitro = false
        if (
          referenceBoost &&
          !s.countdown &&
          c.speed > 11 &&
          cmd.gas > 0.65 &&
          cmd.brake < 0.05 &&
          Math.abs(cmd.steer) < 0.23 &&
          Math.abs(c.lateral) < 0.85 &&
          (c.nitroCharge > 0.3 || c.nitroActive)
        ) {
          const mark = r.route.nearest(c).s
          const yaw = r.route.at(mark + 5).yaw
          nitro = [30, 55].every((d) => Math.abs(angle(r.route.at(mark + d).yaw - yaw)) < 0.16)
        }
        assert.ok(h.drive(players[i], { ...cmd, nitro, seq: n, sent: n * 40 }))
      }
      h.advance(0.04)
      for (let i = 0; i < stats.length; i++) {
        const st = stats[i],
          r = s.runs[i],
          c = s.cars[i]
        if (r.done) continue
        st.peak = Math.max(st.peak, c.groundSpeed * 3.6)
        if (s.time <= 45.0001) st.gate45 = r.progress
        if (c.nitroActive) st.charge += 0.04
      }
    }
    assert.equal(podium.length, 6, 'authoritative race must reach a classified result')
    const seats = s.runs.map((r, i) => {
      const seat = h.lobby.racers[i],
        result = podium.find((p) => p.id === seat.id)!
      return {
        model: seat.model,
        finished: !result.failed,
        time: result.failed ? null : round(result.time),
        p45: Math.round(stats[i].gate45),
        routePct: round((100 * r.progress) / events[id].length),
        peak: round(stats[i].peak),
        hits: r.hits,
        resets: r.resets,
        nitro: round(stats[i].charge),
      }
    })
    const bots = seats.slice(2)
    return {
      id,
      name: events[id].title,
      seed,
      kind: events[id].kind,
      humanModel: car,
      referenceBoost,
      botFinishes: bots.filter((s) => s.finished).length,
      medianBotS: middle(bots.flatMap((s) => (s.time === null ? [] : [s.time]))),
      medianBotM45: middle(bots.map((s) => s.p45)),
      medianBotPeakKmh: middle(bots.map((s) => s.peak)),
      botHits: bots.reduce((a, b) => a + b.hits, 0),
      botTows: bots.reduce((a, b) => a + b.resets, 0),
      seats,
    }
  } finally {
    h.dispose()
  }
}
await R.init()
const requested = process.argv
  .slice(2)
  .filter((x) => /^\d+$/.test(x))
  .map(Number)
const matrix = requested.length ? requested : process.argv.includes('--all') ? venues : [0, 9, 12, 23]
for (const id of matrix) {
  assert.ok(venues.includes(id), 'not a network track: ' + id)
  console.log(JSON.stringify(run(id)))
}
