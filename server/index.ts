import { Server, Room, Protocol, getMessageBytes, type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import R from '@dimforge/rapier3d-compat'
import { shareSnapshotEncoding } from '../shared/snapshotEncoder'
import { FramePriority, LatestSend } from '../shared/freshWire'
import type { Snapshot } from '../shared/network'
import { RaceHost } from '../shared/host'
import { compatiblePhysics, maxRaceEntrants, rematchSeconds, type Result } from '../shared/network'
import { record, initStore } from './store'

const reconnectSeconds = 8
class Street extends Room {
  maxClients = maxRaceEntrants
  maxMessagesPerSecond = 80
  private host!: RaceHost
  private podium?: {race:number; rows:Result[]}
  private lastPodium?: {race:number; rows:Result[]}
  private rematch?: ReturnType<Room['clock']['setTimeout']>
  // Same native Colyseus envelope as client.send. Encode only on the first
  // admitted send; each socket still owns its own bounded freshness queue.
  private encode = shareSnapshotEncoding((f: Snapshot) => getMessageBytes.raw(Protocol.ROOM_DATA, 'frame', f))
  private lanes = new Map<Client, { phase: FramePriority; queue: LatestSend<Snapshot> }>()
  private dropQueue(client: Client) {
    this.lanes.get(client)?.queue.clear()
    this.lanes.delete(client)
  }

  onCreate(options: { event?: number }) {
    this.host = new RaceHost(options.event ?? 0, (notice) => {
      if (notice.type === 'frame') {
        for (const c of this.clients) {
          let lane = this.lanes.get(c)
          if (!lane) {
            const ref = c.ref as { bufferedAmount?: number }
            lane = {
              phase: new FramePriority(),
              queue: new LatestSend(
                () => ref?.bufferedAmount ?? 0,
                (v) => c.enqueueRaw(this.encode(v)),
              ),
            }
            this.lanes.set(c, lane)
          }
          const k = lane.phase.classify(
            notice.body,
            performance.now(),
            (c.ref as { bufferedAmount?: number })?.bufferedAmount ?? 0,
          )
          if (k === 'control') c.enqueueRaw(this.encode(notice.body))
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
        void this.lock()
        this.setSimulationInterval((dt) => this.host.advance(dt * 0.001), 1000 / 25)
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
    })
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
  }
  onJoin(client: Client, options: { model?: number; plate?: unknown; name?: unknown; build?: unknown; garage?: unknown; physicsVersion?: number }) {
    if (!compatiblePhysics(options.physicsVersion))
      throw Error('Разные версии физики: обновите игру и сервер.')
    if (!this.host.join(client.sessionId, options.model ?? 0, options.plate, options.name, options.build, options.garage)) throw Error('Room closed')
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
    this.dropQueue(client)
    this.host.leave(client.sessionId)
  }
  onDispose() {
    this.rematch?.clear(); this.setTimestep()
    for (const c of this.lanes.keys()) this.dropQueue(c)
    this.host.dispose()
  }
}
await R.init()
await initStore()
export const server = new Server({ transport: new WebSocketTransport({ maxPayload: 16384 }), greet: false })
server.define('street', Street)
const port = Number(process.env.PORT || 2567)
await server.listen(port, process.env.HOST || '127.0.0.1')
console.log('Nightshift ready on port', port)
