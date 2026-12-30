import { followRoad } from '../shared/traffic/attitude'
import R from '#rapier'
import { historyTicks, IntentClock, packAxes } from '../shared/inputsWire'
import { RaceTimeline, discontinuity, inwardGuard, stamp } from './multiplayer/timeline'
import { type CarChoice, type Command, type Result, type Lobby, type Snapshot, type State } from '../shared/network'
import type { Notice } from '../shared/host'
import type { Transport, Request } from './multiplayer/transport'
import { SnapshotMeter, type NetHealth } from './multiplayer/diagnostics'
import { loadTimeoutSeconds, networkVersion } from '../shared/network'
import { validFrame, validLobby, validPodium } from './multiplayer/validation'
import { Session } from '../shared/session'
import { Run } from '../shared/race'
import { duelFirstLeader } from '../shared/duel'
import { angle, clamp, mix } from '../shared/roads'
import { type Car, type Input, idle, rotation, step } from '../shared/physics'
import { bodyDatum } from '../shared/vehicle/landing'
import { hullSize } from '../shared/vehicle/hull'
import { replicaAttitude } from './multiplayer/replicaAttitude'

export interface Callbacks {
  grid: (roomId: string, l: Lobby, self: string) => void
  start: (s: Session) => void
  finish: (rows: Result[], self: string) => void
  disconnected: (reason?: string) => void
}
const rotateSeat = <T>(a: T[], seat: number) => a.unshift(a.splice(seat, 1)[0])
const serverChangeMs = 20
const extraSendMs = 65
// speed is signed along the snapshot car, not along its interpolated pose.
// Recover the matching lateral component without changing the wire format.
const lateralSpeed = (d: State) => d.vx * Math.cos(d.yaw) - d.vz * Math.sin(d.yaw)
const footprint = (c: Car, x = c.x, z = c.z, yaw = c.yaw) => {
  const { width, front, rear } = hullSize(c.spec.shape)
  const offset = (front - rear) * 0.5
  return {x:x + offset * Math.sin(yaw), z:z + offset * Math.cos(yaw), yaw, hx:width, hz:(front + rear) * 0.5}
}
function damage(c: Car, d: State) {
  if (d.wear) for (let i = 0; i < 4; ++i) c.build.wear[i] = d.wear[i]
  if (d.hitSerial === undefined) {
    c.impact = Math.max(c.impact, d.impact ?? 0)
    return
  }
  // Replay a missed visual cue once, including after a lost impact packet.
  // Never feed this peak back into a force or accumulate a second repair bill.
  if (d.hitSerial > c.hitSerial) c.impact = Math.max(c.impact, d.hitPeak ?? 0, d.impact ?? 0)
  c.hitSerial = d.hitSerial
  c.hitPeak = d.hitPeak ?? 0
}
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
  private sampleTick = 0
  private sentAxes = -1
  private earlyAt = -Infinity
  private edgeAt = -Infinity
  private samples: number[] = []
  private finished = false
  private race?: number
  private lastRace = -1
  private readonly handshake = new AbortController()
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
  private travelX: number[] = []
  private travelZ: number[] = []
  private applied = new Map<string, State>()
  private rttReady = false
  // WSS is reliable and ordered. Avoid adding a whole RTT spike back to
  // our position when the jitter buffer already accounts for late packets.
  private get serverLead() {
    return Math.min(0.05, this.ping * 0.00045)
  }
  private steerAt = -Infinity
  private steerSign = 0
  private contactAt = -Infinity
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
    const transport = await open({ ...request, signal: this.handshake.signal }, this)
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
  setEditing(enabled: boolean) {
    if (!this.s && !this.closed) this.connection?.setEditing(enabled)
  }
  setCommonCar(enabled: boolean) {
    if (!this.s && !this.closed) this.connection?.setCommonCar(enabled)
  }
  setStockOnly(enabled: boolean) {
    if (!this.s && !this.closed) this.connection?.setStockOnly(enabled)
  }
  setDry(enabled: boolean) {
    if (!this.s && !this.closed) this.connection?.setDry(enabled)
  }
  setPolice(enabled: boolean) {
    if (!this.s && !this.closed) this.connection?.setPolice(enabled)
  }
  setBots(count: number) {
    if (!this.s && !this.closed) this.connection?.setBots(count)
  }
  setLaps(laps: number) {
    if (!this.s && !this.closed) this.connection?.setLaps(laps)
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
    this.steerAt = this.contactAt = -Infinity
    this.steerSign = 0
    this.seq = this.last = this.ping = this.received = 0
    this.sampleTick = this.samples.length = 0
    this.sentAxes = -1
    this.earlyAt = this.edgeAt = -Infinity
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
    this.samples.length = 0
    this.edgeAt = -Infinity
    this.sentAxes = -1
    this.timeline.clear()
    this.applied.clear()
    this.rttReady = false
    this.steerAt = this.contactAt = -Infinity
    this.steerSign = 0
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
      this.disconnected('В этой комнате другая версия игровой симуляции. Всем участникам нужно обновить игру.')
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
      this.timeline.setOrderedDelivery(!this.direct)
      this.order = l.racers.map((d) => d.id)
      const i = this.order.indexOf(self)
      const s = (this.s = Session.grid(l.event, l.racers, false, l.police ? true : undefined, false, !!l.commonCar, duelFirstLeader(l.race), l.laps, !!l.dry, !!l.stockOnly))
      s.duelSeat=i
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
      if (!this.s || this.finished || (this.race !== undefined && f.race !== this.race) || !validFrame(f, this.order, this.s.run!.gates.length, this.trafficModels, this.policeModels, this.s.raceScenery?.objects.length ?? 0) || f.clock < this.s.time) return
      if(!!this.s.duel!==!!f.duel || (this.s.duel&&(!f.duel||!this.s.duel.accepts(f.duel))))return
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
      const swap=!!f.duel&&f.duel.phase>this.s.duel!.phase
      if(swap){
        this.timeline.clear();this.applied.clear();this.previous=this.latest=undefined
        this.samples.length=0;this.pending=false;this.last=0
        this.s.runs=this.s.runs.map(r=>new Run(r.event,false,true))
        this.s.raceScenery?.reset(f.clock);this.s.racePolice?.stop(f.clock)
        for(let i=0;i<this.order.length;i++){
          const d=f.states.find(a=>a.id===this.order[i])!,c=this.s.cars[i]
          c.body.setEnabled(!d.failed);c.reset(d);c.y=d.y;replicaAttitude(c,d.pitch,d.roll)
          c.body.setTranslation({x:d.x,y:d.y+bodyDatum,z:d.z},true);c.body.setRotation(rotation(d.yaw),true)
          if(i){c.body.setNextKinematicTranslation({x:d.x,y:d.y+bodyDatum,z:d.z});c.body.setNextKinematicRotation(rotation(d.yaw))}
          c.nitroCharge=d.nitroCharge;c.nitroDelay=d.nitroDelay;c.nitroLevel=d.nitroLevel;damage(c,d)
        }
      }
      if (!this.timeline.push(f, now)) return
      if(f.duel)this.s.duel!.receive(f.duel)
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
        } else damage(this.s.cars[i], a)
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
    const gap = this.previous ? stamp(this.latest!) - stamp(this.previous) : 0
    const cut = !former || discontinuity(former, d, gap) || (d.done && !former.done)
    const confirmed = d.hitSerial !== undefined && d.hitSerial > c.hitSerial
    c.nitroCharge = d.nitroCharge
    c.nitroDelay = d.nitroDelay
    if (cut || d.done) {
      if (cut) c.reset(d)
      this.steerAt = -Infinity
      c.yaw = d.yaw
      c.body.setRotation(rotation(c.yaw), true)
      c.x = d.x
      c.y = d.y
      c.z = d.z
      replicaAttitude(c, d.pitch, d.roll)
      c.body.setTranslation({ x: d.x, y: d.y + bodyDatum, z: d.z }, true)
      c.body.setLinvel({ x: d.vx, y: d.vy ?? 0, z: d.vz }, true)
      c.body.setAngvel({ x: 0, y: d.yawRate ?? 0, z: 0 }, true)
      c.speed = d.speed
      c.lateral = lateralSpeed(d)
      c.gear = d.gear
      c.rpm = d.rpm
      c.freeRoll(0)
    } else if (
      !d.done &&
      (confirmed || (d.hitSerial === undefined &&
        (Math.hypot(d.vx - former.vx, d.vz - former.vz) > Math.max(2.2, gap * 45) ||
          (d.impact ?? 0) > (former.impact ?? 0) + 0.12)))
    ) {
      // This impulse already happened in the host world. Adopt its result
      // once, not velocity + an extra collision against a lagging replica.
      this.contactAt = this.received
      c.body.setLinvel({ x: d.vx, y: d.vy ?? c.body.linvel().y, z: d.vz }, true)
      if (d.yawRate !== undefined) c.body.setAngvel({ x: 0, y: d.yawRate, z: 0 }, true)
      c.speed = d.vx * Math.sin(c.yaw) + d.vz * Math.cos(c.yaw)
      c.lateral = d.vx * Math.cos(c.yaw) - d.vz * Math.sin(c.yaw)
    }
    c.nitroLevel = d.nitroLevel
    damage(c, d)
  }
  // Continuous fixed-step correction, not a visible displacement on each
  // delivery. Do not chase an obsolete host pose during a network stall.
  private correct(d: State, age: number, now: number, startX: number, startZ: number) {
    const c = this.s!.player,
      v = c.body.linvel(),
      w = c.body.angvel()
    const projection = this.timeline.predictionAge(this.received + age * 1000, age)
    // A slow render frame replays several 10 ms samples. The newest
    // snapshot can be in the *future* of the first few. Match those steps
    // to their own recorded poses instead of correcting towards the tail
    // repeatedly. Never rewind across an impact or a tow.
    const horizon = projection + (this.localAuthority ? 0 : this.direct ? this.ping * 0.00045 : this.serverLead)
    const lead = clamp(horizon, 0, this.direct ? 0.13 : 0.18)
    const prior = horizon < 0
      ? this.timeline.sample(d.id, 0, stamp(this.latest!) + horizon)
      : undefined
    if (prior && (prior.source.tow !== d.tow || prior.source.hitSerial !== d.hitSerial)) return
    const dx = (prior?.x ?? d.x + d.vx * lead) - c.x,
      dz = (prior?.z ?? d.z + d.vz * lead) - c.z
    // A frame whose echo predates turn-in cannot know about this correction.
    // Keep local lateral/yaw response until that command has reached the host
    // and had time to move the tyres. Position still converges every tick.
    const live = this.direct ? +(age <= 0.2) : clamp((0.2 - Math.max(age, projection)) / 0.09)
    const window = clamp(40 + this.ping * 1.6, 65, 320)
    const trust = live * (now - this.contactAt < 240 ? 1 : clamp((now - this.steerAt - window) / 90))
    const k = live * Math.min(0.075, 0.15 / Math.max(0.001, Math.hypot(dx, dz)))
    const start = c.body.translation()
    let x = c.x + dx * k,
      z = c.z + dz * k
    let yaw = c.yaw + angle((prior?.yaw ?? d.yaw + (d.yawRate ?? 0) * lead) - c.yaw) * 0.085 * trust
    let y = c.y + clamp(((prior?.y ?? d.y + (d.vy ?? 0) * lead) - c.y) * 0.085, -0.035, 0.035) * live + bodyDatum
    // Guard the combined displacement, including stale pre-contact corrections.
    // Keep this visual constraint alive over a short blackout, without adding
    // an impulse to either body or trapping a driver against a dead connection.
    if (age < 0.65) for (let i = 1; i < this.s!.cars.length; i++) {
      const other = this.s!.cars[i]
      if (!other.body.isEnabled() || Math.abs(other.y - c.y) > 1.8 || Math.hypot(other.x-x,other.z-z)>6) continue
      const guard = inwardGuard(footprint(c,x,z,yaw), footprint(other), x-startX-(this.travelX[i] ?? 0), z-startZ-(this.travelZ[i] ?? 0))
      if (guard) { x += guard.x; z += guard.z }
    }
    if (!live && x===c.x && z===c.z) return
    const hull = c.body.collider(0)
    // Rapier already solved this step; correcting towards stale pre-impact motion
    // must not push the accepted hull further through the city wall. Compare against
    // its *existing* contact so a real separating host correction remains possible.
    const oldPos = hull.translation(), oldRot = hull.rotation()
    const delta = rotation(yaw - c.yaw)
    const to = { x: oldPos.x + x - start.x, y: oldPos.y + y - start.y, z: oldPos.z + z - start.z },
      rot = {
        x: delta.w * oldRot.x + delta.y * oldRot.z,
        y: delta.w * oldRot.y + delta.y * oldRot.w,
        z: delta.w * oldRot.z - delta.y * oldRot.x,
        w: delta.w * oldRot.w - delta.y * oldRot.y,
      }
    const wall = c.world.intersectionWithShape(to, rot, hull.shape, R.QueryFilterFlags.ONLY_FIXED)
    if (wall) {
      const depth = wall.contactShape(hull.shape, to, rot, 0)?.distance ?? 0
      const old =
        wall.contactShape(hull.shape, oldPos, oldRot, 0)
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
    let vx = mix(v.x, d.vx, 0.065 * trust),
      vz = mix(v.z, d.vz, 0.065 * trust)
    if (c.wallRubbing) {
      // A stale, pre-impact snapshot may be faster than the locally resolved
      // contact. Keep direction reconciliation but never replenish speed
      // dissipated by the current wall tick. Normal host correction resumes
      // as soon as the hull is clear (and a slower host can still correct us).
      const scale = Math.min(1, Math.hypot(v.x, v.z) / Math.max(0.001, Math.hypot(vx, vz)))
      vx *= scale
      vz *= scale
    }
    c.body.setLinvel({ x: vx, y: d.vy === undefined ? v.y : mix(v.y, d.vy, 0.07 * live), z: vz }, true)
    if (d.yawRate !== undefined) c.body.setAngvel({ x: w.x, y: mix(w.y, d.yawRate, 0.12 * trust), z: w.z }, true)
    c.acceptSupport()
    c.speed = vx * Math.sin(c.yaw) + vz * Math.cos(c.yaw)
    c.lateral = vx * Math.cos(c.yaw) - vz * Math.sin(c.yaw)
  }
  private recordAxes(axes: number) {
    this.sampleTick++
    this.samples.push(axes)
    if (this.samples.length > historyTicks) this.samples.shift()
  }
  // A keyboard or touch change can arrive while the next frame is waiting
  // on the GPU. WSS delivers these commands in order. Keep very short taps
  // and rapid reversals on the ordinary fixed-step history path.
  driveEdge(input: Input) {
    const s = this.s
    if (!s || this.direct || this.closed || this.finished || this.loading || this.reconnecting ||
        this.pending || !this.connection || !s.run || s.run.done || s.run.failed || s.run.drag) return
    const now = this.now(), axes = packAxes(input)
    if (axes === this.sentAxes || now - this.edgeAt < serverChangeMs ||
        (now - this.last < serverChangeMs && now - this.earlyAt < extraSendMs)) return
    this.intent.observe(input)
    // Keep any as-yet unwritten tap in the same bounded history. The WSS
    // transport trims it against the last command actually put on the wire.
    this.recordAxes(axes)
    if (now - this.last < serverChangeMs) this.earlyAt = now
    this.last = this.edgeAt = now
    this.sentAxes = axes
    this.connection.drive({
      ...input, race: this.race, ...(s.duel ? { leg: s.duel.phase } : {}),
      sampleTick: this.sampleTick, samples: this.samples.slice(),
      turnEpoch: this.intent.epoch, seq: ++this.seq, sent: now,
    })
  }
  neutral() {
    this.edgeAt = -Infinity
    this.sentAxes = -1
    this.pending = false
    this.samples.length = 0
    if (this.closed || this.finished || this.reconnecting || !this.s || this.s.run?.done || this.s.run?.failed) return
    const now = this.now()
    this.intent.observe(idle)
    this.connection?.drive({ ...idle, race:this.race, ...(this.s.duel?{leg:this.s.duel.phase}:{}), turnEpoch: this.intent.epoch, seq: ++this.seq, sent: now })
    this.last = now
  }
  predict(input: Input, frameTail = true, tickTime?: number) {
    if (!this.s || this.finished || this.reconnecting || this.loading) return
    const s = this.s!,
      now = this.now()
    const racing = !s.run!.done && !s.run!.failed
    if (!racing) this.pending = false
    // A catch-up tick can predate the command just sent, or straddle the
    // event and contain a partial axis. Simulate it locally exactly once.
    const publish = racing && (tickTime ?? now) - step * 1000 >= this.edgeAt
    const shift = publish ? this.intent.observe(input) : 0
    if (publish) this.recordAxes(packAxes(input))
    // Publish the last tick of a catch-up batch together with its history.
    // Reliable shift/reset edges are sent immediately in either case.
    // Send changes on the next rendered tick, including releases. Bound a
    // noisy analogue stick below the peer's message budget. Repeat held axes
    // periodically to cover loss without flooding the reliable fallback.
    const axes = this.samples.at(-1) ?? -1
    const interval = this.direct ? (axes !== this.sentAxes ? 16 : 24) : (axes !== this.sentAxes ? serverChangeMs : 30)
    // A turn or release just after a periodic refresh should not wait one
    // more render frame. Limit extra sends to leave headroom for pulses.
    const early = axes !== this.sentAxes && (this.localAuthority || now - this.earlyAt >= extraSendMs)
    if (publish && ((frameTail && (now - this.last >= interval || early)) || this.pending || shift)) {
      const data: Command = {
        ...input,
        sampleTick:this.sampleTick,
        ...(!frameTail || this.samples.some(n=>n!==this.samples[0]) ? { samples:this.samples.slice() } : {}),
        race:this.race,
        ...(s.duel?{leg:s.duel.phase}:{}),
        shift,
        turnEpoch: this.intent.epoch,
        sent: now,
        seq: ++this.seq,
        reset: this.pending,
      }
      this.connection?.drive(data)
      this.pending = false
      // An early reliable edge is extra: it must not suppress this frame's
      // final axes. Its sample tail lets a host combine both before its tick.
      if (frameTail) {
        if (now - this.last < interval) this.earlyAt = now
        this.last = now
        this.sentAxes = axes
      }
    }
    if (!this.latest) return
    // A catch-up frame can contain several distinct 10 ms simulation ticks.
    const sampleTime = tickTime ?? now
    this.timeline.advance(sampleTime)
    if (this.latest.countdown) {
      // Rev prediction only; the authoritative launch RPM is corrected by snapshots.
      if(racing) s.run?.drag?.stage(s.player,input.gas,step)
      return
    }
    const f = this.latest,
      player = s.player
    const sign = Math.abs(input.steer) > 0.02 ? Math.sign(input.steer) : 0
    if ((sign || !this.direct) && sign !== this.steerSign) this.steerAt = now
    this.steerSign = sign
    for (let i = 1; i < this.order.length; i++) {
      const c = s.cars[i],
        id = this.order[i],
        latest = f.states.find((p) => p.id === id)!
      const sample = this.direct
        ? this.timeline.sample(id, this.timeline.proximity(latest, player))
        : this.timeline.sampleOrdered(latest, this.serverLead)
      const cut = latest.done || (latest.tow !== undefined && latest.tow !== sample.source.tow)
      const b = cut ? latest : sample, v = cut ? latest : sample.source, old = this.applied.get(id)
      const towed = old && v !== old && discontinuity(old, v)
      if (towed) c.resetSerial++
      this.applied.set(id, v)
      this.travelX[i] = this.travelZ[i] = 0
      if (old && !towed && !latest.done) {
        // On rebuffer the contact clock can briefly lead the regular one.
        // Bound the rendered displacement, preserving instant real cuts.
        const dx=b.x-c.x, dz=b.z-c.z, k=Math.min(1,1.15/Math.max(.001,Math.hypot(dx,dz)))
        let x=c.x+dx*k, z=c.z+dz*k
        const yaw = c.yaw + angle(b.yaw-c.yaw)*k
        if (Math.abs(player.y-b.y)<1.8 && Math.hypot(player.x-x,player.z-z)<6) {
          // Only relative closing motion can deepen a contact. Blocking
          // absolute travel makes two cars moving in tandem stick.
          const v = player.body.linvel()
          const px = v.x * step, pz = v.z * step
          const guard = inwardGuard(footprint(c,x,z,yaw),footprint(player,player.x+px,player.z+pz,player.yaw),x-c.x-px,z-c.z-pz)
          if(guard) { x+=guard.x; z+=guard.z }
        }
        this.travelX[i] = x - c.x
        this.travelZ[i] = z - c.z
        c.x=x; c.z=z; c.y=mix(c.y,b.y,k); c.yaw=yaw
      } else {
        c.x = b.x
        c.y = b.y
        c.z = b.z
        c.yaw = b.yaw
      }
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
      c.impact = Math.max(0, c.impact - step * 2.6)
      const a = this.previous?.states.find((p) => p.id === id) ?? latest
      const rate =
        latest.yawRate ?? angle(latest.yaw - a.yaw) / Math.max(0.01, stamp(f) - stamp(this.previous ?? f))
      c.freeRoll(c.speed * step, clamp((rate * 2.68) / Math.max(3, Math.abs(c.speed)), -0.55, 0.55))
    }
    for (const [i,d] of (f.traffic ?? []).entries()) {
      const c=s.cars[this.order.length+i]
      const near=this.timeline.proximity(d, player)
      const pose=this.timeline.sampleTraffic(i,near)
      const yawBefore=c.yaw
      Object.assign(c,pose)
      if (d.enabled) followRoad(c, undefined, true)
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
      const near = this.timeline.proximity(d, player)
      const pose = this.timeline.samplePolice(i, near)
      const previousYaw = c.yaw
      Object.assign(c, pose)
      if (d.enabled) followRoad(c, undefined, true)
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
    s.racePolice?.sync(f.clock, f.cordon)
    s.raceScenery?.sync(f.clock, f.debris)
    if (racing) {
      const startX = player.x,
        startZ = player.z
      player.turnSignal?.tick(input)
      const drag = s.run?.drag
      player.before(drag ? drag.control(player, input, step) : input, s.weather.wet, !!drag, s.cars)
      s.world.step()
      const state = f.states.find((d) => d.id === this.order[0])!
      const lastImpact = player.impact
      player.after()
      // Local wall queries are useful for prediction, but wear and one-shot
      // sounds belong to the authority even when a wall was predicted first.
      if (state.hitSerial !== undefined && player.hitSerial !== state.hitSerial) {
        player.impact = Math.max(0,lastImpact-step*2.6)
        damage(player,state)
      }
      const age = (sampleTime - this.received) * 0.001
      this.correct(state, age, now, startX, startZ)
    }
  }
  leave() {
    if (!this.closed) {
      this.closed = true
      this.handshake.abort()
      clearInterval(this.watchdog)
      this.connection?.close()
    }
  }
}
