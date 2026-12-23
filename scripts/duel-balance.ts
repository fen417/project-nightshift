import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { stock } from '../shared/catalog'
import { events, autopilot } from '../shared/race'
import { Session } from '../shared/session'
import { step } from '../shared/physics'
import { cost } from '../src/career'

// Fixed intervals isolate the effect of tyre upgrades from browser timing.
// These are binary pedals and steering, with the default sensitivity.
function trial(level: number, pace: number, interval: number) {
  const build = stock(6)
  let price = 0
  while (build.mods.tires < level) {
    price += cost(build, 'tires')
    build.mods.tires++
  }
  const s = new Session(build, 'Balanced', 5, events[11])
  try {
    const r = s.run!,
      c = s.player
    let previous = 0,
      remainder = 0,
      steer = 0,
      gas = 1,
      brake = 0
    for (let i = 0; i < 26500 && !r.done; i++) {
      if (c.speed > 7 && i % interval === 0) {
        const a = autopilot(c, r, 3, pace)
        if (previous * a.steer < 0) remainder = 0
        remainder += a.steer
        steer = remainder > 0.48 ? 1 : remainder < -0.48 ? -1 : 0
        remainder -= steer
        previous = a.steer
        gas = Number(a.gas > 0.13)
        brake = Number(!gas && a.brake > 0.16)
      }
      if (r.stall > 2) {
        s.reset()
        gas = 1
        steer = brake = 0
      }
      s.tick({ steer: steer * 0.95, gas, brake, hand: false })
    }
    assert.ok(
      r.done && r.gate === r.gates.length,
      JSON.stringify({ level, pace, interval, gate: r.gate, resets: r.resets }),
    )
    return {
      level,
      price,
      pace,
      ms: interval * step * 1000,
      rank: r.position,
      time: +r.time.toFixed(2),
      hits: r.hits,
      resets: r.resets,
    }
  } finally {
    s.dispose()
  }
}
await R.init()
for (const level of [0, 1, 2]) {
  const rows = [1.06, 1.12].flatMap((pace) => [4, 6, 7, 8].map((t) => trial(level, pace, t)))
  console.table(rows)
  const wins = rows.filter((r) => r.rank === 1).length
  console.log('Level', level, 'wins', wins, 'of', rows.length)
  // The baseline should be winnable and losable. Upgrades can turn a
  // contested finish into a clean sweep, but should never require a tow.
  if (!level) assert.ok(wins > 0 && wins < rows.length, 'stock duel has no competition')
  else assert.ok(wins >= rows.length / 2, 'upgraded car cannot compete')
  assert.ok(rows.every((r) => r.resets <= 1))
}
