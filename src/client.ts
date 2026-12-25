import R from '#rapier'
import { IntentClock } from '../shared/inputsWire'
import { RaceTimeline, discontinuity, inwardGuard, stamp } from './multiplayer/timeline'
import { type CarChoice, type Command, type Result, type Lobby, type Snapshot, type State } from '../shared/network'
import type { Notice } from '../shared/host'
import type { Transport, Request } from './multiplayer/transport'
import { SnapshotMeter, type NetHealth } from './multiplayer/diagnostics'
import { loadTimeoutSeconds, networkVersion } from '../shared/network'
import { validFrame, validLobby, validPodium } from './multiplayer/validation'
import { Session } from '../shared/session'
import { angle, clamp, mix } from '../shared/roads'
import { type Input, idle, rotation, step } from '../shared/physics'
import { bodyDatum } from '../shared/vehicle/landing'
import { replicaAttitude } from './multiplayer/replicaAttitude'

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
  loading = false
  private intent = new IntentClock()
  private finished = false
  private race?: number
  private lastRace = -1
  private assetsReady = false
  private ackAt = -Infinity
  reconnecting = false
  closed = false
  latest?: Snapshot
  previous?: Snapshot
  received = 0
  order: string[] = []
  private watchdog?: ReturnType<typeof setInterval>
  localAuthority = false
  private meter?: SnapshotMeter
  private echo?: number
  private echoAt = -Infinity
  get rttMs() {
    // An echoed command is round trip to the application (including the host
    // tick), not ICE RTT. Keep the predictor's capped/smoothed ping untouched.
    return !this.localAuthority && !this.reconnecting && this.now() - this.echoAt < 2000
      ? this.echo
      : undefined
  }
  measure(enabled: boolean) {
    if (enabled) this.meter ??= new SnapshotMeter()
    else this.meter = undefined
  }
  diagnostics(): NetHealth {
    const sample = this.meter?.read(this.now()) ?? {}
    const valid = sample.ageMs !== undefined && sample.ageMs < 2000
    return {
      role: this.localAuthority ? 'host' : this.direct ? 'peer' : 'server',
      ...(this.connection?.diagnostics?.() ?? {}),
      ...sample,
      rttMs: this.rttMs,
      jitterMs: valid ? this.timeline.jitterMs : undefined,
      delayMs: valid ? this.timeline.delayMs : undefined,
    }
  }
  private mode: 'direct' | 'server' = 'server'
  get direct() {
    return this.mode === 'direct'
  }
  private readonly timeline = new RaceTimeline()
  private trafficModels: number[] = []
  private policeModels: number[] = []
  private replica?: Session
  private applied = new Map<string, State>()
  private rttReady = false
  constructor(
    private callbacks: Callbacks,
    private now = () => performance.now(),
  ) {}
  private replicas(s: Session) {
    if (s === this.replica) return
    this.replica = s
    // Only RaceHost solves vehicle-to-vehicle impulses. Keep the render bodies
    // enabled (visibility, HUD) but outside Rapier contact/query groups here.
    for (const c of s.cars.slice(1)) {
      c.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
      for (let n = 0; n < c.body.numColliders(); n++) c.body.collider(n).setCollisionGroups(0)
    }
  }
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
    if (this.loading && this.assetsReady) this.ack()
  }
  changeModel(model: number | CarChoice) {
    if (!this.s && !this.closed) this.connection?.changeModel(model)
  }
  setCommonCar(enabled: boolean) {
    if (!this.s && !this.closed) this.connection?.setCommonCar(enabled)
  }
  setPolice(enabled: boolean) {
    if (!this.s && !this.closed) this.connection?.setPolice(enabled)
  }
  setBots(count: number) {
    if (!this.s && !this.closed) this.connection?.setBots(count)
  }
  setEvent(event: number) {
    if (!this.s && !this.closed) this.connection?.setEvent(event)
  }
  nextRace() {
    if (this.finished && !this.closed) this.connection?.nextRace()
  }
  private resetRace() {
    clearInterval(this.watchdog)
    this.watchdog = undefined
    this.s?.dispose()
    this.s = this.replica = undefined
    this.order = []; this.trafficModels = []; this.policeModels = []
    this.previous = this.latest = undefined
    this.timeline.clear(); this.applied.clear(); this.meter?.reset()
    this.loading = this.reconnecting = this.pending = this.assetsReady = this.finished = false
    this.ackAt = this.echoAt = -Infinity
    this.echo = undefined; this.rttReady = false
    this.seq = this.last = this.ping = this.received = 0
    this.intent = new IntentClock()
    this.race = undefined
  }
  private ack() {
    this.ackAt = this.now()
    this.connection?.loaded()
  }
  loaded() {
    if (!this.s || !this.loading || this.closed || this.assetsReady) return
    this.assetsReady = true
    this.ack()
  }
  ready() {
    this.connection?.ready()
  }
  recovering() {
    if (this.closed || !this.s || this.finished) return
    this.reconnecting = true
    this.meter?.reset()
    this.echoAt = -Infinity
    this.ackAt = -Infinity
    this.pending = false
    this.previous = this.latest = undefined
    this.timeline.clear()
    this.applied.clear()
    this.rttReady = false
  }
  disconnected(reason?: string) {
    if (this.closed) return
    this.leave()
    this.callbacks.disconnected(reason)
  }
  receive(room: string, self: string, notice: Notice) {
    if (this.closed) return
    this.self = self
    if (
      (notice.type === 'grid' || notice.type === 'start') &&
      notice.body?.courseVersion !== networkVersion
    ) {
      this.disconnected('В этой комнате другая версия игровой симуляции. Обновите игру и сервер.')
      return
    }
    if (notice.type === 'grid') {
      if (!validLobby(notice.body, self)) return
      if (this.finished) {
        // Only the matching completed attempt may return us to the lobby.
        if (notice.body.race !== this.race) return
        this.resetRace()
      }
      if (!this.s && (notice.body.race ?? -1) >= this.lastRace) this.callbacks.grid(room, notice.body, self)
    } else if (notice.type === 'start') {
      const l = notice.body
      if (this.s || !validLobby(l, self) || l.racers.length < 2 ||
          (l.race !== undefined && l.race <= this.lastRace)) return
      this.race = l.race
      if (l.race !== undefined) this.lastRace = l.race
      this.loading = true
      this.localAuthority = this.direct && l.owner === self
      this.order = l.racers.map((d) => d.id)
      const i = this.order.indexOf(self)
      const s = (this.s = Session.grid(l.event, l.racers, false, l.police ? true : undefined, false, !!l.commonCar))
      rotateSeat(s.cars, i)
      // The camera/listener follows the locally controlled racer, not host seat 0.
      if (s.racePolice) s.racePolice.player = s.player
      this.policeModels = s.racePolice?.cars.map((c) => c.build.id) ?? []
      // Civilian models are fixed slots, independent of self-seat rotation.
      this.trafficModels = s.street?.cars.map((c)=>c.build.id) ?? []
      this.replicas(s)
      rotateSeat(s.runs, i)
      rotateSeat(this.order, i)
      this.received = this.now()
      this.watchdog = setInterval(() => {
        const timeout = this.loading ? (loadTimeoutSeconds + 5) * 1000 : 12000
        if (this.now() - this.received > timeout)
          this.disconnected(
            this.loading ? 'Создатель не завершил подготовку трассы.' : 'Нет данных гонки больше 12 секунд',
          )
      }, 1500)
      this.callbacks.start(s)
    } else if (notice.type === 'frame') {
      const f = notice.body
      if (!this.s || this.finished || (this.race !== undefined && f.race !== this.race) || !validFrame(f, this.order, this.s.run!.gates.length, this.trafficModels, this.policeModels) || f.clock < this.s.time) return
      if(!['sprint','circuit','duel'].includes(this.s.run!.event.kind) && !f.states.every(d=>!!d.mode))return
      const now = this.now()
      if (f.loading) {
        if (!this.loading) return // late heartbeat after an already running race
        this.latest = f
        this.received = now
        this.reconnecting = false
        // All loading frames deliberately share the same frozen race stamp.
        // A lost ack or a reconnected socket must not strand a prepared driver.
        if (this.assetsReady && now - this.ackAt >= 1000) this.ack()
        return
      }
      if (this.loading) {
        // Loading heartbeats may intentionally coalesce. Start a fresh sequence at race release.
        this.meter?.reset()
        this.loading = false
        this.previous = this.latest = undefined
        this.timeline.clear()
      }
      if (!this.timeline.push(f, now)) return
      this.meter?.accept(now, f.seq)
      this.replicas(this.s)
      this.reconnecting = false
      this.received = now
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
        const m=a.mode
        if(m) {
          r.score=m.score;r.limit=m.limit
          if(r.gate && m.split>0)r.splits[r.gate-1]=m.split
          if(r.event.kind==='trap'&&r.gate)r.traps[r.gate-1]=m.trap
          if(r.drift){r.drift.chain=m.chain;r.drift.distance=m.driftDistance;r.drift.remaining=m.remaining}
          r.drag?.receive(m)
        }
        if (!i) {
          this.reconcile(a)
          if(r.drag){this.s.player.rpm=a.rpm;this.s.player.gear=a.gear}
        }
      }
      if(this.s.event?.kind==='knockout'){
        const failures=this.s.runs.filter(r=>r.failed)
        this.s.eliminated=failures.length
        this.s.lastElimination=Math.max(0,...failures.map(r=>r.time))
      }
    } else if (
      notice.type === 'cancel'  &&
      this.s &&
      (notice.body === 'load-timeout' || notice.body === 'not-enough-drivers')
    ) {
      this.disconnected(
        notice.body === 'load-timeout'
          ? 'Не все водители успели загрузить трассу. Заезд отменён без результатов.'
          : 'На старте осталось недостаточно участников. Заезд отменён без результатов.',
      )
    } else if (notice.type === 'end' && this.s && !this.finished &&
        (this.race === undefined || notice.race === this.race) && validPodium(notice.body, this.order)) {
      this.finished = true
      clearInterval(this.watchdog)
      this.watchdog = undefined
      this.s.racePolice?.stop(this.s.time)
      this.loading = this.reconnecting = this.pending = false
      this.callbacks.finish(notice.body, self)
    }
  }
  private reconcile(d: State) {
    const c = this.s!.player,
      former = this.previous?.states.find((v) => v.id === d.id)
    if (d.sent && d.sent !== former?.sent) {
      const elapsed = this.received - d.sent
      if (elapsed >= 0 && Number.isFinite(elapsed)) {
        this.echo = elapsed
        this.echoAt = this.received
      }
      const rtt = clamp(elapsed, 0, 1000)
      this.ping = Math.round(this.rttReady ? mix(this.ping, rtt, 0.13) : rtt)
      this.rttReady = true
    }
    const cut =
      !former || discontinuity(former, d) || Math.hypot(c.x - d.x, c.z - d.z) > 14 || (d.done && !former.done)
    c.nitroCharge = d.nitroCharge
    c.nitroDelay = d.nitroDelay
    if (cut || d.done) {
      if (cut) c.reset(d)
      c.yaw = d.yaw
      c.body.setRotation(rotation(c.yaw), true)
      c.x = d.x
      c.y = d.y
      c.z = d.z
      replicaAttitude(c, d.pitch, d.roll)
      c.body.setTranslation({ x: d.x, y: d.y + 0.59, z: d.z }, true)
      c.body.setLinvel({ x: d.vx, y: d.vy ?? 0, z: d.vz }, true)
      c.body.setAngvel({ x: 0, y: d.yawRate ?? 0, z: 0 }, true)
      c.speed = d.speed
      c.lateral = lateralSpeed(d)
      c.gear = d.gear
      c.rpm = d.rpm
      c.freeRoll(0)
    } else if (
      !d.done &&
      (Math.hypot(d.vx - former.vx, d.vz - former.vz) > 2.2 || (d.impact ?? 0) > (former.impact ?? 0) + 0.12)
    ) {
      // This impulse already happened in the host world. Adopt its result
      // once, not velocity + an extra collision against a lagging replica.
      c.body.setLinvel({ x: d.vx, y: d.vy ?? c.body.linvel().y, z: d.vz }, true)
      if (d.yawRate !== undefined) c.body.setAngvel({ x: 0, y: d.yawRate, z: 0 }, true)
      c.speed = d.vx * Math.sin(c.yaw) + d.vz * Math.cos(c.yaw)
      c.lateral = d.vx * Math.cos(c.yaw) - d.vz * Math.sin(c.yaw)
    }
    c.nitroLevel = d.nitroLevel
    if (d.impact !== undefined) c.impact = Math.max(c.impact, d.impact)
  }
  // Continuous fixed-step correction, not a visible displacement on each
  // delivery. Do not chase an obsolete host pose during a network stall.
  private correct(d: State, age: number) {
    if (age > 0.2) return
    const c = this.s!.player,
      v = c.body.linvel(),
      w = c.body.angvel()
    const lead = clamp(age + this.ping * 0.00045, 0, 0.13)
    const dx = d.x + d.vx * lead - c.x,
      dz = d.z + d.vz * lead - c.z
    const k = Math.min(0.075, 0.09 / Math.max(0.001, Math.hypot(dx, dz)))
    const start = c.body.translation()
    let x = c.x + dx * k,
      z = c.z + dz * k
    let yaw = c.yaw + angle(d.yaw + (d.yawRate ?? 0) * lead - c.yaw) * 0.085
    let y = c.y + clamp((d.y + (d.vy ?? 0) * lead - c.y) * 0.085, -0.035, 0.035) + bodyDatum
    const hull = c.body.collider(0),
      local = hull.translationWrtParent()!
    const centre = (bx: number, by: number, bz: number, a: number) => ({
      x: bx + local.x * Math.cos(a) + local.z * Math.sin(a),
      y: by + local.y,
      z: bz - local.x * Math.sin(a) + local.z * Math.cos(a),
    })
    // Rapier already solved this step; correcting towards stale pre-impact motion
    // must not push the accepted hull further through the city wall. Compare against
    // its *existing* contact so a real separating host correction remains possible.
    const to = centre(x, y, z, yaw),
      rot = rotation(yaw)
    const wall = c.world.intersectionWithShape(to, rot, hull.shape, R.QueryFilterFlags.ONLY_FIXED)
    if (wall) {
      const depth = wall.contactShape(hull.shape, to, rot, 0)?.distance ?? 0
      const old =
        wall.contactShape(hull.shape, centre(start.x, start.y, start.z, c.yaw), c.body.rotation(), 0)
          ?.distance ?? 0
      if (depth < old - 0.0002) {
        x = start.x
        y = start.y
        z = start.z
        yaw = c.yaw
      }
    }
    c.body.setTranslation({ x, y, z }, true)
    c.body.setRotation(rotation(yaw), true)
    const vx = mix(v.x, d.vx, 0.065),
      vz = mix(v.z, d.vz, 0.065)
    c.body.setLinvel({ x: vx, y: d.vy === undefined ? v.y : mix(v.y, d.vy, 0.07), z: vz }, true)
    if (d.yawRate !== undefined) c.body.setAngvel({ x: w.x, y: mix(w.y, d.yawRate, 0.12), z: w.z }, true)
    c.acceptSupport()
    c.speed = vx * Math.sin(c.yaw) + vz * Math.cos(c.yaw)
    c.lateral = vx * Math.cos(c.yaw) - vz * Math.sin(c.yaw)
  }
  neutral() {
    this.pending = false
    if (this.closed || this.finished || this.reconnecting || !this.s || this.s.run?.done || this.s.run?.failed) return
    const now = this.now()
    this.intent.observe(idle)
    this.connection?.drive({ ...idle, race:this.race, turnEpoch: this.intent.epoch, seq: ++this.seq, sent: now })
    this.last = now
  }
  predict(input: Input) {
    if (!this.s || this.finished || this.reconnecting || this.loading) return
    const s = this.s!,
      now = this.now()
    const racing = !s.run!.done && !s.run!.failed
    if (!racing) this.pending = false
    const shift = racing ? this.intent.observe(input) : 0
    if (racing && (now - this.last > 30 || this.pending || shift)) {
      const data: Command = {
        ...input,
        race:this.race,
        shift,
        turnEpoch: this.intent.epoch,
        sent: now,
        seq: ++this.seq,
        reset: this.pending,
      }
      this.connection?.drive(data)
      this.pending = false
      this.last = now
    }
    if (!this.latest) return
    this.timeline.advance(now)
    if (this.latest.countdown) {
      // Rev prediction only; the authoritative launch RPM is corrected by snapshots.
      if(racing) s.run?.drag?.stage(s.player,input.gas,step)
      return
    }
    const f = this.latest,
      player = s.player
    for (let i = 1; i < this.order.length; i++) {
      const c = s.cars[i],
        id = this.order[i],
        latest = f.states.find((p) => p.id === id)!
      const near = clamp((20 - Math.hypot(latest.x - player.x, latest.z - player.z)) / 12)
      const b = this.timeline.sample(id, near),
        v = b.source,
        old = this.applied.get(id)
      if (old && v !== old && discontinuity(old, v)) c.resetSerial++
      this.applied.set(id, v)
      c.x = b.x
      c.y = b.y
      c.z = b.z
      c.yaw = b.yaw
      replicaAttitude(c, b.pitch, b.roll)
      const pos = { x: c.x, y: c.y + 0.59, z: c.z },
        rot = rotation(c.yaw)
      c.body.setEnabled(!latest.failed)
      c.body.setTranslation(pos, true)
      c.body.setRotation(rot, true)
      c.body.setNextKinematicTranslation(pos)
      c.body.setNextKinematicRotation(rot)
      c.gear = latest.gear
      c.rpm = latest.rpm
      if (c.turnSignal) c.turnSignal.lit = latest.turnLamp ?? 0
      c.nitroCharge = latest.nitroCharge
      c.nitroLevel = latest.nitroLevel
      c.nitroDelay = latest.nitroDelay
      c.speed = latest.speed
      c.lateral = lateralSpeed(latest)
      c.braking = latest.brake
      if (latest.impact !== undefined) c.impact = latest.impact
      const a = this.previous?.states.find((p) => p.id === id) ?? latest
      const rate =
        latest.yawRate ?? angle(latest.yaw - a.yaw) / Math.max(0.01, stamp(f) - stamp(this.previous ?? f))
      c.freeRoll(c.speed * step, clamp((rate * 2.68) / Math.max(3, Math.abs(c.speed)), -0.55, 0.55))
    }
    for (const [i,d] of (f.traffic ?? []).entries()) {
      const c=s.cars[this.order.length+i]
      const near=clamp((20-Math.hypot(d.x-player.x,d.z-player.z))/12)
      const pose=this.timeline.sampleTraffic(i,near)
      const yawBefore=c.yaw
      Object.assign(c,pose)
      const pos={x:c.x,y:c.y+0.59,z:c.z}, rot=rotation(c.yaw)
      c.body.setEnabled(d.enabled)
      c.body.setTranslation(pos,true)
      c.body.setRotation(rot,true)
      c.body.setNextKinematicTranslation(pos)
      c.body.setNextKinematicRotation(rot)
      c.speed=d.speed
      c.braking=d.brake
      if(d.enabled) c.freeRoll(c.speed*step,clamp(angle(c.yaw-yawBefore)*2.68/Math.max(0.01,c.speed*step),-0.55,0.55))
    }
    for (const [i, d] of (f.police ?? []).entries()) {
      const c = s.racePolice!.cars[i]
      const near = clamp((20 - Math.hypot(d.x - player.x, d.z - player.z)) / 12)
      const pose = this.timeline.samplePolice(i, near)
      const previousYaw = c.yaw
      Object.assign(c, pose)
      const pos = { x: c.x, y: c.y + 0.59, z: c.z }, rot = rotation(c.yaw)
      c.body.setEnabled(d.enabled)
      c.body.setTranslation(pos, true)
      c.body.setRotation(rot, true)
      c.body.setNextKinematicTranslation(pos)
      c.body.setNextKinematicRotation(rot)
      c.speed = d.speed
      c.braking = d.brake
      if (d.enabled) c.freeRoll(c.speed * step, clamp(angle(c.yaw - previousYaw) * 2.68 / Math.max(0.01, Math.abs(c.speed) * step), -0.55, 0.55))
    }
    s.racePolice?.sync(f.clock)
    if (racing) {
      const startX = player.x,
        startZ = player.z
      player.turnSignal?.tick(input)
      player.before(s.run?.drag ? s.run.drag.control(player,input,step) : input, s.weather.wet)
      s.world.step()
      player.after()
      const age = Math.max(0, (now - this.received) * 0.001)
      if (age < 0.13)
        for (let i = 1; i < s.cars.length; i++) {
          const c = s.cars[i]
          if (
            !c.body.isEnabled() ||
            Math.abs(c.y - player.y) > 1 ||
            Math.hypot(c.x - player.x, c.z - player.z) > 6
          )
            continue
          const footprint = (v: typeof c) => {
            const h = v.body.collider(0).halfExtents()!,
              offset = v.spec.shape === 'yarix' ? 0.12 : 0
            return {
              x: v.x + offset * Math.sin(v.yaw),
              z: v.z + offset * Math.cos(v.yaw),
              yaw: v.yaw,
              hx: h.x,
              hz: h.z,
            }
          }
          const guard = inwardGuard(footprint(player), footprint(c), player.x - startX, player.z - startZ)
          if (guard) {
            // Keep the solved rigid pose intact until correct() validates the combined displacement.
            player.x += guard.x
            player.z += guard.z
          }
        }
      // Only guard the newly predicted motion, never obstruct an authoritative
      // separation, rest pose or recovery correction.
      this.correct(
        f.states.find((d) => d.id === this.order[0])!,
        age,
      )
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
