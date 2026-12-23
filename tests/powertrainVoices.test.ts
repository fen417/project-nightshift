import test from 'node:test'
import assert from 'node:assert/strict'
import { models, stock, tune } from '../shared/catalog'
import { powertrain, shiftAccent } from '../src/audio/powertrain'

test('ten distinct installed signatures separate pipe and induction even at identical revs', () => {
  const pairs = new Set<string>()
  for (const [i, spec] of models.entries()) {
    const m = stock(i).mods,
      quiet = powertrain(spec, 0.4, 0.1, m, false),
      push = powertrain(spec, 0.4, 0.9, m, false),
      cabin = powertrain(spec, 0.4, 0.9, m, true)
    assert(push.pipeLevel > quiet.pipeLevel * 1.8 && push.inletLevel > quiet.inletLevel * 3)
    assert(cabin.pipeLevel < push.pipeLevel && cabin.cabinHz < push.cabinHz)
    assert.equal(push.boost, 0)
    const hot = powertrain(spec, 0.8, 0.9, { ...m, turbo: 2, exhaust: 2, intake: 2 }, false)
    assert(hot.boost > 0 && hot.pop > push.pop && hot.pipeLevel > push.pipeLevel)
    assert.equal(powertrain(spec, 0.1, 0, m, false).pop, 0)
    pairs.add([Math.round(push.pipeHz), Math.round(push.inletHz)].join(':'))
  }
  assert.equal(pairs.size, models.length)
})
test('shift accents read the installed gear spacing, direction and applied pedal', () => {
  const b = stock(0),
    spec = tune(b),
    up = shiftAccent(spec, 2, 3, 0.8)
  assert(shiftAccent(spec, 3, 2, 0.8).hz > up.hz)
  assert(shiftAccent(spec, 2, 3, 0).level < up.level)
  assert(shiftAccent(spec, 1, -1, 0.8).level < up.level)
  b.gearing[2] = 1.25
  assert.notEqual(shiftAccent(tune(b), 2, 3, 0.8).level, up.level)
})
