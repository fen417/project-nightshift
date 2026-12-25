import assert from 'node:assert/strict'
import test from 'node:test'
import { Spectator } from '../src/multiplayer/spectator'
import { botId, networkVersion, type Lobby } from '../shared/network'

const grid: Lobby = {
  owner: 'host',
  event: 0,
  courseVersion: networkVersion,
  racers: [
    { id: 'host', model: 0, ready: true },
    { id: 'me', model: 2, ready: true },
    { id: botId(1), model: 3, ready: true, bot: true },
    { id: 'guest', model: 0, ready: true },
  ],
}
const order = ['me', 'host', botId(1), 'guest']
const rows = () => [1, 4, 2, 3].map((position) => ({ position, done: false, failed: false }))
test('spectator waits for own finish, follows leading active seat, cycles but never changes race order', () => {
  const s = new Spectator(grid, order),
    r = rows()
  s.cycle(r, 1)
  assert.equal(s.active, false)
  assert.equal(s.target, -1)
  r[0].done = true
  const saved = JSON.stringify(r)
  s.update(r)
  assert.equal(s.target, 2)
  assert.equal(s.seats[s.target].label, 'Бот 03')
  s.cycle(r, 1)
  assert.equal(s.seats[s.target].label, 'Пилот 04')
  s.cycle(r, 1)
  assert.equal(s.target, 1)
  s.cycle(r, -1)
  assert.equal(s.target, 3)
  assert.equal(JSON.stringify(r), saved)
  assert.deepEqual(order, ['me', 'host', botId(1), 'guest'])
  r[1].position = 1
  s.update(r)
  assert.equal(s.target, 3, 'keep manually selected driver through an overtake')
})
test('eliminated owner also watches; finished, DNF and departed remote seats are never targets', () => {
  const s = new Spectator(grid, order),
    r = rows()
  r[0].failed = r[0].done = true
  s.update(r)
  assert.equal(s.target, 2)
  r[2].done = true
  s.update(r)
  assert.equal(s.target, 3)
  r[3].failed = true
  s.cycle(r, 1)
  assert.equal(s.target, 1)
  r[1].failed = r[1].done = true
  s.cycle(r, -1)
  assert.equal(s.target, -1)
  assert.equal(s.count, 0)
})
test('gamepad shoulders are edge triggered; a nitro/LB held across the finish never switches', () => {
  const s = new Spectator(grid, order)
  const p = (l: boolean, r: boolean) => ({
    buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: (i === 4 && l) || (i === 5 && r) })),
  })
  assert.equal(s.pad(p(true, false), true), 0)
  assert.equal(s.pad(p(true, false)), 0)
  assert.equal(s.pad(p(false, false)), 0)
  assert.equal(s.pad(p(false, true)), 1)
  assert.equal(s.pad(p(false, true)), 0)
  assert.equal(s.pad(p(true, true)), 0)
  assert.equal(s.pad(p(false, false)), 0)
  assert.equal(s.pad(p(true, false)), -1)
})
test('real authority/replica: after finishing the client sends no actions, keeps receiving cars and receives its one original podium', async () => {
  const { default: R } = await import('#rapier')
  await R.init()
  const [{ Link }, { RaceHost }, { idle }] = await Promise.all([
    import('../src/client'),
    import('../shared/host'),
    import('../shared/physics'),
  ])
  let now = 1000,
    ends = 0,
    moves = 0
  const link = new Link(
    {
      grid() {},
      start() {},
      disconnected() {},
      finish(rows, self) {
        ends++
        const mine = rows.find((r) => r.id === self)!
        assert.equal(mine.pos, 1)
        assert.equal(mine.prize, 1800)
        assert.equal(mine.failed, false)
      },
    },
    () => now,
  )
  const host = new RaceHost(0, (n) => link.receive('room', 'me', n))
  try {
    host.join('host', 0)
    host.join('me', 2)
    host.setBots('host', 1)
    host.toggle('host')
    host.toggle('me')
    host.loaded('host')
    host.loaded('me')
    Object.assign(link, {
      connection: {
        drive() {
          moves++
        },
        close() {},
      },
    })
    const s = host.game!,
      me = s.runs[1]
    const tick = () => {
      now += 40
      host.drive('host', { ...idle, gas: 1, seq: now, sent: now })
      host.advance(0.04)
      link.predict(idle)
    }
    for (let i = 0; i < 120; i++) tick()
    assert.ok(moves > 0)
    // Seed the completed result on the authority, not on the replica.
    me.done = true
    me.progress = me.event.length
    me.gate = me.gates.length
    tick()
    const observer = new Spectator(host.lobby, link.order),
      sent = moves,
      self = link.s!.player
    observer.update(link.s!.runs)
    assert.ok(observer.active)
    const rival = link.s!.cars[link.order.indexOf('host')],
      start = { x: rival.x, z: rival.z }
    link.pending = true
    link.neutral()
    link.predict({ ...idle, gas: 1, nitro: true, steer: 1, shift: 1 })
    for (let i = 0; i < 45; i++) tick()
    assert.equal(moves, sent)
    assert.equal(link.pending, false)
    assert.equal(link.s!.player, self)
    assert.equal(link.order[0], 'me')
    assert.ok(Math.hypot(rival.x - start.x, rival.z - start.z) > 1, 'remote playback still advanced')
    host.leave('host')
    tick()
    observer.update(link.s!.runs)
    assert.equal(link.order[observer.target], botId(1))
    s.runs[2].done = true
    tick()
    assert.equal(ends, 1)
    assert.equal(link.closed, false, 'the transport persists at the podium')
    assert.ok(host.podiumOpen)
    const atPodium = moves
    link.predict({ ...idle, gas: 1, nitro: true, steer: 1, shift: 1 })
    link.neutral()
    host.advance(0.04)
    assert.equal(moves, atPodium)
    assert.equal(ends, 1)
    assert.ok(host.nextRace('me', host.race))
    assert.equal(link.s, undefined)
    assert.equal(link.closed, false)
    assert.equal(host.lobby.owner, 'me')
    assert.equal(host.lobby.racers[0].ready, false)
    assert.equal(ends, 1)
  } finally {
    link.leave()
    link.s?.dispose()
    host.dispose()
  }
})
