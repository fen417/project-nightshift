import { Client, type Room } from '@colyseus/sdk'
import { type Command, type Result, type Lobby, type Snapshot, type State } from '../shared/network'
import { Session } from '../shared/session'
import { angle, clamp, ground, mix } from '../shared/roads'
import { type Input, rotation, step } from '../shared/physics'

export interface Callbacks {
  grid: (roomId: string, l: Lobby, self: string) => void
  start: (s: Session) => void
  finish: (result: Result[], id: string) => void
  disconnected: () => void
}
export class Link {
  room?: Room
  s?: Session
  self = ''
  seq = 0
  last = 0
  pending = false
  ping = 0
  closed = false
  latest?: Snapshot
  previous?: Snapshot
  received = 0
  order: string[] = []
  async connect(endpoint: string, code: string, model: number, event: number, actions: Callbacks) {
    const url = new URL(endpoint)
    if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password)
      throw Error('Invalid WebSocket address')
    const client = new Client(endpoint)
    const room = (this.room = code
      ? await client.joinById(code, { model })
      : await client.create('street', { model, event }))
    if (this.closed) {
      await room.leave()
      return
    }
    this.self = room.sessionId
    room.onMessage('grid', (l: Lobby) => {
      if (!this.closed) actions.grid(room.roomId, l, this.self)
    })
    room.onMessage('start', (l: Lobby) => {
      if (this.closed) return
      this.order = l.racers.map((d) => d.id)
      const i = this.order.indexOf(this.self)
      const s = (this.s = Session.grid(l.event, l.racers))
      for (const arr of [s.cars, s.runs, this.order]) {
        const first = arr.splice(i, 1)[0]
        ;(arr as unknown[]).unshift(first)
      }
      actions.start(s)
    })
    room.onMessage('frame', (f: Snapshot) => {
      if (!this.s || this.closed) return
      this.received = performance.now()
      this.previous = this.latest
      this.latest = f
      this.s.time = f.clock
      this.s.countdown = f.countdown
      for (let i = 0; i < this.order.length; i++) {
        const a = f.states.find((d) => d.id === this.order[i])!,
          r = this.s.runs[i]
        r.position = a.pos
        r.progress = a.progress
        r.gate = a.gate
        r.last = r.gates[r.gate - 1] ?? 0
        r.time = a.time
        r.done = a.done
        r.failed = a.failed
        if (!i) this.reconcile(a)
      }
    })
    room.onMessage('end', (results: Result[]) => {
      if (this.closed) return
      this.closed = true
      actions.finish(results, this.self)
      void room.leave()
    })
    room.onLeave(() => {
      if (!this.closed) {
        this.closed = true
        actions.disconnected()
      }
    })
    room.send('list')
  }
  private reconcile(d: State) {
    const c = this.s!.player,
      v = c.body.linvel()
    if (d.sent) this.ping = Math.round(this.ping * 0.87 + clamp(this.received - d.sent, 0, 1000) * 0.13)
    const lag = clamp(this.ping * 0.00045, 0, 0.12)
    const x = d.x + lag * d.vx,
      z = d.z + lag * d.vz
    const snap = Math.hypot(c.x - x, c.z - z) > 3.5 || d.done
    if (snap) c.reset(d)
    const k = snap ? 1 : 0.31
    c.x = mix(c.x, x, k)
    c.z = mix(c.z, z, k)
    c.y = mix(c.y, d.y, k)
    c.yaw += angle(d.yaw - c.yaw) * k
    c.body.setTranslation({ x: c.x, y: c.y + 0.59, z: c.z }, true)
    c.body.setRotation(rotation(c.yaw), true)
    c.body.setLinvel({ x: mix(v.x, d.vx, k), y: v.y, z: mix(v.z, d.vz, k) }, true)
  }
  predict(input: Input) {
    const s = this.s!,
      now = performance.now()
    if (now - this.last > 30 || this.pending) {
      const data: Command = { ...input, sent: now, seq: ++this.seq, reset: this.pending }
      this.room?.send('drive', data)
      this.pending = false
      this.last = now
    }
    if (!this.latest || this.latest.countdown) return
    const f = this.latest
    const t = clamp((now - this.received) / 40)
    for (let i = 1; i < s.cars.length; i++) {
      const c = s.cars[i],
        b = f.states.find((p) => p.id === this.order[i])!
      const a = this.previous?.states.find((p) => p.id === b.id) ?? b
      c.x = mix(a.x, b.x, t)
      c.z = mix(a.z, b.z, t)
      c.y = ground(c.x, c.z)
      c.yaw = a.yaw + angle(b.yaw - a.yaw) * t
      c.body.setTranslation({ x: c.x, y: c.y + 0.59, z: c.z }, true)
      c.body.setRotation(rotation(c.yaw), true)
      c.body.setLinvel({ x: b.vx, y: 0, z: b.vz }, true)
      c.speed = b.speed
      c.spin += (b.speed * step) / 0.34
      c.braking = b.brake
    }
    if (!s.run!.done) {
      s.player.before(input, s.weather.wet)
      s.world.step()
      s.player.after()
    }
  }
  leave() {
    if (!this.closed) {
      this.closed = true
      void this.room?.leave()
    }
  }
}
