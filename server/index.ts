import { Server, Room, type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import R from '@dimforge/rapier3d-compat'
import { RaceHost } from '../shared/host'
import { record, initStore } from './store'

class Street extends Room {
  maxClients = 4
  maxMessagesPerSecond = 80
  private host!: RaceHost

  onCreate(options: { event?: number }) {
    this.host = new RaceHost(options.event ?? 0, (notice) => {
      this.broadcast(notice.type, notice.body)
      if (notice.type === 'start') {
        void this.lock()
        this.setSimulationInterval((dt) => this.host.advance(dt * 0.001), 1000 / 25)
      }
      if (notice.type === 'end') {
        void record(this.roomId, this.host.lobby.event, notice.body).catch((e) =>
          console.error('Database write failed', e.message),
        )
        this.clock.setTimeout(() => void this.disconnect(), 5000)
      }
    })
    this.onMessage('list', (client) => client.send('grid', this.host.lobby))
    this.onMessage('ready', (client) => this.host.toggle(client.sessionId))
    this.onMessage('drive', (client, data: unknown) => {
      this.host.drive(client.sessionId, data)
    })
  }
  onJoin(client: Client, options: { model?: number }) {
    if (!this.host.join(client.sessionId, options.model ?? 0)) throw Error('Room closed')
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
