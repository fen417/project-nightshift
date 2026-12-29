import { randomInt } from 'node:crypto'
import { Server, Room, Protocol, ServerError, createEndpoint, createRouter, getMessageBytes, matchMaker, type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import R from '@dimforge/rapier3d-compat'
import { shareSnapshotEncoding } from '../shared/snapshotEncoder'
import { packFrame } from '../shared/raceWire'
import { FramePriority, LatestSend } from '../shared/freshWire'
import type { Snapshot } from '../shared/network'
import { RaceHost } from '../shared/host'
import { compatiblePhysics, maxRaceEntrants, networkVersion, raceCapacity, rematchSeconds, type Result } from '../shared/network'
import { record, initStore, closeStore } from './store'

const reconnectSeconds = 8
// A race runs a 100 Hz physics world. Bound simultaneous worlds on small
// shared containers and free slots left in the lobby by inactive clients.
const roomLimit = Number(process.env.NIGHTSHIFT_MAX_ROOMS || 1)
if (!Number.isSafeInteger(roomLimit) || roomLimit < 1) throw Error('Invalid NIGHTSHIFT_MAX_ROOMS')
// The extra leading S lets a link or pasted invite select the correct
// transport without looking up private room codes in either directory.
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const rooms = new Map<string, Street>()
function inviteCode() {
  let code: string
  do {
    code = 'S' + Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join('')
  } while (rooms.has(code))
  return code
}

class Street extends Room {
  maxClients = maxRaceEntrants
  maxMessagesPerSecond = 80
  private host!: RaceHost
  private podium?: {race:number; rows:Result[]}
  private lastPodium?: {race:number; rows:Result[]}
  private rematch?: ReturnType<Room['clock']['setTimeout']>
  // Cache each format separately. A mixed lobby can contain older clients
  // that did not request the compact format. Session IDs survive reconnects.
  private compact = new Set<string>()
  private roster: string[] = []
  private encode = shareSnapshotEncoding((f: Snapshot) => getMessageBytes.raw(Protocol.ROOM_DATA, 'frame', f))
  private binary = shareSnapshotEncoding((f: Snapshot) => {
    const bytes = packFrame(f, this.roster)
    return bytes
      ? getMessageBytes.raw(Protocol.ROOM_DATA_BYTES, 'frame', undefined, new Uint8Array(bytes))
      : this.encode(f)
  })
  private sendFrame(client: Client, frame: Snapshot) {
    client.enqueueRaw(this.compact.has(client.sessionId) ? this.binary(frame) : this.encode(frame))
  }
  private lanes = new Map<Client, { phase: FramePriority; queue: LatestSend<Snapshot> }>()
  private dropQueue(client: Client) {
    this.lanes.get(client)?.queue.clear()
    this.lanes.delete(client)
  }

  private listed = false
  listing() {
    const { event, laps, racers, owner } = this.host.lobby
    if (!this.listed || this.locked || this.host.game || this.host.ended ||
        !racers.length || racers.length >= raceCapacity(event)) return
    const creator = racers.find((d) => d.id === owner)
    if (!creator) return
    // Invite and lobby summary only. Never publish builds, names or session IDs.
    return { code: this.roomId, event, laps, model: creator.model, players: racers.length,
      ready: racers.filter((d) => d.ready).length }
  }

  onCreate(options: { event?: number; listed?: boolean }) {
    if (rooms.size >= roomLimit) throw new ServerError(503, 'Сервер занят. Попробуйте позже или создайте комнату WebRTC.')
    this.roomId = inviteCode()
    this.listed = options.listed === true
    if (!this.listed) void this.setPrivate()
    let lastActivity = performance.now()
    this.clock.setInterval(() => {
      if (!this.host.game && performance.now() - lastActivity >= 15 * 60 * 1000) void this.disconnect()
    }, 30000)
    this.host = new RaceHost(options.event ?? 0, (notice) => {
      if (notice.type === 'grid') lastActivity = performance.now()
      if (notice.type === 'frame') {
        for (const c of this.clients) {
          let lane = this.lanes.get(c)
          if (!lane) {
            const ref = c.ref as { bufferedAmount?: number }
            lane = {
              phase: new FramePriority(),
              queue: new LatestSend(
                () => ref?.bufferedAmount ?? 0,
                (v) => this.sendFrame(c, v),
              ),
            }
            this.lanes.set(c, lane)
          }
          const k = lane.phase.classify(
            notice.body,
            performance.now(),
            (c.ref as { bufferedAmount?: number })?.bufferedAmount ?? 0,
          )
          if (k === 'control') {
            lane.queue.clear()
            this.sendFrame(c, notice.body)
          }
          else if (k === 'fresh') lane.queue.offer(notice.body)
        }
      } else {
        if (notice.type === 'end' || notice.type === 'cancel') for (const c of this.clients) this.dropQueue(c)
        if (notice.type === 'end') this.broadcast('end',{race:notice.race,rows:notice.body})
        else this.broadcast(notice.type, notice.body)
      }
      if (notice.type === 'grid' && this.podium && !this.host.game) {
        this.rematch?.clear(); this.rematch=undefined
        this.podium=undefined
        void this.unlock()
      }
      if (notice.type === 'start') {
        this.roster = notice.body.racers.map((r) => r.id)
        void this.lock()
        this.setTimestep((dt) => this.host.advance(dt * 0.001, 2), 1000 / 50)
      }
      if (notice.type === 'cancel') this.clock.setTimeout(() => void this.disconnect(), 900)
      if (notice.type === 'end') {
        // Keep Colyseus's room clock advancing while its physics is idle.
        // A cleared simulation handle is still truthy in this SDK version.
        this.setTimestep(() => {}, 100)
        const race=this.host.race
        this.podium = this.lastPodium = {race,rows:notice.body}
        void record(this.roomId+':'+race, this.host.lobby.event, notice.body).catch((e) =>
          console.error('Database write failed', e.message),
        )
        this.rematch=this.clock.setTimeout(() => this.host.nextRace(this.host.lobby.owner,race),rematchSeconds*1000)
      }
    }, undefined, true) // As in WebRTC, keep taps but skip stale steering holds.
    this.onMessage('list', (client) => {
      if (!this.host.game) client.send('grid',this.host.lobby)
      else if (this.podium) client.send('end',this.podium)
    })
    this.onMessage('ready', (client, intent: unknown) => this.host.setReady(client.sessionId, intent))
    this.onMessage('model', (client, model: unknown) => this.host.changeModel(client.sessionId, model))
    this.onMessage('editing', (client, enabled: unknown) => this.host.setEditing(client.sessionId, enabled))
    this.onMessage('bots', (client, count: unknown) => this.host.setBots(client.sessionId, count))
    this.onMessage('stock-only', (client, enabled: unknown) => this.host.setStockOnly(client.sessionId, enabled))
    this.onMessage('dry', (client, enabled: unknown) => this.host.setDry(client.sessionId, enabled))
    this.onMessage('police', (client, enabled: unknown) => this.host.setPolice(client.sessionId, enabled))
    this.onMessage('common-car', (client, enabled: unknown) => this.host.setCommonCar(client.sessionId, enabled))
    this.onMessage('event', (client, event: unknown) => this.host.setEvent(client.sessionId, event))
    this.onMessage('laps', (client, laps: unknown) => this.host.setLaps(client.sessionId, laps))
    this.onMessage('loaded', (client, race:unknown) => { if(this.host.matchesRace(race)) this.host.loaded(client.sessionId,race) })
    this.onMessage('next-race', (client, race:unknown) => { if(this.host.matchesRace(race)) this.host.nextRace(client.sessionId,race as number) })
    this.onMessage('pulse', (client, p: unknown) => { if(this.host.matchesRace((p as {race?:unknown})?.race)) this.host.pulse(client.sessionId, p) })
    this.onMessage('drive', (client, data: unknown) => {
      if(this.host.matchesRace((data as {race?:unknown})?.race)) this.host.drive(client.sessionId, data)
    })
    rooms.set(this.roomId, this)
  }
  onJoin(client: Client, options: { model?: number; plate?: unknown; name?: unknown; build?: unknown; garage?: unknown; physicsVersion?: number; compact?: boolean }) {
    if (!compatiblePhysics(options.physicsVersion))
      throw Error('Разные версии физики: обновите игру и сервер.')
    if (!this.host.join(client.sessionId, options.model ?? 0, options.plate, options.name, options.build, options.garage)) throw Error('Room closed')
    if (options.compact === true) this.compact.add(client.sessionId)
  }
  async onDrop(client: Client) {
    this.dropQueue(client)
    if (!this.host.game || (this.host.ended && !this.host.podiumOpen)) return
    this.host.coast(client.sessionId)
    try {
      await this.allowReconnection(client, reconnectSeconds)
    } catch {
      // Colyseus calls onLeave when the reservation expires.
    }
  }
  onReconnect(client: Client) {
    // A race can end while this seat is reserved. Deliver its existing
    // standings without triggering a second payout or database write.
    if (this.podium) client.send('end', this.podium)
    else if(!this.host.game) {
      // A disconnected but reserved seat may reconnect after the host has
      // already returned everyone to the lobby. Deliver its result first.
      if(this.lastPodium) client.send('end',this.lastPodium)
      client.send('grid',this.host.lobby)
    }
  }
  onLeave(client: Client) {
    this.compact.delete(client.sessionId)
    this.dropQueue(client)
    this.host.leave(client.sessionId)
  }
  onDispose() {
    rooms.delete(this.roomId)
    this.rematch?.clear(); this.setTimestep()
    for (const c of this.lanes.keys()) this.dropQueue(c)
    this.host?.dispose() // Colyseus also disposes rooms rejected at creation.
  }
}
await R.init()
await initStore()
export const server = new Server({ transport: new WebSocketTransport({ maxPayload: 16384 }), greet: false })
// SDK 0.18.10 reads matchmaking errors from the response body. Use standard
// HTTP status codes so TLS proxies don't replace 52x responses.
matchMaker.controller.standardHttpStatus = true
server.onShutdown(closeStore)
const fresh = { headers: { 'Cache-Control': 'no-store' } }
server.router = createRouter({
  health: createEndpoint('/health', { method: 'GET' }, async () =>
    Response.json({ game: 'nightshift', protocol: networkVersion }, fresh)),
  rooms: createEndpoint('/rooms', { method: 'GET' }, async () =>
    Response.json(Array.from(rooms.values(), (room) => room.listing()).filter(Boolean), fresh)),
})
server.define('street', Street)
const port = Number(process.env.SERVER_PORT || process.env.PORT || 2567)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid server port')
await server.listen(port, process.env.HOST || '0.0.0.0')
console.log('Nightshift ready on port', port)
