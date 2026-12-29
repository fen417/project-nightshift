// Run from the repository root with node --import tsx scripts/check-server.ts
// Pass the packaged server entry as the first argument to exercise its bundle.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { Client, type Room } from '@colyseus/sdk'
import { networkVersion, readyIntent, type Lobby, type Snapshot } from '../shared/network'
import { unpackFrame } from '../shared/raceWire'
import { open } from '../src/multiplayer/colyseus'

const socket = createServer().listen(0, '127.0.0.1')
await once(socket, 'listening')
const address = socket.address()
assert(address && typeof address === 'object')
socket.close()
await once(socket, 'close')
process.env.HOST = '127.0.0.1'
process.env.SERVER_PORT = String(address.port)
process.env.NIGHTSHIFT_MAX_ROOMS = '1'
delete process.env.DATABASE_URL
const endpoint = '127.0.0.1:' + address.port
const { server } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : '../server/index.ts')
const origin = 'https://fen417.github.io'
async function read(route: string) {
  const response = await fetch('http://' + endpoint + route, { headers: { Origin: origin } })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('access-control-allow-origin'), origin)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  return response.json()
}
async function until(test: () => boolean) {
  const deadline = Date.now() + 16000
  while (!test()) {
    assert(Date.now() < deadline, 'Timeout waiting for ' + test)
    await delay(25)
  }
}
const options = { event: 57, model: 3, physicsVersion: networkVersion }
const client = () => new Client('ws://' + endpoint)
const seats: Room[] = []
const grids = new Map<Room, Lobby>(), frames = new Map<Room, Snapshot>()
function track(room: Room, compact = false) {
  seats.push(room)
  let roster: string[] = []
  room.onMessage('grid', (grid: Lobby) => grids.set(room, grid))
  room.onMessage('start', (grid: Lobby) => {
    roster = grid.racers.map((r) => r.id)
    room.send('loaded', grid.race)
  })
  room.onMessage('frame', (value: Snapshot | Uint8Array) => {
    if (ArrayBuffer.isView(value)) {
      assert(compact && value.byteOffset > 0)
      const frame = unpackFrame(new Uint8Array(value).buffer, roster)
      assert(frame && frame.states.length === roster.length)
      frames.set(room, frame)
    } else {
      assert(!compact || value.loading, 'expected compact frame after loading')
      frames.set(room, value)
    }
  })
  room.onMessage('cancel', () => {})
  room.send('list')
}
try {
  assert.deepEqual(await read('/health'), { game: 'nightshift', protocol: networkVersion })
  const cors = await fetch('http://' + endpoint + '/matchmake/create/street', {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
  })
  assert.equal(cors.status, 204)
  assert.equal(cors.headers.get('access-control-allow-origin'), origin)
  const hidden = await client().create('street', options)
  track(hidden)
  await until(() => grids.has(hidden))
  assert.deepEqual(await read('/rooms'), [])
  await hidden.leave()
  seats.pop()
  const owner = await client().create('street', { ...options, listed: true, compact: true })
  track(owner, true)
  await until(() => grids.has(owner))
  const code = owner.roomId
  assert.match(code, /^S[A-HJ-NP-Z2-9]{8}$/)
  await assert.rejects(client().create('street', options), { code: 503 })
  assert.deepEqual(await read('/rooms'), [{ code, event: 57, model: 3, players: 1, ready: 0 }])
  for (let i = 1; i < 4; i++) {
    const compact = i === 2
    track(await client().joinById(code, compact ? { ...options, compact } : options), compact)
  }
  await until(() => seats.every((seat) => grids.get(seat)?.racers.length === seats.length))
  assert.deepEqual(await read('/rooms'), [{ code, event: 57, model: 3, players: 4, ready: 0 }])
  for (const seat of seats) seat.send('ready', readyIntent(grids.get(seat)!, seat.sessionId))
  await until(() => seats.every((seat) => frames.has(seat) && !frames.get(seat)!.loading))
  assert.deepEqual(await read('/rooms'), [])
  let seq = 0
  const timer = setInterval(() => {
    ++seq
    for (const seat of seats) seat.send('drive', { seq, sent: performance.now(), race: 1, gas: 1, brake: 0, steer: 0, hand: false })
  }, 40)
  try {
    await until(() => seats.every((seat) => {
      const states = frames.get(seat)?.states
      return states?.length === 4 && states.every((state) => state.speed > 5)
    }))
    for (const seat of seats) {
      assert.deepEqual(frames.get(seat)?.states.map((d) => d.id), seats.map((s) => s.sessionId))
    }
    console.log('Private and public rooms, CORS, 4 mixed clients, loading and live race passed.', frames.get(owner)?.seq)
  } finally {
    clearInterval(timer)
  }
  await Promise.all(seats.map((seat) => seat.leave()))
  seats.length = 0
  // Exercise the shipping transport, including its handling of an SDK byte
  // view that begins after the message header, not at buffer offset zero.
  const drivers: Awaited<ReturnType<typeof open>>[] = []
  const gridBySeat: Lobby[] = [], running: Snapshot[] = []
  let invite = ''
  try {
    for (let i = 0; i < 2; i++) {
      drivers.push(await open({ server: 'ws://' + endpoint, code: invite, event: 57, model: 3 }, {
        receive(id, _self, notice) {
          if (notice.type === 'grid') { invite = id; gridBySeat[i] = notice.body }
          if (notice.type === 'start') drivers[i].loaded()
          if (notice.type === 'frame' && !notice.body.loading) running[i] = notice.body
        },
        disconnected() {},
        recovering() {},
      }))
      await until(() => gridBySeat[i]?.racers.length === i + 1)
    }
    await until(() => gridBySeat[0].racers.length === 2)
    for (const driver of drivers) driver.ready()
    await until(() => drivers.every((_, i) => !!running[i]))
    for (const frame of running) assert.deepEqual(frame.states.map((d) => d.id), gridBySeat[0].racers.map((r) => r.id))
    console.log('Two compact WSS transports confirmed the same race roster.')
  } finally {
    for (const driver of drivers) driver.close()
  }
} finally {
  await Promise.allSettled(seats.map((seat) => seat.leave()))
  await server.gracefullyShutdown(false)
}
