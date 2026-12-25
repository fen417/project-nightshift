import { Server, Room, Protocol, getMessageBytes, type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import R from '@dimforge/rapier3d-compat'
import { shareSnapshotEncoding } from '../shared/snapshotEncoder'
import { FramePriority, LatestSend } from '../shared/freshWire'
import type { Snapshot } from '../shared/network'
import { RaceHost } from '../shared/host'
import { compatiblePhysics, maxRaceEntrants, type Result } from '../shared/network'
import { record, initStore } from './store'

const reconnectSeconds = 8
class Street extends Room {
  maxClients = maxRaceEntrants
  maxMessagesPerSecond = 80
  private host!: RaceHost
  private podium?: Result[]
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
        this.broadcast(notice.type, notice.body)
      }
      if (notice.type === 'start') {
        void this.lock()
        this.setSimulationInterval((dt) => this.host.advance(dt * 0.001), 1000 / 25)
      }
      if (notice.type === 'cancel') this.clock.setTimeout(() => void this.disconnect(), 900)
      if (notice.type === 'end') {
        this.podium = notice.body
        void record(this.roomId, this.host.lobby.event, notice.body).catch((e) =>
          console.error('Database write failed', e.message),
        )
        this.clock.setTimeout(() => void this.disconnect(), (reconnectSeconds + 1) * 1000)
      }
    })
    this.onMessage('list', (client) => client.send('grid', this.host.lobby))
    this.onMessage('ready', (client, intent: unknown) => this.host.setReady(client.sessionId, intent))
    this.onMessage('model', (client, model: unknown) => this.host.changeModel(client.sessionId, model))
    this.onMessage('bots', (client, count: unknown) => this.host.setBots(client.sessionId, count))
    this.onMessage('police', (client, enabled: unknown) => this.host.setPolice(client.sessionId, enabled))
    this.onMessage('common-car', (client, enabled: unknown) => this.host.setCommonCar(client.sessionId, enabled))
    this.onMessage('event', (client, event: unknown) => this.host.setEvent(client.sessionId, event))
    this.onMessage('loaded', (client) => this.host.loaded(client.sessionId))
    this.onMessage('pulse', (client, p: unknown) => this.host.pulse(client.sessionId, p))
    this.onMessage('drive', (client, data: unknown) => {
      this.host.drive(client.sessionId, data)
    })
  }
  onJoin(client: Client, options: { model?: number; plate?: unknown; name?: unknown; build?: unknown; garage?: unknown; physicsVersion?: number }) {
    if (!compatiblePhysics(options.physicsVersion))
      throw Error('Разные версии физики: обновите игру и сервер.')
    if (!this.host.join(client.sessionId, options.model ?? 0, options.plate, options.name, options.build, options.garage)) throw Error('Room closed')
  }
  async onDrop(client: Client) {
    this.dropQueue(client)
    if (!this.host.game || this.host.ended) return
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
  }
  onLeave(client: Client) {
    this.dropQueue(client)
    this.host.leave(client.sessionId)
  }
  onDispose() {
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
