import type { Pulse } from './inputsWire'
import { validTurnSide } from './vehicle/turnSignal'
import { Session } from './session'
import { step, idle } from './physics'
import { models, plateText } from './catalog'
import {
  botId,
  isBotId,
  loadTimeoutSeconds,
  maxRaceEntrants,
  networkVersion,
  venues,
  type Command,
  type Snapshot,
  type Lobby,
  type Result,
} from './network'

export type Notice =
  | { type: 'grid' | 'start'; body: Lobby }
  | { type: 'frame'; body: Snapshot }
  | { type: 'end'; body: Result[] }
  | { type: 'cancel'; body: 'load-timeout' | 'not-enough-drivers' }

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
    typeof d.hand === 'boolean' &&
    (d.turnEpoch === undefined || (Number.isSafeInteger(d.turnEpoch) && d.turnEpoch >= 0)) &&
    (d.shift === undefined || validTurnSide(d.shift)) &&
    (d.turnIntent === undefined || validTurnSide(d.turnIntent)) &&
    (d.nitro === undefined || typeof d.nitro === 'boolean') &&
    (d.reset === undefined || typeof d.reset === 'boolean')
  )
}

// The network owner assigns seats. Peers can send controls for their own seat, never a pose or finish.
export { loadTimeoutSeconds } from './network'
export class RaceHost {
  loading = false
  private loadTime = 0
  private loadedSeats = new Set<string>()
  readonly lobby: Lobby
  game?: Session
  private controls = new Map<string, Command>()
  private lastReset = new Map<string, number>()
  private lastInput = new Map<string, number>()
  private actionSeq = new Map<string, number>()
  private shifts = new Map<string, (-1 | 0 | 1)[]>()
  private frameSeq = 0
  private acc = 0
  private firstFinish = 0
  ended = false
  constructor(
    event: number,
    private emit: (notice: Notice) => void,
  ) {
    this.lobby = {
      owner: '',
      courseVersion: networkVersion,
      event: venues.includes(event) ? event : venues[0],
      racers: [],
    }
  }
  join(id: string, model: number, plate?: unknown) {
    if (
      this.ended ||
      this.game ||
      this.lobby.racers.length >= maxRaceEntrants ||
      typeof id !== 'string' ||
      !/^[a-z0-9_-]{1,64}$/i.test(id) ||
      isBotId(id) ||
      this.lobby.racers.some((d) => d.id === id)
    )
      return false
    const value = plateText(plate)
    if (!this.lobby.owner) this.lobby.owner = id
    // Humans first so that the first view and owner metadata are never a bot.
    const firstBot = this.lobby.racers.findIndex((d) => d.bot)
    this.lobby.racers.splice(firstBot < 0 ? this.lobby.racers.length : firstBot, 0, {
      id,
      ...(value ? { plate: value } : {}),
      model: Number.isInteger(model) && models[model] ? model : 0,
      ready: false,
    })
    this.rosterChanged()
    return true
  }
  private rosterChanged() {
    for (const d of this.lobby.racers) d.ready = !!d.bot
    this.emit({ type: 'grid', body: this.lobby })
  }
  private botModel(i: number) {
    const stock = models[this.lobby.racers.find((d) => d.id === this.lobby.owner)?.model ?? 0]
    const ratio = stock.hp / stock.kg
    const nearby = models
      .map((m, id) => ({ id, delta: Math.abs(m.hp / m.kg / ratio - 1) }))
      .filter((m) => m.delta <= 0.23)
      .sort((a, b) => a.delta - b.delta || a.id - b.id)
    return nearby[i % nearby.length].id
  }
  changeModel(id: string, model: unknown) {
    const d = this.lobby.racers.find((s) => s.id === id && !s.bot)
    if (
      this.ended ||
      this.game ||
      !d ||
      typeof model !== 'number' ||
      !Number.isInteger(model) ||
      !models[model]
    )
      return false
    if (d.model === model) return true
    d.model = model
    if (id === this.lobby.owner)
      this.lobby.racers.filter((b) => b.bot).forEach((b, i) => (b.model = this.botModel(i)))
    this.rosterChanged()
    return true
  }
  setEvent(id: string, event: unknown) {
    if (
      this.ended ||
      this.game ||
      !id ||
      id !== this.lobby.owner ||
      typeof event !== 'number' ||
      !venues.includes(event)
    )
      return false
    if (this.lobby.event === event) return true
    this.lobby.event = event
    this.rosterChanged()
    return true
  }
  setBots(id: string, count: unknown) {
    const humans = this.lobby.racers.filter((d) => !d.bot)
    if (
      this.ended ||
      this.game ||
      !id ||
      id !== this.lobby.owner ||
      typeof count !== 'number' ||
      !Number.isInteger(count) ||
      count < 0 ||
      count > maxRaceEntrants - humans.length
    )
      return false
    if (count === this.lobby.racers.length - humans.length) return true
    const bots = Array.from({ length: count }, (_, i) => ({
      id: botId(i + 1),
      bot: true,
      model: this.botModel(i),
      ready: true,
    }))
    this.lobby.racers = [...humans, ...bots]
    this.rosterChanged()
    return true
  }
  private presentHumans() {
    return this.lobby.racers.filter((d, i) => !d.bot && !this.game?.runs[i].failed)
  }
  private cancel(reason: 'load-timeout' | 'not-enough-drivers') {
    this.loading = false
    this.ended = true
    this.emit({ type: 'cancel', body: reason })
  }
  private release() {
    const humans = this.presentHumans()
    if (!humans.length || this.game!.runs.filter((r) => !r.failed).length < 2) {
      this.cancel('not-enough-drivers')
      return
    }
    if (humans.every((d) => this.loadedSeats.has(d.id))) this.loading = false
  }
  loaded(id: string) {
    if (!this.game || !this.loading || this.ended || !this.presentHumans().some((d) => d.id === id))
      return false
    this.loadedSeats.add(id)
    this.release()
    return true
  }
  toggle(id: string) {
    const { racers, event } = this.lobby
    const d = racers.find((d) => d.id === id)
    if (!d || d.bot || this.game || this.ended) return
    d.ready = !d.ready
    this.emit({ type: 'grid', body: this.lobby })
    if (racers.length >= 2 && racers.every((d) => d.ready)) {
      this.game = Session.grid(event, racers, true)
      this.loading = true
      this.emit({ type: 'start', body: this.lobby })
    }
  }
  drive(id: string, data: unknown) {
    const s = this.game
    if (
      !s ||
      this.loading ||
      this.ended ||
      isBotId(id) ||
      !validInput(data) ||
      data.seq <= (this.controls.get(id)?.seq ?? -1)
    )
      return false
    const i = this.lobby.racers.findIndex((d) => d.id === id)
    if (i < 0 || s.runs[i].done) return false
    const { seq, sent, gas, brake, hand, steer, nitro, turnIntent, turnEpoch } = data
    const old = this.controls.get(id)
    if (old?.turnEpoch !== undefined && turnEpoch !== undefined && turnEpoch > old.turnEpoch)
      s.cars[i].turnSignal?.reset()
    this.controls.set(id, { seq, sent, gas, brake, hand, steer, nitro, turnIntent, turnEpoch })
    this.lastInput.set(id, s.time)
    if (data.reset || data.shift) this.pulse(id, data)
    return true
  }
  pulse(id: string, raw: unknown) {
    const p = raw as Pulse,
      s = this.game
    if (
      !s ||
      this.loading ||
      this.ended ||
      isBotId(id) ||
      !p ||
      typeof p !== 'object' ||
      !Number.isSafeInteger(p.seq) ||
      p.seq < 0 ||
      !Number.isFinite(p.sent) ||
      (p.reset !== undefined && typeof p.reset !== 'boolean') ||
      (p.shift !== undefined && !validTurnSide(p.shift)) ||
      (!p.reset && !p.shift) ||
      p.seq <= (this.actionSeq.get(id) ?? -1)
    )
      return false
    const i = this.lobby.racers.findIndex((d) => d.id === id)
    if (i < 0 || s.runs[i].done) return false
    this.actionSeq.set(id, p.seq)
    if (p.reset && !s.countdown && s.time - (this.lastReset.get(id) ?? -10) > 2) {
      s.reset(i)
      this.lastReset.set(id, s.time)
    }
    if (p.shift) {
      const q = this.shifts.get(id) ?? []
      if (q.length < 6) {
        q.push(p.shift, 0)
        this.shifts.set(id, q)
      }
    }
    return true
  }
  coast(id: string) {
    // Freeze the last sequence number, but never hold throttle or steering
    // while the transport is waiting for the driver to reconnect.
    this.shifts.delete(id)
    this.actionSeq.set(id, Math.max(this.actionSeq.get(id) ?? -1, this.controls.get(id)?.seq ?? -1))
    if (this.loading) this.loadedSeats.delete(id)
    if (this.controls.has(id)) this.lastInput.set(id, -Infinity)
  }
  leave(id: string) {
    const { racers } = this.lobby
    const i = racers.findIndex((d) => d.id === id)
    if (i < 0 || racers[i].bot || this.ended) return
    if (!this.game) {
      racers.splice(i, 1)
      if (id === this.lobby.owner) {
        this.lobby.owner = racers.find((d) => !d.bot)?.id ?? ''
        this.lobby.racers = this.lobby.owner ? racers : []
        this.lobby.racers.filter((d) => d.bot).forEach((d, i) => (d.model = this.botModel(i)))
      }
      this.rosterChanged()
    } else if (!this.game.runs[i].done) {
      const run = this.game.runs[i]
      run.done = run.failed = true
      this.controls.delete(id)
      this.game.cars[i].body.setEnabled(false)
      this.loadedSeats.delete(id)
      if (id === this.lobby.owner) this.lobby.owner = this.presentHumans()[0]?.id ?? ''
      if (this.loading) this.release()
    }
  }
  advance(dt: number) {
    const s = this.game
    if (!s || this.ended || !Number.isFinite(dt) || dt <= 0) return
    if (this.loading) {
      // Real elapsed time, not simulation time: neither lights nor a seat may
      // move before every remaining human has warmed their renderer.
      this.loadTime += dt
      if (this.loadTime >= loadTimeoutSeconds) {
        this.cancel('load-timeout')
        return
      }
    } else this.acc += Math.min(dt, 0.2)
    const input = this.lobby.racers.map(({ id }, i) =>
      s.runs[i].done || s.time - (this.lastInput.get(id) ?? 0) > 0.55
        ? idle
        : (this.controls.get(id) ?? idle),
    )
    while (this.acc + 1e-10 >= step) {
      const tickInput = this.shifts.size
        ? input.map((d, i) => {
            const id = this.lobby.racers[i].id,
              q = this.shifts.get(id)
            if (!q?.length) return d
            const shift = q.shift()!
            if (!q.length) this.shifts.delete(id)
            return { ...d, shift }
          })
        : input
      s.tick(idle, tickInput)
      this.acc -= step
    }
    const frame: Snapshot = {
      seq: ++this.frameSeq,
      loading: this.loading,
      ...(this.loading ? { loaded: this.loadedSeats.size, required: this.presentHumans().length } : {}),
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
          turnLamp: c.turnSignal?.lit ?? 0,
          nitroCharge: c.nitroCharge,
          nitroLevel: c.nitroLevel,
          nitroDelay: c.nitroDelay,
          speed: c.speed,
          vx: v.x,
          vy: v.y,
          yawRate: c.body.angvel().y,
          tow: c.resetSerial,
          impact: c.impact,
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
    this.emit({ type: 'frame', body: frame })
    if (this.loading) return
    if (!this.firstFinish && s.runs.some((r) => r.done && !r.failed)) this.firstFinish = s.time
    if (
      s.runs.every((r) => r.done) ||
      (this.firstFinish && s.time - this.firstFinish > 30) ||
      s.time > Math.max(210, (s.event?.length ?? 0) / 15)
    ) {
      this.ended = true
      const podium: Result[] = frame.states
        .map((d) => {
          const failed = d.failed || !d.done
          return {
            id: d.id,
            time: d.time,
            pos: d.pos,
            prize: failed ? 0 : ([1800, 1200, 800, 500, 300, 150][d.pos - 1] ?? 0),
            failed,
          }
        })
        .sort((a, b) => a.pos - b.pos)
      this.emit({ type: 'end', body: podium })
    }
  }
  dispose() {
    this.ended = true
    this.game?.dispose()
    this.game = undefined
  }
}
