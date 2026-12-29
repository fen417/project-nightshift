// Run from the repository root with node --import tsx scripts/check-server.ts
// Pass the packaged server entry as the first argument to exercise its bundle.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { Client, type Room } from '@colyseus/sdk'
import { networkVersion, readyIntent, type Lobby, type Snapshot } from '../shared/network'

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
function track(room: Room) {
  seats.push(room)
  room.onMessage('grid', (grid: Lobby) => grids.set(room, grid))
  room.onMessage('start', (grid: Lobby) => room.send('loaded', grid.race))
  room.onMessage('frame', (frame: Snapshot) => frames.set(room, frame))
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
  const owner = await client().create('street', { ...options, listed: true })
  track(owner)
  await until(() => grids.has(owner))
  const code = owner.roomId
  assert.match(code, /^S[A-HJ-NP-Z2-9]{8}$/)
  await assert.rejects(client().create('street', options), { code: 503 })
  assert.deepEqual(await read('/rooms'), [{ code, event: 57, model: 3, players: 1, ready: 0 }])
  for (let i = 1; i < 4; i++) track(await client().joinById(code, options))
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
    console.log('Private and public rooms, CORS, 4 clients, loading and live race passed.', frames.get(owner)?.seq)
  } finally {
    clearInterval(timer)
  }
} finally {
  await Promise.allSettled(seats.map((seat) => seat.leave()))
  await server.gracefullyShutdown(false)
}
