import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Client, type Room } from '@colyseus/sdk'
import { Session } from '../shared/session'
import { autopilot } from '../shared/race'
import { validFrame, validLobby, validPodium } from '../src/multiplayer/validation'
import { networkVersion, readyIntent, type Lobby, type Result, type Snapshot } from '../shared/network'

// The drivers only read regular SDK snapshots. No test can move a server
// car or force the finish. Delay and drop commands before the ordered socket.
process.env.HOST = '127.0.0.1'
process.env.PORT = '2576'
delete process.env.DATABASE_URL
const { server } = await import('../server/index')
const url = 'ws://127.0.0.1:2576'
const rooms: Room[] = []
const lobbies = new Map<Room, Lobby>()
const results: Result[][] = []
let seats: string[] = []
let grid: Session | undefined
const received = [0, 0, 0, 0]
const starts = [0, 0, 0, 0]
const last = [0, 0, 0, 0]
const lag = [8, 36, 62, 17, 45, 13, 72, 22, 8]
let skipped = 0,
  duplicates = 0,
  dropped = 0,
  resumed = 0,
  quit = false
let finalDisconnect = false,
  recoveredFinish = false,
  returning = false
let failure: unknown
let closed = false
const check = (action: () => void) => {
  try {
    action()
  } catch (e) {
    failure ??= e
  }
}
try {
  for (let i = 0; i < 4; i++) {
    const sdk = new Client(url)
    const room = i
      ? await sdk.joinById(rooms[0].roomId, { model: i, physicsVersion: networkVersion })
      : await sdk.create('street', { event: 0, model: 0, physicsVersion: networkVersion })
    rooms.push(room)
    Object.assign(room.reconnection, { minUptime: 0, maxRetries: 6, maxDelay: 1000 })
    room.onMessage('grid', (lobby: Lobby) => lobbies.set(room, lobby))
    room.onMessage('start', (body: Lobby) =>
      check(() => {
        assert.ok(validLobby(body, room.sessionId))
        assert.equal(body.racers.length, 4)
        if (!grid) {
          seats = body.racers.map((d) => d.id)
          grid = Session.grid(body.event, body.racers)
        }
        assert.equal(room.sessionId, seats[i])
        starts[i]++
        room.send('loaded',body.race)
      }),
    )
    room.onDrop(() => {
      dropped++
    })
    room.onReconnect(() =>
      check(() => {
        assert.equal(room.sessionId, seats[i])
        if (i === 1) returning = true
        if (i === 0) recoveredFinish = true
        resumed++
      }),
    )
    room.onMessage('frame', (f: Snapshot) =>
      check(() => {
        const run = grid!.runs[i],
          c = grid!.cars[i]
        assert.ok(validFrame(f, seats, run.gates.length))
        assert.ok(f.clock >= last[i])
        last[i] = f.clock
        const seq = ++received[i]
        const p = f.states[i]
        assert.equal(p.id, room.sessionId)
        if (i === 1 && f.clock > 1.2 && !dropped) {
          void room.leave(false)
          return
        }
        if (i === 3 && f.clock > 4 && !quit) {
          quit = true
          void room.leave()
          return
        }
        // Lose a second socket while waiting at the finish, then resume
        // after the last moving car finishes and the room has broadcast end.
        if (
          i === 0 &&
          p.done &&
          !finalDisconnect &&
          f.states.some((d) => !d.done && d.progress > run.event.length - 16)
        ) {
          finalDisconnect = true
          room.reconnection.minDelay = 1900
          room.reconnection.maxDelay = 1900
          void room.leave(false)
          return
        }
        if (p.done || (i === 3 && quit)) return
        if (seq % 13 === 0) {
          skipped++
          return
        }
        Object.assign(c, {
          x: p.x,
          z: p.z,
          yaw: p.yaw,
          speed: p.speed,
          lateral: p.vx * Math.cos(p.yaw) - p.vz * Math.sin(p.yaw),
        })
        Object.assign(run, { time: p.time, progress: p.progress, gate: p.gate })
        const input = autopilot(c, run, i, [1.04, 0.98, 0.83, 0.78][i])
        const data = { ...input, race:f.race, seq, sent: performance.now() }
        setTimeout(
          () => {
            if (closed || !room.connection.isOpen || room.reconnection.isReconnecting || (i === 3 && quit))
              return
            room.send('drive', data)
            if (seq % 17 === 0) {
              room.send('drive', { ...data, seq: seq - 1, steer: 1, brake: 1, reset: true })
              duplicates++
            }
          },
          lag[(seq + i) % lag.length],
        )
      }),
    )
    room.onMessage('end', ({rows}: {race:number;rows:Result[]}) =>
      check(() => {
        assert.ok(!results[i])
        assert.ok(validPodium(rows, seats))
        results[i] = rows
      }),
    )
  }
  for (const room of rooms) room.send('list')
  const gridDeadline = performance.now()+5000
  while (!rooms.every(r => lobbies.get(r)?.racers.length === rooms.length) && performance.now() < gridDeadline) await delay(20)
  for (const room of rooms) {
    const lobby = lobbies.get(room)
    assert.ok(lobby && lobby.racers.length === rooms.length)
    room.send('ready', readyIntent(lobby, room.sessionId))
  }
  const until = performance.now() + 74000
  while (!failure && results.filter(Boolean).length < 3 && performance.now() < until) await delay(40)
  if (failure) throw failure
  const podium = results[0]?.map((d) => ({
    seat: seats.indexOf(d.id) + 1,
    place: d.pos,
    seconds: d.time,
    prize: d.prize,
    dnf: d.failed,
  }))
  const report = {
    received,
    starts,
    skipped,
    duplicates,
    dropped,
    resumed,
    returning,
    recoveredFinish,
    quit,
    lag,
    podium,
  }
  console.log(JSON.stringify(report))
  assert.deepEqual(starts, [1, 1, 1, 1])
  assert.ok(quit && skipped > 50 && duplicates > 50 && returning)
  assert.deepEqual(results[0], results[1])
  assert.deepEqual(results[1], results[2])
  assert.deepEqual(
    podium?.map((d) => d.prize),
    [1800, 1200, 800, 0],
  )
  assert.equal(podium[3].seat, 4)
  assert.ok(podium[3].dnf)
  assert.equal(resumed, 2)
  assert.equal(dropped, 2)
  assert.ok(recoveredFinish)
  if (process.env.CAPTURES) {
    await mkdir(process.env.CAPTURES, { recursive: true })
    await writeFile(join(process.env.CAPTURES, 'grid.json'), JSON.stringify(report, null, 2) + '\n')
  }
} finally {
  closed = true
  grid?.dispose()
  await Promise.allSettled(rooms.map((room) => room.leave()))
  await server.gracefullyShutdown(false)
}
