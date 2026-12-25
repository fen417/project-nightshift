import assert from 'node:assert/strict'
import test from 'node:test'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { BotGarage, botChoices } from '../shared/botGarage'
import { models } from '../shared/catalog'
import { validLobby } from '../src/multiplayer/validation'

test('fair stock pools reflect all humans: protect the 70 hp start, offer normal mids, any flagship unlocks fast cars', () => {
  assert.deepEqual(botChoices([7]), [7, 8])
  assert.deepEqual(botChoices([8, 9]), [7, 8, 9])
  assert.deepEqual(botChoices([0]), [0, 1, 2, 3])
  assert.deepEqual(botChoices([7, 1]), [0, 1, 3])
  assert.deepEqual(botChoices([5, 7]), [0, 1, 2, 3])
  for (let id = 0; id < models.length; id++) {
    assert.equal(botChoices([7, id]).includes(6), id === 6)
    assert.deepEqual(botChoices([7, id]), botChoices([id, 7]))
  }
  assert.deepEqual(botChoices([7, 6]), [0, 1, 2, 3, 4, 5, 6])
})
test('shuffled room order is reproducible, varied between rooms, and exhausts eligible models before any repeats', () => {
  const hist = Array(10).fill(0),
    orders = new Set<string>(),
    singleTop: number[] = []
  for (let i = 0; i < 1024; i++) {
    const g = new BotGarage(i)
    const a = g.picks([0], 5),
      b = g.picks([6, 7], 4)
    assert.deepEqual(a, new BotGarage(i).picks([0], 5))
    assert.deepEqual(a.slice(0, 3), g.picks([0], 3))
    assert.equal(new Set(a.slice(0, 4)).size, 4)
    assert.equal(new Set(b).size, 4)
    assert.deepEqual(g.picks([7], 0), [])
    hist[a[0]]++
    orders.add(a.join(','))
    singleTop.push(b[0])
  }
  assert.equal(orders.size, 24)
  assert.ok(hist.slice(0, 4).every((v) => v > 180 && v < 320))
  const n = singleTop.filter((x) => x === 6).length
  assert.ok(n > 90 && n < 220, 'eligible but not mandatory for any one rival: ' + n)
  console.log('1024 seeded fields: normal first pick histogram', hist.slice(0, 4), 'flagship first pick', n)
})
test('Yarix owner / Ion guest: edits and exits immediately reclassify; no redraw by readiness, route, count cycling, or after lock', async () => {
  await R.init()
  let reports = 0
  const seed = Array.from({ length: 64 }, (_, i) => i).find(
    (i) => new BotGarage(i).picks([7, 6], 4)[0] === 6,
  )!
  const h = new RaceHost(
      0,
      () => {
        reports++
      },
      seed,
    ),
    bots = () => h.lobby.racers.filter((d) => d.bot).map((d) => d.model)
  try {
    h.join('owner', 7, 'yg')
    h.setBots('owner', 4)
    const low = bots()
    assert.equal(new Set(low).size, 2)
    h.join('guest', 6, 'zz')
    assert.equal(h.lobby.owner, 'owner')
    const high = bots()
    assert.equal(high[0], 6)
    assert.ok(validLobby(h.lobby, 'guest'))
    assert.deepEqual(
      h.lobby.racers.slice(0, 2).map((d) => d.plate),
      ['YG', 'ZZ'],
    )
    assert.ok(h.lobby.racers.filter((d) => d.bot).every((d) => d.ready && d.plate === undefined))
    h.toggle('guest')
    const n = reports
    h.setBots('owner', 4)
    h.changeModel('guest', 6)
    h.setEvent('owner', 0)
    assert.equal(reports, n)
    assert.ok(h.lobby.racers[1].ready)
    assert.deepEqual(bots(), high)
    h.toggle('guest')
    h.setBots('owner', 2)
    assert.deepEqual(bots(), high.slice(0, 2))
    h.setBots('owner', 0)
    h.setBots('owner', 4)
    h.setEvent('owner', 4)
    assert.deepEqual(bots(), high)
    h.changeModel('guest', 7)
    assert.deepEqual(bots(), low)
    h.changeModel('guest', 6)
    assert.deepEqual(bots(), high)
    h.leave('guest')
    assert.deepEqual(bots(), low)
    h.join('guest2', 6)
    assert.deepEqual(bots(), high)
    h.toggle('owner')
    h.toggle('guest2')
    const modelsAtLock = h.lobby.racers.map((d) => d.model)
    assert.deepEqual(
      h.game!.cars.slice(0,h.game!.runs.length).map((c) => c.build.id),
      modelsAtLock,
    )
    assert.ok(h.game!.cars.slice(0,h.game!.runs.length).every((c) => Object.values(c.build.mods).every((x) => x === 0)))
    assert.ok(!h.changeModel('guest2', 7))
    assert.ok(!h.setBots('owner', 0))
    h.loaded('owner')
    h.loaded('guest2')
    h.advance(0.04)
    h.leave('guest2')
    assert.deepEqual(
      h.lobby.racers.map((d) => d.model),
      modelsAtLock,
    )
  } finally {
    h.dispose()
  }
})
test('every legal human/AI split stays within six and uses unique authoritative seat ids', () => {
  for (let humans = 1; humans <= 6; humans++) {
    const h = new RaceHost(0, () => {}, 17)
    try {
      for (let n = 0; n < humans; n++) assert.ok(h.join('h' + n, n === humans - 1 ? 6 : 7))
      for (let count = 0; count <= 6 - humans; count++) {
        assert.ok(h.setBots('h0', count))
        assert.equal(h.lobby.racers.length, humans + count)
        assert.equal(new Set(h.lobby.racers.map((d) => d.id)).size, humans + count)
        assert.ok(validLobby(h.lobby, 'h0'))
      }
      assert.ok(!h.setBots('h0', 7 - humans))
    } finally {
      h.dispose()
    }
  }
})
