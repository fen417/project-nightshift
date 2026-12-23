import { Server, Room, type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import R from '@dimforge/rapier3d-compat'
import { RaceHost } from '../shared/host'
import { maxRaceEntrants, type Result } from '../shared/network'
import { record, initStore } from './store'

const reconnectSeconds = 8
class Street extends Room {
  maxClients = maxRaceEntrants
  maxMessagesPerSecond = 80
  private host!: RaceHost
  private podium?: Result[]

  onCreate(options: { event?: number }) {
    this.host = new RaceHost(options.event ?? 0, (notice) => {
      this.broadcast(notice.type, notice.body)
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
    this.onMessage('ready', (client) => this.host.toggle(client.sessionId))
    this.onMessage('model', (client, model: unknown) => this.host.changeModel(client.sessionId, model))
    this.onMessage('bots', (client, count: unknown) => this.host.setBots(client.sessionId, count))
    this.onMessage('event', (client, event: unknown) => this.host.setEvent(client.sessionId, event))
    this.onMessage('loaded', (client) => this.host.loaded(client.sessionId))
    this.onMessage('drive', (client, data: unknown) => {
      this.host.drive(client.sessionId, data)
    })
  }
  onJoin(client: Client, options: { model?: number; plate?: unknown }) {
    if (!this.host.join(client.sessionId, options.model ?? 0, options.plate)) throw Error('Room closed')
  }
  async onDrop(client: Client) {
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
    this.host.leave(client.sessionId)
  }
  onDispose() {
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
