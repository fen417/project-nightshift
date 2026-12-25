// Actual localhost WebSockets, dedicated room, SDK and two unmodified Links.
// No public directory, privileged inputs, teleports or server state writes.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { createServer } from 'node:net'
import { Client } from '@colyseus/sdk'
import { networkVersion } from '../shared/network.ts'
import { Link } from '../src/client.ts'
import { autopilot } from '../shared/race.ts'
import { models, stock } from '../shared/catalog.ts'
import { newLayer, MAX_VINYL_LAYERS } from '../shared/garageStudio.ts'
const hostTune=stock(6), guestTune=stock(6)
hostTune.mods.engine=3; hostTune.paint='#ff0088'; hostTune.plate='HOST6'
guestTune.mods.engine=1; guestTune.paint='#11cc55'; guestTune.plate='GUEST6'
const garage = tune => models.map((_,id)=>{
  const b=id===6?tune:stock(id)
  b.layers=Array.from({length:MAX_VINYL_LAYERS},(_,i)=>newLayer(i))
  return b
})
const hostGarage=garage(hostTune), guestGarage=garage(guestTune)
// Optional disconnect of the guest's actual client WebSocket, never the room
// or authoritative sim. Keep the same Link/session and finish the entire race.
const reconnect = process.argv.includes('--reconnect')
const lobbyOnly = process.argv.includes('--lobby-only')
let guestRoom
// Capture the SDK room after a successful join, not every WebSocket constructor.
// The SDK freezes its socket constructor on module import; stale-client version
// checks may also create sockets. Neither is the guest's live race connection.
const joinById = Client.prototype.joinById
if (reconnect)
  Client.prototype.joinById = async function (...args) {
    const room = await joinById.apply(this, args)
    guestRoom = room
    return room
  }
const probe = createServer()
await new Promise((ok) => probe.listen(0, '127.0.0.1', ok))
const port = probe.address().port
await new Promise((ok) => probe.close(ok))
process.env.HOST = '127.0.0.1'
process.env.PORT = String(port)
delete process.env.DATABASE_URL
const { server } = await import('../server/index.ts')
const url = 'ws://127.0.0.1:' + port
const seats = [],
  errors = []
const until = async (f, timeout = 5500) => {
  const begin = Date.now()
  while (!f()) {
    if (errors.length) throw Error(errors.join(';'))
    if (Date.now() - begin > timeout) throw Error('Timed out: ' + String(f))
    await sleep(20)
  }
}
function seat() {
  const state = { grid: null, rows: null, starts: 0, link: null, room: '', timer: null }
  seats.push(state)
  state.link = new Link({
    grid(code, g) {
      state.grid = g
      state.room = code
    },
    start() {
      state.starts++
    },
    finish(rows) {
      state.rows = rows
      clearInterval(state.timer)
    },
    disconnected(why) {
      errors.push(why ?? 'disconnected')
    },
  })
  return state
}
try {
  const [a, b] = [seat(), seat()]
  await a.link.connect({ server: url, event: 0, model: 0, garage:hostGarage, code: '', name: 'Ночь' })
  await until(() => a.room)
  // A previous installation must never occupy a seat in the current world simulation.
  const stale = new Client(url)
  await assert.rejects(
    stale.joinById(a.room, { model: 0, physicsVersion: networkVersion - 1 }),
    /версии физики/,
  )
  assert.equal(a.grid.racers.length, 1)
  await b.link.connect({ server: url, event: 0, model: 1, garage:guestGarage, code: a.room, name: 'Гонщик' })
  await until(() => b.grid?.racers.length === 2 && a.grid?.racers.length === 2)
  assert.equal(a.grid.owner, a.link.self)
  assert.equal(b.grid.owner, a.link.self)
  assert.deepEqual(b.grid.racers.map(d => d.name), ['Ночь', 'Гонщик'])
  a.link.ready()
  await until(() => b.grid.racers[0].ready)
  b.link.changeModel(3)
  await until(() => [a,b].every(s => s.grid.racers[1].model === 3 && s.grid.racers[0].ready && !s.grid.racers[1].ready))
  a.link.ready()
  await until(()=>!b.grid.racers[0].ready)
  b.link.ready()
  await until(() => a.grid.racers[1].ready)
  a.link.changeModel(1)
  await until(() => [a,b].every(s => s.grid.racers[0].model === 1 && !s.grid.racers[0].ready && s.grid.racers[1].ready))
  a.link.changeModel(0)
  b.link.setBots(4)
  b.link.setEvent(12)
  b.link.changeModel(8)
  await until(() => a.grid.racers[1].model === 8)
  assert.equal(a.grid.event, 0)
  assert.equal(a.grid.racers.length, 2)
  await until(() => a.grid.racers[1].ready)
  a.link.setEvent(4)
  await until(() => b.grid.event === 4)
  assert.ok(!a.grid.racers[1].ready && !b.grid.racers[1].ready)
  a.link.setEvent(0)
  b.link.changeModel(0)
  a.link.setBots(4)
  await until(() => b.grid.racers.length === 6 && b.grid.event === 0 && a.grid.racers[1].model === 0)
  const bots = (s) => s.grid.racers.filter((d) => d.bot).map((d) => d.model)
  const middle = bots(b)
  assert.deepEqual(middle.slice().sort(), [0, 1, 2, 3])
  assert.deepEqual(bots(a), middle)
  a.link.changeModel(7)
  b.link.changeModel(7)
  await until(() => [a, b].every((s) => s.grid.racers.slice(0, 2).every((d) => d.model === 7)))
  const low = bots(a)
  assert.deepEqual(bots(b), low)
  assert.ok(low.every((id) => id === 7 || id === 8))
  b.link.changeModel(6)
  await until(() => [a, b].every((s) => s.grid.racers[1].model === 6))
  const unlocked = bots(b)
  assert.deepEqual(bots(a), unlocked)
  assert.equal(new Set(unlocked).size, 4)
  assert.ok(unlocked.every((id) => id >= 0 && id <= 6))
  b.link.changeModel(7)
  await until(() => [a, b].every((s) => s.grid.racers[1].model === 7))
  assert.deepEqual(bots(b), low)
  a.link.changeModel(0)
  b.link.changeModel(0)
  await until(() => [a, b].every((s) => s.grid.racers.slice(0, 2).every((d) => d.model === 0)))
  assert.deepEqual(bots(a), middle)
  assert.deepEqual(bots(b), middle)
  console.log(
    'authoritative guest-dependent bot draws on both SDK/Link clients',
    JSON.stringify({ low, middle, unlocked }),
  )
  a.link.setCommonCar(true)
  await until(()=>b.grid.commonCar && b.grid.racers.every(d=>d.model===0))
  b.link.ready()
  await until(()=>a.grid.racers[1].ready)
  a.link.changeModel(6)
  await until(()=>b.grid.racers.every(d=>d.model===6))
  assert.ok(b.grid.racers[1].ready)
  assert.deepEqual(b.grid.racers.map(d=>d.build),[hostTune,guestTune,undefined,undefined,undefined,undefined])
  assert.ok(!JSON.stringify(b.grid).includes('garage'))
  if (!lobbyOnly) {
    a.link.setCommonCar(false)
    await until(()=>!b.grid.commonCar)
    assert.deepEqual(bots(a),middle)
    b.link.ready()
    await until(()=>a.grid.racers[1].ready)
  }
  a.link.ready()
  await until(() => a.starts === 1 && b.starts === 1)
  if(lobbyOnly){
    assert.deepEqual(a.link.s.player.build,hostTune)
    assert.deepEqual(b.link.s.player.build,guestTune)
    assert.deepEqual(a.link.s.cars[1].build,guestTune)
    assert.deepEqual(b.link.s.cars[1].build,hostTune)
    assert.ok(a.link.s.cars.slice(2,6).every(c=>JSON.stringify(c.build)===JSON.stringify(stock(6))))
  }
  for (const seat of [a, b])
    assert.deepEqual(
      seat.link.s.cars.slice(2, seat.link.s.runs.length).map((c) => c.build.id),
      lobbyOnly ? [6,6,6,6] : middle,
    )
  if (lobbyOnly) {
    console.log('Dedicated lobby names, preserved readiness, full ten-model workshop directories, independent common-model tuning, stock bots and final start verified')
  } else {
  a.link.loaded()
  await until(() => b.link.latest?.loaded === 1 && b.link.latest?.required === 2)
  await sleep(1100)
  assert.ok(a.link.loading && b.link.loading)
  assert.equal(a.link.latest.clock, 0)
  assert.equal(b.link.latest.countdown, 4)
  b.link.loaded()
  await until(() => !a.link.loading && !b.link.loading)
  const observed = [a.link.s.countdown, b.link.s.countdown]
  assert.ok(observed.every((n) => n >= 3.7 && n <= 4))
  for (const [i, seat] of seats.entries()) {
    let last = performance.now(),
      acc = 0
    seat.timer = setInterval(() => {
      const now = performance.now()
      acc += Math.min(0.12, (now - last) * 0.001)
      last = now
      while (acc >= 0.01) {
        const s = seat.link.s
        seat.link.predict(autopilot(s.player, s.run, i, 1))
        acc -= 0.01
      }
    }, 9)
  }
  if (reconnect) {
    await until(() => b.link.latest?.clock > 1.1, 10000)
    const id = b.link.self,
      clock = b.link.latest.clock
    assert.equal(guestRoom?.sessionId, id)
    const socket = guestRoom.connection.transport.ws
    assert.equal(socket.readyState, 1)
    socket.close()
    await until(() => b.link.reconnecting && !b.link.latest, 3000)
    await until(() => !b.link.reconnecting && b.link.latest?.clock > clock, 8000)
    assert.equal(b.link.self, id)
    console.log(
      'actual WebSocket guest recovered same seat and a fresh frame',
      JSON.stringify({ clock, before: id, after: b.link.self, resumed: b.link.latest.clock }),
    )
  }
  await until(() => a.rows && b.rows, 140000)
  assert.deepEqual(a.rows, b.rows)
  assert.equal(a.rows.length, 6)
  assert.deepEqual(
    a.rows.map((r) => r.pos),
    [1, 2, 3, 4, 5, 6],
  )
  assert.ok(a.rows.every((r) => Number.isFinite(r.prize)))
  assert.ok(a.rows.filter((r) => r.id.startsWith('ai-') && !r.failed).length >= 3)
  console.log(
    'actual Colyseus/SDK/Link six-seat race:',
    JSON.stringify({ countdown: observed, loadWaitMs: 1100, finish: a.rows }),
  )
  }
} finally {
  if (reconnect) Client.prototype.joinById = joinById
  for (const s of seats) {
    clearInterval(s.timer)
    s.link.leave()
    s.link.s?.dispose()
  }
  await server.gracefullyShutdown(false)
}
