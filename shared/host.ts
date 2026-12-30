import { buildObject, raceBuild, raceGarage, sameRaceBuild, validRaceBuild } from './buildCodec'
import { warmAuthorityPhysics } from './authorityWarmup'
import { BotGarage } from './botGarage'
import { racePoliceEligible } from './police/racePolice'
import { events } from './race'
import { defaultCircuitLaps, validCircuitLaps } from './onlineCourses'
import { duelFirstLeader } from './duel'
import { historyTicks, mergeDirectSamples, unpackAxes, validSamples, type Pulse } from './inputsWire'
import { validTurnSide } from './vehicle/turnSignal'
import { Session } from './session'
import { step, idle } from './physics'
import { standings } from './race'
import { models, plateText, type Build } from './catalog'
import { driverName } from './driverName'
import {
  botId,
  isBotId,
  loadTimeoutSeconds,
  raceCapacity,
  blankMode,
  networkVersion,
  venues,
  type Command,
  type Snapshot,
  type Lobby,
  type Driver,
  type CarChoice,
  type ReadyIntent,
  type Result,
} from './network'

export type Notice =
  | { type: 'grid' | 'start'; body: Lobby }
  | { type: 'frame'; body: Snapshot }
  | { type: 'end'; body: Result[]; race?: number }
  | { type: 'cancel'; body: 'load-timeout' | 'not-enough-drivers' }

// Damage is cosmetic. Match JSON and the binary byte codec to within 1/510.
const unitByte = (n: number) => Math.round(n * 255) / 255

export function validInput(data: unknown): data is Command {
  if (!data || typeof data !== 'object') return false
  const d = data as Command
  return (
    (d.leg===undefined||d.leg===1||d.leg===2) &&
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
    validSamples(d) &&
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
  private readonly policeSeed: number
  private readonly garage: BotGarage
  // A common car is a common model, never a shared tune. Keep the last
  // independent selection and the validated garage private to the authority.
  private individualCars = new Map<string, CarChoice>()
  private workshops = new Map<string, Map<number, Build>>()
  game?: Session
  private controls = new Map<string, Command>()
  private axes = new Map<string, number[]>()
  private lastReset = new Map<string, number>()
  private lastInput = new Map<string, number>()
  private elapsed = 0
  private actionSeq = new Map<string, number>()
  private shifts = new Map<string, (-1 | 0 | 1)[]>()
  private frameSeq = 0
  private ticksSinceFrame = 0
  private acc = 0
  private firstFinish = 0
  ended = false
  private completed = false
  private departed = new Set<string>()
  private raceNumber = 0
  get race() { return this.raceNumber }
  get podiumOpen() { return this.completed && this.ended }
  // First-generation in-process tests may pass no attempt ID. Public
  // transports always require the exact current attempt.
  matchesRace(value: unknown) { return value === this.raceNumber }
  constructor(
    event: number,
    private emit: (notice: Notice) => void,
    seed?: number,
    private direct = false,
  ) {
    this.garage = new BotGarage(seed)
    this.policeSeed = seed ?? Math.floor(Math.random() * 0x100000000)
    this.lobby = {
      owner: '',
      courseVersion: networkVersion,
      event: venues.includes(event) ? event : venues[0],
      revision: 0,
      race: 0,
      racers: [],
    }
  }
  join(id: string, model: number, plate?: unknown, name?: unknown, custom?: unknown, directory?: unknown) {
    if (
      this.ended ||
      this.game ||
      this.lobby.racers.length >= raceCapacity(this.lobby.event) ||
      typeof id !== 'string' ||
      !/^[a-z0-9_-]{1,64}$/i.test(id) ||
      isBotId(id) ||
      this.lobby.racers.some((d) => d.id === id)
    )
      return false
    const selected = Number.isInteger(model) && models[model] ? model : 0
    if (custom !== undefined && !validRaceBuild(custom, selected)) return false
    const garage = raceGarage(directory)
    if (!garage) return false
    const build = raceBuild(custom, selected), saved = garage.get(selected)
    if (build && saved && !sameRaceBuild(build, saved)) return false
    if (build) garage.set(selected, build)
    const chosen = build ?? saved
    this.workshops.set(id, garage)
    const value = chosen ? chosen.plate : plateText(plate), cleanName = driverName(name)
    if (!this.lobby.owner) this.lobby.owner = id
    // Humans first so that the first view and owner metadata are never a bot.
    const firstBot = this.lobby.racers.findIndex((d) => d.bot)
    const driver: Driver = {
      id,
      ...(value ? { plate: value } : {}),
      ...(cleanName ? { name: cleanName } : {}),
      model: selected,
      ...(chosen ? { build: structuredClone(chosen) } : {}),
      ready: false,
    }
    this.individualCars.set(id, this.carChoice(driver))
    this.lobby.racers.splice(firstBot < 0 ? this.lobby.racers.length : firstBot, 0, driver)
    this.rosterChanged(undefined, false)
    return true
  }
  private carChoice(d: Driver): CarChoice {
    return {
      model: d.model,
      ...(d.plate ? { plate: d.plate } : {}),
      ...(d.build ? { build: structuredClone(d.build) } : {}),
    }
  }
  private commonChoice(id: string, model: number): CarChoice {
    const build = this.workshops.get(id)?.get(model)
    return build ? { model, build, ...(build.plate ? { plate: build.plate } : {}) } : { model }
  }
  private assignCar(d: Driver, choice: CarChoice) {
    d.model = choice.model
    if (this.lobby.stockOnly) {
      delete d.build
      delete d.plate
      delete d.editing
      return
    }
    if (choice.plate) d.plate = choice.plate
    else delete d.plate
    if (choice.build) d.build = structuredClone(choice.build)
    else delete d.build
  }
  private rosterChanged(count = this.lobby.racers.filter((d) => d.bot).length, resetReady = true) {
    this.lobby.revision = (this.lobby.revision ?? 0) + 1
    const humans = this.lobby.racers.filter((d) => !d.bot)
    count = Math.max(0, Math.min(count, raceCapacity(this.lobby.event) - humans.length))
    if (resetReady) for (const d of humans) d.ready = false
    const owner = humans.find(d => d.id === this.lobby.owner)
    if (this.lobby.commonCar && owner) {
      // Resolve every seat synchronously before broadcasting a revision.
      // The owner's model ID alone is shared. A missing build is exact stock,
      // and bots never inherit any pilot's mods, livery or registration.
      const model = owner.model
      for (const d of humans) this.assignCar(d, this.commonChoice(d.id, model))
      this.lobby.racers = [
        ...humans,
        ...Array.from({ length: count }, (_, i): Driver => ({ id: botId(i + 1), model, bot: true, ready: true })),
      ]
    } else {
      if (!owner) {
        delete this.lobby.commonCar
        delete this.lobby.stockOnly
        this.individualCars.clear()
        this.workshops.clear()
      }
      for (const d of humans) this.assignCar(d, this.individualCars.get(d.id)!)
      const picks = this.garage.picks(humans.map(d => d.model), count)
      this.lobby.racers = [...humans, ...picks.map((model, i) => ({ id: botId(i + 1), model, bot: true, ready: true }))]
    }
    this.emit({ type: 'grid', body: this.lobby })
  }
  setCommonCar(id: string, enabled: unknown) {
    if (this.ended || this.game || !id || id !== this.lobby.owner ||
        typeof enabled !== 'boolean' || !this.lobby.racers.some(d => d.id === id && !d.bot)) return false
    if (!!this.lobby.commonCar === enabled) return true
    if (enabled) this.lobby.commonCar = true
    else delete this.lobby.commonCar
    this.rosterChanged()
    return true
  }
  setStockOnly(id: string, enabled: unknown) {
    if (this.ended || this.game || !id || id !== this.lobby.owner || typeof enabled !== 'boolean') return false
    if (!!this.lobby.stockOnly === enabled) return true
    if (enabled) this.lobby.stockOnly = true
    else delete this.lobby.stockOnly
    this.rosterChanged()
    return true
  }
  changeModel(id: string, choice: unknown) {
    const d = this.lobby.racers.find(s => s.id === id && !s.bot)
    const payload = buildObject(choice) ? choice : undefined
    if (payload && Object.keys(payload).some(k=>!['model','build','plate'].includes(k))) return false
    const model = payload ? payload.model : choice
    if (this.ended || this.game || !d || (this.lobby.commonCar && id !== this.lobby.owner && (!payload?.build || model !== d.model)) || typeof model !== 'number' ||
        !Number.isInteger(model) || !models[model]) return false
    if (payload?.build !== undefined && !validRaceBuild(payload.build, model)) return false
    const build = raceBuild(payload?.build, model)
    // The selected build may have been refreshed locally; keep it in the
    // seat's private workshop, never in another pilot's state.
    if (build) this.workshops.get(id)?.set(model, build)
    if (this.lobby.commonCar) {
      const choice = this.commonChoice(id, model)
      if (build && this.individualCars.get(id)?.model === model) this.individualCars.set(id, choice)
      if (d.model === model && (choice.plate ?? '') === (d.plate ?? '') && sameRaceBuild(d.build, choice.build)) return true
      this.assignCar(d, choice)
    } else {
      // Legacy numeric callers stay stock-only. Modern callers supply the
      // selected model's saved build, and may use a personal career plate.
      const value = build ? build.plate : payload ? plateText(payload.plate) : (model===d.model ? d.plate ?? '' : '')
      if (d.model === model && value === (d.plate ?? '') && sameRaceBuild(d.build, build)) return true
      this.individualCars.set(id, { model, build, plate: value })
      this.assignCar(d, this.individualCars.get(id)!)
    }
    this.rosterChanged(undefined, false)
    return true
  }
  setEvent(id: string, event: unknown) {
    if (
      this.ended ||
      this.game ||
      !id ||
      id !== this.lobby.owner ||
      typeof event !== 'number' ||
      !venues.includes(event) ||
      this.lobby.racers.filter(d=>!d.bot).length > raceCapacity(event)
    )
      return false
    if (this.lobby.event === event) return true
    this.lobby.event = event
    delete this.lobby.laps
    if (!racePoliceEligible(events[event], true)) delete this.lobby.police
    this.rosterChanged()
    return true
  }
  setLaps(id: string, laps: unknown) {
    if (this.ended || this.game || !id || id !== this.lobby.owner ||
        events[this.lobby.event]?.kind !== 'circuit' ||
        typeof laps !== 'number' || !validCircuitLaps(this.lobby.event, laps)) return false
    if ((this.lobby.laps ?? defaultCircuitLaps(this.lobby.event)) === laps) return true
    this.lobby.laps = laps
    this.rosterChanged()
    return true
  }
  setDry(id: string, enabled: unknown) {
    if (this.ended || this.game || !id || id !== this.lobby.owner || typeof enabled !== 'boolean') return false
    if (!!this.lobby.dry === enabled) return true
    if (enabled) this.lobby.dry = true
    else delete this.lobby.dry
    this.rosterChanged()
    return true
  }
  setPolice(id: string, enabled: unknown) {
    if (this.ended || this.game || !id || id !== this.lobby.owner ||
        typeof enabled !== 'boolean' || (enabled && !racePoliceEligible(events[this.lobby.event], true))) return false
    if (!!this.lobby.police === enabled) return true
    if (enabled) this.lobby.police = true
    else delete this.lobby.police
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
      count > raceCapacity(this.lobby.event) - humans.length
    )
      return false
    if (count === this.lobby.racers.length - humans.length) return true
    this.rosterChanged(count, false)
    this.startIfReady()
    return true
  }
  private presentHumans() {
    return this.lobby.racers.filter((d, i) => !d.bot && !this.departed.has(d.id) && !this.game?.runs[i].failed)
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
  loaded(id: string, race?: unknown) {
    if ((race !== undefined && !this.matchesRace(race)) || (race === undefined && this.raceNumber > 1) || !this.game || !this.loading || this.ended || !this.presentHumans().some((d) => d.id === id))
      return false
    // Still behind the loading barrier: warm only the independent throwaway world.
    // The first acknowledgement may be the last (human + bots).
    warmAuthorityPhysics()
    this.loadedSeats.add(id)
    this.release()
    return true
  }
  // In-process host tests/tools can toggle the currently displayed roster.
  // Both public transports use setReady with the observed revision instead.
  toggle(id: string) {
    const d = this.lobby.racers.find((r) => r.id === id)
    if (d) this.setReady(id, { revision: this.lobby.revision, ready: !d.ready })
  }
  setEditing(id: string, enabled: unknown) {
    const d = this.lobby.racers.find(r => r.id === id && !r.bot)
    if (!d || this.game || this.ended || typeof enabled !== 'boolean') return false
    if (enabled && this.lobby.stockOnly) return false
    if (enabled) d.editing = true
    else delete d.editing
    // This is not a roster/rules change. Other seats keep their readiness.
    this.emit({ type: 'grid', body: this.lobby })
    if (!enabled) this.startIfReady()
    return true
  }
  setReady(id: string, intent: unknown) {
    const { racers, revision } = this.lobby
    const d = racers.find((d) => d.id === id)
    const command = intent as ReadyIntent | null
    if (!d || d.bot || d.editing || this.game || this.ended || !command || typeof command !== 'object' ||
        !Number.isSafeInteger(command.revision) || command.revision !== revision ||
        typeof command.ready !== 'boolean') return false
    if (d.ready === command.ready) return true
    d.ready = command.ready
    this.emit({ type: 'grid', body: this.lobby })
    this.startIfReady()
    return true
  }
  private startIfReady() {
    const { racers, event } = this.lobby
    if (this.game || this.ended || racers.length < 2 || !racers.every(d => d.ready && !d.editing)) return
    this.lobby.race = ++this.raceNumber
    this.game = Session.grid(event, racers, true, this.lobby.police ? (this.policeSeed + this.raceNumber - 1) >>> 0 : undefined, !!this.lobby.police, !!this.lobby.commonCar, duelFirstLeader(this.raceNumber), this.lobby.laps, !!this.lobby.dry, !!this.lobby.stockOnly)
    this.loading = true
    this.emit({ type: 'start', body: this.lobby })
  }
  drive(id: string, data: unknown) {
    const s = this.game
    if (
      !s ||
      this.loading ||
      this.ended ||
      (isBotId(id) || this.departed.has(id)) ||
      !validInput(data) ||
      (s.duel ? data.leg!==s.duel.phase : data.leg!==undefined) ||
      (data.race === undefined ? this.raceNumber > 1 : !this.matchesRace(data.race)) ||
      data.seq <= (this.controls.get(id)?.seq ?? -1)
    )
      return false
    const i = this.lobby.racers.findIndex((d) => d.id === id)
    if (i < 0 || s.runs[i].done) return false
    const { seq, sent, gas, brake, hand, steer, nitro, turnIntent, turnEpoch } = data
    const old = this.controls.get(id)
    if (data.sampleTick !== undefined && old?.sampleTick !== undefined && data.sampleTick <= old.sampleTick)
      return false
    if (old?.turnEpoch !== undefined && turnEpoch !== undefined && turnEpoch > old.turnEpoch)
      s.cars[i].turnSignal?.reset()
    if (!data.sampleTick) this.axes.delete(id)
    else if (data.samples) {
      // Replay only unseen input, never old transforms. A 100 Hz tap can
      // begin and end before a single 25 Hz host update or get coalesced.
      const unseen = data.sampleTick - (old?.sampleTick ?? 0)
      const q = this.axes.get(id) ?? []
      if (this.direct) mergeDirectSamples(q, data, old)
      else q.push(...data.samples.slice(-unseen))
      if (q.length > historyTicks) q.splice(0,q.length-historyTicks)
      this.axes.set(id,q)
    }
    else if (this.direct) this.axes.delete(id)
    this.controls.set(id, { seq, sent, gas, brake, hand, steer, nitro, turnIntent, turnEpoch, sampleTick:data.sampleTick, leg:data.leg })
    this.lastInput.set(id, this.elapsed)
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
      (isBotId(id) || this.departed.has(id)) ||
      !p ||
      typeof p !== 'object' ||
      (s.duel ? p.leg!==s.duel.phase : p.leg!==undefined) ||
      (p.race === undefined ? this.raceNumber > 1 : !this.matchesRace(p.race)) ||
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
    if (p.shift && !s.countdown) {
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
    this.axes.delete(id)
    this.actionSeq.set(id, Math.max(this.actionSeq.get(id) ?? -1, this.controls.get(id)?.seq ?? -1))
    if (this.loading) this.loadedSeats.delete(id)
    if (this.controls.has(id)) this.lastInput.set(id, -Infinity)
  }
  leave(id: string) {
    // A transport may finish disconnecting seats after onDispose cleared the workshop.
    if (this.ended && !this.game) return
    const { racers } = this.lobby
    const i = racers.findIndex((d) => d.id === id)
    if (i < 0 || racers[i].bot) return
    if (!this.game) {
      this.individualCars.delete(id)
      this.workshops.delete(id)
      racers.splice(i, 1)
      if (id === this.lobby.owner) {
        this.lobby.owner = racers.find((d) => !d.bot)?.id ?? ''
        this.lobby.racers = this.lobby.owner ? racers : []
      }
      this.rosterChanged()
    } else {
      // Keep the frozen race order, but remember actual disconnects even
      // if they finished or DNF'd already. DNF is not the same as leaving.
      this.departed.add(id)
      this.controls.delete(id)
      this.axes.delete(id)
      this.loadedSeats.delete(id)
      this.individualCars.delete(id)
      this.workshops.delete(id)
      if (!this.ended && !this.game.runs[i].done) {
        this.game.runs[i].done = this.game.runs[i].failed = true
        this.game.cars[i].body.setEnabled(false)
      }
      if (id === this.lobby.owner) this.lobby.owner = racers.find(d => !d.bot && !this.departed.has(d.id))?.id ?? ''
      if (this.loading && !this.ended) this.release()
    }
  }
  nextRace(id: string, race = this.raceNumber) {
    if (!this.podiumOpen || !id || id !== this.lobby.owner || !this.matchesRace(race)) return false
    const botCount = this.lobby.racers.filter(d=>d.bot).length
    this.lobby.racers = this.lobby.racers.filter(d=>!d.bot && !this.departed.has(d.id))
    this.game?.dispose()
    this.game = undefined
    this.completed = this.ended = this.loading = false
    this.loadTime = this.acc = this.firstFinish = this.elapsed = this.ticksSinceFrame = 0
    this.loadedSeats.clear(); this.departed.clear()
    this.controls.clear(); this.lastInput.clear(); this.lastReset.clear(); this.actionSeq.clear(); this.shifts.clear()
    this.axes.clear()
    this.rosterChanged(botCount)
    return true
  }
  advance(dt: number, snapshotTicks = 0) {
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
    // Race time is frozen before green. Input age must also include countdown
    // and time discarded by the simulation backlog cap after a stalled frame.
    this.elapsed += dt
    const phase = s.duel?.phase
    while (this.acc + 1e-10 >= step) {
      const at = this.elapsed - this.acc
      const input = this.lobby.racers.map(({ id }, i) => {
        if (s.runs[i].done || at - (this.lastInput.get(id) ?? 0) >= 0.55) {
          this.axes.delete(id)
          return idle
        }
        const current = this.controls.get(id) ?? idle
        const sample = this.axes.get(id)?.shift()
        return sample === undefined ? current : {...unpackAxes(sample), turnIntent:current.turnIntent}
      })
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
      const leg=s.duel?.phase
      s.tick(idle, tickInput)
      this.ticksSinceFrame++
      if(leg!==s.duel?.phase){
        this.controls.clear();this.axes.clear();this.shifts.clear();this.lastInput.clear();this.lastReset.clear();this.actionSeq.clear()
      }
      this.acc -= step
      if (s.event?.kind === 'drift' && s.runs.every(r => r.done)) break
    }
    const kind=s.event!.kind
    const scoreRace=kind==='drift'||kind==='trap'
    const deadlineRace=kind==='time'||kind==='checkpoint'
    if (!s.duel && !this.firstFinish && s.runs.some(r=>r.done&&!r.failed)) this.firstFinish=s.time
    const timedOut=!s.duel && !this.loading && (
      (!scoreRace && !deadlineRace && this.firstFinish>0 && s.time-this.firstFinish>30) ||
      (s.driftDeadline === undefined &&
        s.time>Math.max(210,s.event!.length/(scoreRace?7:15),deadlineRace?s.event!.target+s.runs[0].gates.length*3.35+1:0))
    )
    if(timedOut) {
      for(const r of s.runs) if(!r.done)r.done=r.failed=true
      ;[...s.runs].sort(standings).forEach((r,i)=>r.position=i+1)
    }
    if (!this.loading && (timedOut || s.runs.every(r=>r.done))) s.racePolice?.stop(s.time)

    // Pace by completed physics ticks, not timer accuracy. A delayed wakeup
    // emits one current snapshot. Never withhold a leg change or finish.
    if (!this.loading && this.ticksSinceFrame < snapshotTicks && phase === s.duel?.phase &&
        !timedOut && !s.runs.every(r => r.done)) return
    this.ticksSinceFrame = snapshotTicks ? this.ticksSinceFrame % snapshotTicks : 0
    const debris = s.raceScenery?.debris()
    const cordon = s.racePolice?.cordonFrame()
    const frame: Snapshot = {
      seq: ++this.frameSeq,
      race: this.raceNumber,
      loading: this.loading,
      ...(this.loading ? { loaded: this.loadedSeats.size, required: this.presentHumans().length } : {}),
      clock: s.time,
      countdown: s.countdown,
      ...(s.duel?{duel:s.duel.snapshot()}:{}),
      ...(s.street ? { traffic: s.street.snapshot() } : {}),
      ...(s.racePolice ? { police: s.racePolice.snapshot() } : {}),
      ...(debris?.length ? {debris} : {}),
      ...(cordon ? {cordon} : {}),
      states: s.cars.slice(0, s.runs.length).map((c, i) => {
        const id = this.lobby.racers[i].id,
          r = s.runs[i],
          v = c.body.linvel()
        return {
          id,
          x: c.x,
          y: c.y,
          z: c.z,
          yaw: c.yaw,
          // Attitude is display only. Quantize once at the authority so JSON
          // and the compact binary channel carry exactly the same pose.
          pitch: Math.fround(c.pitch),
          roll: Math.fround(c.roll),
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
          hitSerial: c.hitSerial,
          hitPeak: unitByte(c.hitPeak),
          wear: c.build.wear.map(unitByte),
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
          ...(!['sprint','circuit','duel'].includes(kind) ? {mode:{
            ...blankMode(),score:r.score,limit:r.limit,split:r.splits.at(-1)??0,trap:r.traps.at(-1)??0,
            chain:r.drift?.chain??0,driftDistance:r.drift?.distance??0,remaining:r.drift?.remaining??0,
            ...r.drag?.snapshot(),
          }} : {}),
        }
      }),
    }
    this.emit({ type: 'frame', body: frame })
    if (this.loading) return
    if (s.runs.every((r) => r.done)) {
      this.ended = this.completed = true
      const podium: Result[] = frame.states
        .map((d,i) => {
          const match=s.duel
          const failed = d.failed || !d.done
          return {
            id: d.id,
            time: d.time,
            pos: d.pos,
            prize: failed ? 0 : match?.frame.winner===-1 ? 1200 : ([1800, 1200, 800, 500, 300, 150][d.pos - 1] ?? 0),
            failed,
            ...(match?{score:Math.round(match.points(i)),duelReason:match.reason(i),...(match.frame.winner===-1?{draw:true as const}:{})}:scoreRace ? {score:d.mode?.score??0} : {}),
          }
        })
        .sort((a, b) => a.pos - b.pos)
      this.emit({ type: 'end', body: podium, race: this.raceNumber })
    }
  }
  dispose() {
    this.ended = true
    this.completed = false
    this.departed.clear()
    this.workshops.clear(); this.individualCars.clear()
    this.game?.dispose()
    this.game = undefined
  }
}
