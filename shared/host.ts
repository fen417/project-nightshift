import { validTurnSide } from './vehicle/turnSignal'
import { Session } from './session'
import { step, idle } from './physics'
import { models, plateText } from './catalog'
import { networkVersion, venues, type Command, type Snapshot, type Lobby, type Result } from './network'

export type Notice =
  | { type: 'grid' | 'start'; body: Lobby }
  | { type: 'frame'; body: Snapshot }
  | { type: 'end'; body: Result[] }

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
    (d.turnIntent === undefined || validTurnSide(d.turnIntent)) &&
    (d.nitro === undefined || typeof d.nitro === 'boolean') &&
    (d.reset === undefined || typeof d.reset === 'boolean')
  )
}

// The network owner assigns seats. Peers can send controls for their own seat, never a pose or finish.
export class RaceHost {
  readonly lobby: Lobby
  game?: Session
  private controls = new Map<string, Command>()
  private lastReset = new Map<string, number>()
  private lastInput = new Map<string, number>()
  private acc = 0
  private firstFinish = 0
  ended = false
  constructor(
    event: number,
    private emit: (notice: Notice) => void,
  ) {
    this.lobby = { courseVersion: networkVersion, event: venues.includes(event) ? event : venues[0], racers: [] }
  }
  join(id: string, model: number, plate?: unknown) {
    if (
      this.ended ||
      this.game ||
      this.lobby.racers.length >= 4 ||
      this.lobby.racers.some((d) => d.id === id)
    )
      return false
    const value = plateText(plate)
    this.lobby.racers.push({
      id,
      ...(value ? { plate: value } : {}),
      model: Number.isInteger(model) && models[model] ? model : 0,
      ready: false,
    })
    this.emit({ type: 'grid', body: this.lobby })
    return true
  }
  toggle(id: string) {
    const { racers, event } = this.lobby
    const d = racers.find((d) => d.id === id)
    if (!d || this.game || this.ended) return
    d.ready = !d.ready
    this.emit({ type: 'grid', body: this.lobby })
    if (racers.length >= 2 && racers.every((d) => d.ready)) {
      this.game = Session.grid(event, racers)
      this.emit({ type: 'start', body: this.lobby })
    }
  }
  drive(id: string, data: unknown) {
    const s = this.game
    if (!s || this.ended || !validInput(data) || data.seq <= (this.controls.get(id)?.seq ?? -1)) return false
    const i = this.lobby.racers.findIndex((d) => d.id === id)
    if (i < 0 || s.runs[i].done) return false
    const { seq, sent, gas, brake, hand, steer, nitro, turnIntent } = data
    this.controls.set(id, { seq, sent, gas, brake, hand, steer, nitro, turnIntent })
    this.lastInput.set(id, s.time)
    if (data.reset && !s.countdown && s.time - (this.lastReset.get(id) ?? -10) > 2) {
      s.reset(i)
      this.lastReset.set(id, s.time)
    }
    return true
  }
  coast(id: string) {
    // Freeze the last sequence number, but never hold throttle or steering
    // while the transport is waiting for the driver to reconnect.
    if (this.controls.has(id)) this.lastInput.set(id, -Infinity)
  }
  leave(id: string) {
    const { racers } = this.lobby
    const i = racers.findIndex((d) => d.id === id)
    if (i < 0 || this.ended) return
    if (!this.game) {
      racers.splice(i, 1)
      for (const racer of racers) racer.ready = false
      this.emit({ type: 'grid', body: this.lobby })
    } else if (!this.game.runs[i].done) {
      const run = this.game.runs[i]
      run.done = run.failed = true
      this.controls.delete(id)
      this.game.cars[i].body.setEnabled(false)
    }
  }
  advance(dt: number) {
    const s = this.game
    if (!s || this.ended || !Number.isFinite(dt) || dt <= 0) return
    this.acc += Math.min(dt, 0.2)
    const input = this.lobby.racers.map(({ id }, i) =>
      s.runs[i].done || s.time - (this.lastInput.get(id) ?? 0) > 0.55
        ? idle
        : (this.controls.get(id) ?? idle),
    )
    while (this.acc + 1e-10 >= step) {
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
          turnLamp: c.turnSignal?.lit ?? 0,
          nitroCharge: c.nitroCharge,
          nitroLevel: c.nitroLevel,
          nitroDelay: c.nitroDelay,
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
    this.emit({ type: 'frame', body: frame })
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
            prize: failed ? 0 : [1800, 1200, 800, 500][d.pos - 1],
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
