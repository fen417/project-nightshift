import { type Command, type Result, type Lobby, type Snapshot, type State } from '../shared/network'
import type { Notice } from '../shared/host'
import type { Transport, Request } from './multiplayer/transport'
import { networkVersion } from '../shared/network'
import { validFrame, validLobby, validPodium } from './multiplayer/validation'
import { Session } from '../shared/session'
import { angle, clamp, ground, mix } from '../shared/roads'
import { type Input, idle, rotation, step } from '../shared/physics'

export interface Callbacks {
  grid: (roomId: string, l: Lobby, self: string) => void
  start: (s: Session) => void
  finish: (rows: Result[], self: string) => void
  disconnected: (reason?: string) => void
}
const rotateSeat = <T>(a: T[], seat: number) => a.unshift(a.splice(seat, 1)[0])
// speed is signed along the snapshot car, not along its interpolated pose.
// Recover the matching lateral component without changing the wire format.
const lateralSpeed = (d: State) => d.vx * Math.cos(d.yaw) - d.vz * Math.sin(d.yaw)
export class Link {
  private connection?: Transport
  s?: Session
  self = ''
  seq = 0
  last = 0
  pending = false
  ping = 0
  reconnecting = false
  closed = false
  latest?: Snapshot
  previous?: Snapshot
  received = 0
  order: string[] = []
  private watchdog = 0
  private mode: 'direct' | 'server' = 'server'
  get direct() {
    return this.mode === 'direct'
  }
  constructor(private callbacks: Callbacks) {}
  async connect(request: Request) {
    this.mode = request.server ? 'server' : 'direct'
    const { open } = this.direct
      ? await import('./multiplayer/direct')
      : await import('./multiplayer/colyseus')
    if (this.closed) return
    const transport = await open(request, this)
    if (this.closed) {
      transport.close()
      return
    }
    this.connection = transport
  }
  ready() {
    this.connection?.ready()
  }
  recovering() {
    if (this.closed || !this.s) return
    this.reconnecting = true
    this.pending = false
    this.previous = this.latest = undefined
  }
  disconnected(reason?: string) {
    if (this.closed) return
    this.leave()
    this.callbacks.disconnected(reason)
  }
  receive(room: string, self: string, notice: Notice) {
    if (this.closed) return
    this.self = self
    if ((notice.type === 'grid' || notice.type === 'start') && notice.body?.courseVersion !== networkVersion) {
      this.disconnected('В этой комнате другая версия игровой симуляции. Обновите игру и сервер.')
      return
    }
    if (notice.type === 'grid') {
      if (!this.s && validLobby(notice.body, self)) this.callbacks.grid(room, notice.body, self)
    } else if (notice.type === 'start') {
      const l = notice.body
      if (this.s || !validLobby(l, self) || l.racers.length < 2) return
      this.order = l.racers.map((d) => d.id)
      const i = this.order.indexOf(self)
      const s = (this.s = Session.grid(l.event, l.racers))
      rotateSeat(s.cars, i)
      rotateSeat(s.runs, i)
      rotateSeat(this.order, i)
      this.received = performance.now()
      this.watchdog = window.setInterval(() => {
        if (performance.now() - this.received > 12000) this.disconnected('Нет данных гонки больше 12 секунд')
      }, 1500)
      this.callbacks.start(s)
    } else if (notice.type === 'frame') {
      const f = notice.body
      if (!this.s || !validFrame(f, this.order, this.s.run!.gates.length) || f.clock < this.s.time) return
      this.reconnecting = false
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
    } else if (notice.type === 'end' && this.s && validPodium(notice.body, this.order)) {
      this.leave()
      this.callbacks.finish(notice.body, self)
    }
  }
  private reconcile(d: State) {
    const c = this.s!.player,
      v = c.body.linvel()
    if (d.sent) this.ping = Math.round(this.ping * 0.87 + clamp(this.received - d.sent, 0, 1000) * 0.13)
    const lag = clamp(this.ping * 0.00045, 0, 0.12)
    const x = d.x + lag * d.vx,
      z = d.z + lag * d.vz
    const snap = !this.previous || Math.hypot(c.x - x, c.z - z) > 3.5 || d.done
    if (snap) {
      c.reset(d)
      c.speed = d.speed
      c.lateral = lateralSpeed(d)
      c.gear = d.gear
      c.rpm = d.rpm
      c.freeRoll(0)
    }
    c.nitroCharge = d.nitroCharge
    c.nitroLevel = d.nitroLevel
    c.nitroDelay = d.nitroDelay
    const k = snap ? 1 : 0.31
    c.x = mix(c.x, x, k)
    c.z = mix(c.z, z, k)
    c.y = mix(c.y, d.y, k)
    c.yaw += angle(d.yaw - c.yaw) * k
    c.body.setTranslation({ x: c.x, y: c.y + 0.59, z: c.z }, true)
    c.body.setRotation(rotation(c.yaw), true)
    c.body.setLinvel({ x: mix(v.x, d.vx, k), y: v.y, z: mix(v.z, d.vz, k) }, true)
  }
  neutral() {
    this.pending = false
    if (this.closed || this.reconnecting || !this.s) return
    const now = performance.now()
    this.connection?.drive({ ...idle, seq: ++this.seq, sent: now })
    this.last = now
  }
  predict(input: Input) {
    if (this.reconnecting) return
    const s = this.s!,
      now = performance.now()
    if (now - this.last > 30 || this.pending) {
      const data: Command = { ...input, sent: now, seq: ++this.seq, reset: this.pending }
      this.connection?.drive(data)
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
      c.body.setEnabled(!b.failed)
      c.gear = b.gear
      c.rpm = b.rpm
      if (c.turnSignal) c.turnSignal.lit = b.turnLamp ?? 0
      c.nitroCharge = b.nitroCharge
      c.nitroLevel = b.nitroLevel
      c.nitroDelay = b.nitroDelay
      c.speed = b.speed
      c.lateral = lateralSpeed(b)
      c.freeRoll(
        b.speed * step,
        clamp((angle(b.yaw - a.yaw) * 2.68) / (0.04 * Math.max(3, Math.abs(b.speed))), -0.55, 0.55),
      )
      c.braking = b.brake
    }
    if (!s.run!.done) {
      s.player.turnSignal?.tick(input)
      s.player.before(input, s.weather.wet)
      s.world.step()
      s.player.after()
    }
  }
  leave() {
    if (!this.closed) {
      this.closed = true
      clearInterval(this.watchdog)
      this.connection?.close()
    }
  }
}
