import { Server, Room, type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import R from '@dimforge/rapier3d-compat'
import { Session } from '../shared/session'
import { step, idle } from '../shared/physics'
import { models } from '../shared/catalog'
import { venues, type Command, type Snapshot, type Lobby, type Result } from '../shared/network'
import { record, initStore } from './store'

export function validInput(data: unknown): data is Command {
  if (!data || typeof data !== 'object') return false
  const d = data as Command
  return (
    Number.isSafeInteger(d.seq) &&
    d.seq >= 0 &&
    Number.isFinite(d.sent) &&
    [d.steer, d.gas, d.brake].every(Number.isFinite) &&
    Math.abs(d.steer) <= 1 &&
    d.gas >= 0 &&
    d.gas <= 1 &&
    d.brake >= 0 &&
    d.brake <= 1 &&
    typeof d.hand === 'boolean'
  )
}
class Street extends Room {
  maxClients = 4
  maxMessagesPerSecond = 80
  lobby: Lobby = { event: 0, racers: [] }
  game?: Session
  controls = new Map<string, Command>()
  lastReset = new Map<string, number>()
  lastInput = new Map<string, number>()
  ended = false
  acc = 0
  firstFinish = 0
  onCreate(options: { event?: number }) {
    this.lobby.event = venues.includes(options.event!) ? options.event! : 0
    this.onMessage('list', (client) => client.send('grid', this.lobby))
    this.onMessage('ready', (client) => {
      const d = this.lobby.racers.find((d) => d.id === client.sessionId)
      if (!d || this.game) return
      d.ready = !d.ready
      this.broadcast('grid', this.lobby)
      if (this.lobby.racers.length >= 2 && this.lobby.racers.every((d) => d.ready)) {
        void this.lock()
        this.game = Session.grid(this.lobby.event, this.lobby.racers)
        this.broadcast('start', this.lobby)
        this.setSimulationInterval((dt) => this.advance(dt * 0.001), 1000 / 25)
      }
    })
    this.onMessage('drive', (client, data: unknown) => {
      const id = client.sessionId
      if (!this.game || this.ended || !validInput(data) || data.seq <= (this.controls.get(id)?.seq ?? -1))
        return
      this.controls.set(id, data)
      this.lastInput.set(id, this.game.time)
      if (
        data.reset === true &&
        !this.game.countdown &&
        this.game.time - (this.lastReset.get(id) ?? -10) > 2
      ) {
        this.game.reset(this.lobby.racers.findIndex((d) => d.id === id))
        this.lastReset.set(id, this.game.time)
      }
    })
  }
  onJoin(client: Client, options: { model: number }) {
    if (this.game) throw new Error('In progress')
    this.lobby.racers.push({
      id: client.sessionId,
      model: Number.isInteger(options.model) && models[options.model] ? options.model : 0,
      ready: false,
    })
    this.broadcast('grid', this.lobby)
  }
  onLeave(client: Client) {
    const i = this.lobby.racers.findIndex((d) => d.id === client.sessionId)
    if (i < 0) return
    if (!this.game) {
      this.lobby.racers.splice(i, 1)
      this.broadcast('grid', this.lobby)
    } else if (!this.game.runs[i].done) {
      const r = this.game.runs[i]
      r.done = r.failed = true
      this.controls.delete(client.sessionId)
      this.game.cars[i].body.setEnabled(false)
    }
  }
  advance(dt: number) {
    const s = this.game!
    if (this.ended) return
    this.acc += Math.min(dt, 0.2)
    const input = this.lobby.racers.map(({ id }, i) =>
      s.runs[i].done || s.time - (this.lastInput.get(id) ?? 0) > 0.55
        ? idle
        : (this.controls.get(id) ?? idle),
    )
    while (this.acc >= step) {
      s.tick(idle, input)
      this.acc -= step
    }
    const frame: Snapshot = {
      clock: s.time,
      countdown: s.countdown,
      states: s.cars.map((c, i) => {
        const id = this.lobby.racers[i].id,
          r = s.runs[i],
          v = c.body.linvel()
        return {
          id,
          x: c.x,
          y: c.y,
          z: c.z,
          yaw: c.yaw,
          speed: c.speed,
          vx: v.x,
          vz: v.z,
          brake: c.braking,
          gear: c.gear,
          rpm: c.rpm,
          pos: r.position,
          progress: r.progress,
          gate: r.gate,
          done: r.done,
          failed: r.failed,
          time: r.time,
          sent: this.controls.get(id)?.sent ?? 0,
        }
      }),
    }
    this.broadcast('frame', frame)
    if (!this.firstFinish && s.runs.some((r) => r.done && !r.failed)) this.firstFinish = s.time
    if (s.runs.every((r) => r.done) || (this.firstFinish && s.time - this.firstFinish > 30) || s.time > 210) {
      this.ended = true
      const podium: Result[] = frame.states
        .map((d) => {
          const failed = d.failed || !d.done
          return {
            id: d.id,
            time: d.time,
            pos: d.pos,
            prize: failed ? 0 : [1800, 1200, 800, 500][d.pos - 1],
            failed,
          }
        })
        .sort((a, b) => a.pos - b.pos)
      this.broadcast('end', podium)
      void record(this.roomId, this.lobby.event, podium).catch((e) =>
        console.error('Database write failed', e.message),
      )
      this.clock.setTimeout(() => void this.disconnect(), 5000)
    }
  }
  onDispose() {
    this.game?.dispose()
  }
}
await R.init()
await initStore()
export const server = new Server({ transport: new WebSocketTransport({ maxPayload: 16384 }), greet: false })
server.define('street', Street)
const port = Number(process.env.PORT || 2567)
await server.listen(port, process.env.HOST || '127.0.0.1')
console.log('Nightshift ready on port', port)
