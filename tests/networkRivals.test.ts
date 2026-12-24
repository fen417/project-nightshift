import assert from 'node:assert/strict'
import test from 'node:test'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { idle, step } from '../shared/physics'
import { autopilot, events, Run } from '../shared/race'
import { RacingLine, Rival } from '../shared/rivals'
import { Road } from '../shared/roads'
import { Session } from '../shared/session'
import type { Driver } from '../shared/network'

test('the online braking envelope uses remaining sight distance; career retains its three stock skill profiles', async () => {
  await R.init()
  const road = new Road(
    [
      [0, 0],
      [0, 1000],
      [0, 2000],
    ],
    false,
  )
  const e = { ...events[0], route: road, start: 0, length: 1500 }
  const s = new Session(stock(6), 'Balanced', 2)
  try {
    const plan = (field: number | 'network') => new RacingLine(s.player, new Run(e), 1, field)
    for (const [level, multiplier] of [0.73, 1, 1.23].entries()) {
      const want = (s.player.spec.max / 3.6) * 0.617 * 0.974 * multiplier
      assert.ok(Math.abs(plan(level).sample(1000, 0).speed - want) < 1e-4)
    }
    const online = plan('network'),
      medium = plan(1)
    assert.ok(online.sample(1000, 0).speed > medium.sample(1000, 0).speed * 1.2)
    assert.ok(online.sample(1000, 1).speed < online.sample(1000, 0).speed)
    // The supercar gives up top speed in heavy rain; it is not expected
    // to outrun the dry-career limiter blindly on a blind wet straight.
    assert.ok(online.sample(1000, 1).speed > 35)
  } finally {
    s.dispose()
  }
})

// Same fixed-step wet grid, tyres, stock builds and two human input stand-ins.
// The control world supplies the former middle career driver via ordinary seat
// input. The treatment world lets Session.grid drive its authoritative bot seats.
function field(id: number, authoritative: boolean) {
  const drivers: Driver[] = [2, 2, 1, 0, 2, 3].map((model, i) => ({
    model,
    id: i < 2 ? 'p' + i : 'ai-seat-' + (i - 1),
    bot: i >= 2,
    ready: true,
  }))
  const s = Session.grid(id, drivers, authoritative)
  try {
    const old = authoritative ? [] : s.cars.slice(2,s.runs.length).map((c, i) => new Rival(c, s.runs[i + 2], i % 3, 1))
    assert.ok(s.cars.every((c) => Object.values(c.build.mods).every((v) => v === 0)))
    const inputs = drivers.map(() => idle)
    const bots = s.runs.slice(2)
    for (let n = 0; n < 220 / step && !bots.every((r) => r.done); n++) {
      for (let i = 0; i < s.runs.length; i++) {
        const r = s.runs[i]
        inputs[i] =
          r.done || s.countdown > 0
            ? idle
            : i < 2
              ? autopilot(s.cars[i], r, i + 1, 1.12)
              : authoritative
                ? idle
                : old[i - 2].drive(s.cars, s.weather.wet)
      }
      s.tick(idle, inputs)
    }
    for (const r of bots) {
      assert.ok(r.done && !r.failed && r.gate === r.gates.length)
      assert.equal(r.resets, 0, 'tow cannot be the performance gain')
    }
    return bots.map((r) => r.time).sort((a, b) => a - b)
  } finally {
    s.dispose()
  }
}

test('authoritative 2 human + 4 stock bots finish a technical sprint and a circuit faster without skipping gates', async () => {
  await R.init()
  let before = 0,
    after = 0
  for (const event of [12, 17]) {
    const old = field(event, false),
      next = field(event, true)
    const mid = (t: number[]) => (t[1] + t[2]) / 2
    assert.ok(mid(next) < mid(old), 'event ' + event + ': ' + old.join('/') + ' -> ' + next.join('/'))
    before += mid(old)
    after += mid(next)
  }
  assert.ok(after < before * 0.95, 'matched-grid combined median time: ' + before + ' -> ' + after)
})
