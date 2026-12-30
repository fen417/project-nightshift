import { raceBuild } from './buildCodec'
import { onlineEvent } from './onlineCourses'
import { MountainMatch, signatureCar } from './streetKings'
import { DuelMatch, duelLeadStart, duelLeg } from './duel'
import { raceClosures, type RouteClosure } from './routeClosures'
import { attachRouteClosures } from './routeClosurePhysics'
import { HumanTurnSignal } from './vehicle/turnSignal'
import { gridLane, strip, dragRpm } from './drag'
import { Car, idle, step, worldForCity, type Assist, type Input } from './physics'
import { angle, clamp, ring, locate, random, type Pose } from './roads'
import { beginnerCompactSlot, Rival, skills } from './rivals'
import { stock, plateText, type Build } from './catalog'
import { eliminationSeconds, Run, districts, rivalCount, standings, type Event } from './race'
import { colors, raceCapacity, type Driver } from './network'
import { closeStreetItems, RaceFurniture } from './raceFurniture'
import { RaceTraffic, publicTrafficPattern } from './raceTraffic'
import { Traffic } from './traffic'
import { Weather } from './weather'
import { Pursuit } from './police/pursuit'
import { HotRun } from './police/hotRun'
import { RacePolice, racePolicePlan, racePoliceEligible } from './police/racePolice'
export const driftFinishSeconds = 20
export interface RaceOptions {
  seed?: number
  difficulty?: number
  solo?: boolean
  finishField?: boolean
  hotRun?: boolean
  racePoliceSeed?: number
}
export class Session {
  rivals: Rival[] = []
  mountain?: MountainMatch
  duel?: DuelMatch
  duelSeat = 0 // Local seat in the unrotated host roster; used only by the HUD.
  private duelWear: number[][] = []
  pursuit?: Pursuit
  hotRun?: HotRun
  racePolice?: RacePolice
  get complete() {
    return this.mountain ? !!this.mountain.finishReason : this.hotRun ? this.hotRun.resolved : !!this.run?.done
  }
  // Stateless so a reconnect, a dropped first-finish packet and WSS/WebRTC
  // use the same race clock. A disconnect/DNF does not cross the finish.
  get driftDeadline(): number | undefined {
    if (this.event?.kind !== 'drift' || this.runs.length < 2) return
    let first = Infinity
    for (const r of this.runs) {
      if (r.done && r.gate === r.gates.length) first = Math.min(first, r.time)
    }
    return Number.isFinite(first) ? first + driftFinishSeconds : undefined
  }
  world = worldForCity()
  private courseBarrier?: ReturnType<typeof attachRouteClosures>
  routeClosures: readonly RouteClosure[] = []
  get routeClosuresActive() {
    return !!this.courseBarrier
  }
  private installCourse(event: Event, localForks: boolean) {
    this.routeClosures = raceClosures(event, localForks)
    if (this.pursuit) closeStreetItems(this.pursuit.objects, this.routeClosures)
    else this.raceScenery = RaceFurniture.for(event, this.runs[0]?.gates ?? [], this.routeClosures)
    this.courseBarrier = attachRouteClosures(this.world, this.routeClosures)
    this.traffic?.setRouteClosures(this.routeClosures)
  }
  private openCourse() {
    if (!this.courseBarrier) return
    this.world.removeCollider(this.courseBarrier, false)
    this.courseBarrier = undefined
    this.traffic?.setRouteClosures([])
    if (this.pursuit) closeStreetItems(this.pursuit.objects, [])
  }
  raceScenery?: RaceFurniture
  traffic?: Traffic
  street?: RaceTraffic
  cars: Car[] = []
  runs: Run[] = []
  weather: Weather
  weatherStart = 0
  distance = 0
  peak = 0
  time = 0
  countdown = 0
  eliminated = 0
  lastElimination = 0
  get player() {
    return this.cars[0]
  }
  get run(): Run | undefined {
    return this.runs[0]
  }
  constructor(
    build: Build,
    mode: Assist,
    weather: number,
    public event?: Event,
    free = false,
    spawn?: Pose,
    readonly options: RaceOptions = {},
  ) {
    this.weather = new Weather(weather)
    const start = event?.start ?? 0
    const drag = event?.kind === 'drag'
    this.cars.push(
      new Car(
        this.world,
        build,
        spawn ?? (event?.route ?? ring).at(start, drag ? strip[gridLane[0]] : 0),
        mode,
        event?.kind === 'drift' ? 'drift' : 'road',
      ),
    )
    this.player.turnSignal = new HumanTurnSignal()
    if (free && !event) {
      this.traffic = new Traffic(this.world, this.player)
      this.cars.push(...this.traffic.drivers.map((a) => a.c))
    }
    if (!event) return
    if (event.crown && event.area === 2 && !options.solo) this.mountain = new MountainMatch()
    this.countdown = 3
    this.runs.push(new Run(event, true))
    const rivals = options.solo ? 0 : rivalCount(event)
    const grid = random(options.seed ?? 0)
    const staggerGrid = !!event.fork?.narrow // Keep partners staggered on narrow approaches to the split.
    for (let i = 0; i < rivals; i++) {
      // Put the faster player's car in the first pair at the narrow port bend.
      const row = staggerGrid ? [6, -5, -11][i] : 6 + i * 5
      const stagger = options.seed ? (grid() - 0.5) * 0.8 : 0
      const b = event.crown && !i ? signatureCar(event.area) : stock(
        beginnerCompactSlot(this.player, event, options.difficulty ?? 1, i) ??
          (drag && (i === 0 || this.player.spec.hp < 205)
            ? build.id
            : i === 0
              ? districts[event.area].car
              : i === 1
                ? event.area
                : Math.min(5, event.area + 1)),
      )
      if (!drag && event.kind !== 'duel' && event.area >= 2) {
        b.mods.brakes = 1
        if (i > 0) b.mods.engine = event.area - 1
      }
      if (!event.crown && !i && !drag && b.id === districts[event.area].car) signatureCar(event.area,b)
      else if (!event.crown || i) {
        b.paint = ['#ff831d', '#257aff', '#ee2452'][i]
        b.wing = i === 1 ? 2 : i === 2 ? 0 : 1
      }
      this.cars.push(
        new Car(
          this.world,
          b,
          (event.route ?? ring).at(
            drag ? start : start + (this.mountain?.leadStart ?? (row + stagger)),
            drag ? strip[gridLane[i + 1]] : [-4.8, 4.6, -2.2][i],
          ),
          'Balanced',
          event.kind === 'drift' ? 'drift' : 'road',
        ),
      )
      const run = new Run(event, i === event.fork?.driver)
      run.alternate = !!run.fork
      this.runs.push(run)
      if (!drag) this.rivals.push(new Rival(this.cars[i + 1], run, i, options.difficulty ?? 1))
    }
    if (options.hotRun && !options.solo) this.hotRun = HotRun.for(event)
    if (this.hotRun) {
      this.traffic = new Traffic(this.world, this.player, true)
      this.pursuit = new Pursuit(this.player, this.traffic, 0, this.cars.slice(1))
      this.cars.push(...this.traffic.drivers.map((d) => d.c), ...this.pursuit.cars)
    } else if (event.traffic && !options.solo) {
      this.street = new RaceTraffic(
        this.world,
        event.route ?? ring,
        start,
        event.length,
        options.seed ?? 0,
        event.traffic,
      )
      this.cars.push(...this.street.cars)
    }
    if (!this.hotRun && !options.solo && options.racePoliceSeed !== undefined)
      this.addRacePolice(options.racePoliceSeed)
    this.runs[0].careerRivals = this.runs.length - 1
    this.installCourse(event, true)
    this.runs.forEach((r, i) => {
      if (r.drag) r.drag.lane = gridLane[i]
      r.position = staggerGrid && rivals ? [2, 1, 3, 4][i] : this.runs.length - i
    })
  }
  private networkBots = new Map<number, Rival>()
  private networkDragBots = new Set<number>()
  private driftPulls = new Map<number,{end:number;sign:number}>()
  private botDrive(i:number, run:Run) {
    const c=this.cars[i]
    if (run.drag && this.networkDragBots.has(i)) return run.drag.drive(c,run.progress,this.time,i,0.98-(i%3)*0.025,
       lane=>this.runs.some((r,j)=>j!==i&&!r.done&&r.drag?.lane===lane&&Math.abs(r.progress-run.progress)<8))
    const bot=this.networkBots.get(i)
    if(!bot)return
    const input=bot.drive(this.cars,this.weather.wet)
    // Drift bots use the same throttle/handbrake and countersteering as a
    // human. Ask for a slide into a real bend, then follow the direction of
    // travel rather than steering the already angled nose into the wall.
    if (run.drift) {
      const path = run.route.nearest(c)
      const bend = angle(run.route.at(path.s + 24).yaw - run.route.at(path.s - 5).yaw)
      const heading = angle(c.yaw - run.route.at(path.s).yaw)
      const beta = Math.atan2(c.lateral, Math.max(0.01, c.speed))
      const slip = Math.abs(beta) * 180 / Math.PI
      const direction = Math.sign(bend)
      const safe = c.gear > 0 && !c.impact && path.d < 3.3 &&
        Math.abs(angle(heading + beta)) < 0.38 && bot.state !== 'recover'
      const pull = this.driftPulls.get(i) ?? { end: 0, sign: 0 }
      this.driftPulls.set(i, pull)
      if (safe && run.time > pull.end + 1.3 && Math.abs(bend) > 0.16 &&
          direction * input.steer > 0.09 && c.speed > 12 && c.speed < 29 && slip < 5 && input.brake < 0.24) {
        pull.sign = direction
        pull.end = run.time + 0.23
      }
      if (run.time < pull.end) {
        if (!safe || slip >= 14 || c.speed < 10 || pull.sign * input.steer < -0.12) pull.end = run.time
        else {
          input.hand = true
          input.steer = pull.sign * clamp(Math.abs(input.steer) * 1.35, 0.67, 1)
          input.gas = Math.max(0.42, input.gas)
          input.brake = 0
        }
      }
      if (slip > 6 && !input.hand) {
        if (safe && Math.abs(bend) > 0.08 && direction * beta < 0 && c.speed < 30 && input.brake < 0.3) {
          input.steer = clamp(input.steer - beta * 0.78, -1, 1)
          input.gas = Math.max(input.gas, clamp((30 - c.speed) / 8, 0.28, 0.72))
        } else {
          input.gas = 0
        }
      }
      input.nitro = false
    }
    return input
  }
  static grid(id: number, drivers: Driver[], authority = false, policeSeed?: number | true, forcePolice = false, commonCar = false, firstLeader = 0, laps?: number, dry = false, stockOnly = false) {
    const authored = onlineEvent(id, laps)
    const event = authored?.kind === 'duel' ? duelLeg(authored) : authored
    if (!event || !drivers.length || drivers.length > raceCapacity(id)) throw Error('Invalid racing grid')
    const entrantBuild = (d: Driver, i: number) => {
      if (stockOnly) return stock(d.model)
      const custom = raceBuild(d.build, d.model)
      if (custom && !d.bot) return custom
      const b = stock(d.model)
      if (!commonCar) b.paint = colors[i]
      b.plate = plateText(commonCar ? undefined : d.plate)
      return b
    }
    const s = new Session(entrantBuild(drivers[0], 0), 'Balanced', dry ? 0 : 2)
    s.event = event
    s.player.discipline = event.kind === 'drift' ? 'drift' : 'road'
    s.countdown = 4
    drivers.forEach((d, i) => {
      const route = event.route ?? ring
      const front = route.loop ? event.start : Math.max(event.start, 6 * Math.floor((drivers.length - 1) / 2))
      const p = event.kind === 'drag' ? route.at(event.start, strip[gridLane[i]]) : route.at(front - 6 * Math.floor(i / 2), i % 2 ? 2.63 : -2.63)
      const b = entrantBuild(d, i)
      if (!i) {
        s.player.reset(p)
        s.player.build.paint = b.paint
        s.player.build.plate = b.plate
      } else {
        const car = new Car(s.world, b, p, 'Balanced', s.player.discipline)
        if (!d.bot) car.turnSignal = new HumanTurnSignal()
        s.cars.push(car)
      }
      const r = new Run(event, false, true)
      if(r.drag) r.drag.lane=gridLane[i]
      if (authority && d.bot && r.drag) s.networkDragBots.add(i)
      else if (authority && d.bot) {
        // Rival has three calibrated racing-line personalities. Run it on the
        // host's 100 Hz clock, never in a replica or with an out-of-range style.
        s.networkBots.set(i, new Rival(s.cars[i], r, s.networkBots.size % 3, 'network'))
      }
      r.position = i + 1
      s.runs.push(r)
    })
    if (event.kind === 'duel' && drivers.length === 2) {
      s.duel = new DuelMatch(event.length, firstLeader)
      s.duelWear = s.cars.slice(0,2).map(c=>[...c.build.wear])
      s.stageDuel()
    }
    const ambient = publicTrafficPattern(id)
    if (ambient) {
      // Start roster and all body models are deterministic before the first
      // loading acknowledgement. Only RaceHost ticks them in live online play.
      s.street = new RaceTraffic(s.world, event.route ?? ring, event.start,
        event.length, 0, ambient.pattern, { lane: ambient.lane, grid: s.cars })
      s.cars.push(...s.street.cars)
    }
    if (policeSeed !== undefined) s.addRacePolice(policeSeed, forcePolice, true)
    s.installCourse(event, false)
    return s
  }
  private stageDuel() {
    const match=this.duel!, event=this.event!
    this.countdown=4
    for(let i=0;i<2;i++){
      const c=this.cars[i], lead=i===match.leader, r=new Run(event,false,true)
      r.progress=lead?duelLeadStart:0
      r.position=lead?1:2
      this.runs[i]=r
      c.body.setEnabled(true)
      // Offset lanes permit a physical overtake even against a stopped leader.
      c.reset(r.route.at(event.start+r.progress,lead?-2.6:2.6))
      c.build.wear.splice(0,4,...this.duelWear[i])
      c.nitroCharge=1; c.nitroDelay=c.nitroLevel=0
      if(this.networkBots.has(i))this.networkBots.set(i,new Rival(c,r,0,'network'))
    }
    this.racePolice?.restart(this.time)
    this.raceScenery?.reset(this.time)
  }
  private finishDuel() {
    const match=this.duel!
    this.runs.forEach((r,i)=>{r.done=true;r.position=match.frame.winner===-1||match.frame.winner===i?1:2;r.time=this.time})
    this.racePolice?.stop(this.time)
    this.openCourse()
  }
  private addRacePolice(seed: number | true, forced = false, online = false) {
    if (!this.event || !racePoliceEligible(this.event, online)) return
    const plan = seed === true ? undefined : racePolicePlan(this.event, seed, forced, online)
    if (seed !== true && !plan) return
    this.racePolice = new RacePolice(this.player, this.event, plan)
    this.cars.push(...this.racePolice.cars)
  }
  reset(i = 0) {
    const c = this.cars[i]
    const run = this.runs[i]
    if (run?.done || this.countdown > 0 || (!i && this.hotRun && this.hotRun.phase !== 'grid')) return
    c.reset(run?.respawn ?? locate(c))
    run?.recover()
  }
  private measure() {
    const c = this.player
    this.distance += c.groundSpeed * step
    this.peak = Math.max(this.peak, c.groundSpeed * 3.6)
  }
  tick(input: Input, network?: Input[]) {
    if(network && this.duel){
      if(this.duel.finished)return
      if(this.duel.forfeit(this.runs.map(r=>r.failed))){this.finishDuel();return}
    }
    if (!network && this.complete && (!this.options.finishField || this.hotRun || this.mountain)) {
      this.racePolice?.stop(this.time)
      return
    }
    if (this.countdown > 0) {
      if (this.run?.drag)
        for (const [i, r] of this.runs.entries()) {
          const car = this.cars[i]
          r.drag!.lights = (network ? 4 : 3) - Math.ceil(this.countdown)
          if (r.done) continue
          const gas = network
            ? this.networkDragBots.has(i) ? +(dragRpm(car) < 4300 + i * 250) : (network[i]?.gas ?? 0)
            : i === 0 ? input.gas : +(dragRpm(car) < 3550 + i * 605)
          r.drag!.stage(car, gas, step)
        }
      this.countdown = Math.max(0, Math.round(this.countdown / step) - 1) * step
      return
    }
    this.time = (Math.round(this.time / step) + 1) * step
    this.weather.update(this.weatherStart + this.time, step)
    const police = this.hotRun?.phase === 'grid' ? undefined : this.pursuit
    police?.before(this.weather.wet)
    this.racePolice?.before(this.time, this.weather.wet, this.runs, this.cars)
    if (this.traffic) {
      const movers = this.cars.slice(0, this.runs.length || 1)
      for (const u of police?.units ?? []) if (u.duty !== 'reserve' && u.duty !== 'patrol') movers.push(u.car)
      this.traffic.tick(this.time, step, this.player, this.weather.wet, movers)
    }
    this.street?.tick(this.cars, this.weather.wet)
    // Only racers (or the free-drive player) use the dynamic controller.
    // Traffic and pursuit bodies have their own controllers in this same world.
    const drivers = this.runs.length || 1
    for (let i = 0; i < drivers; i++) {
      const car = this.cars[i]
      if (!car.body.isEnabled()) continue
      const run = this.runs[i]
      const control = network
        ? run.done
          ? idle
          : (this.botDrive(i, run) ?? network[i] ?? idle)
        : i === 0
          ? input
          : run.done
            ? idle
            : run.drag
              ? run.drag.drive(
                  car,
                  run.progress,
                  this.time,
                  i - 1,
                  (skills[this.options.difficulty ?? 1] ?? skills[1]).drag - (i - 1) * 0.043,
                  (lane) =>
                    this.runs.some(
                      (other, j) =>
                        j !== i &&
                        !other.done &&
                        other.drag?.lane === lane &&
                        Math.abs(other.progress - run.progress) < 8,
                    ),
                )
              : this.rivals[i - 1].drive(this.cars, this.weather.wet)
      car.turnSignal?.tick(control) // Read the driver, not drag lane-keeping corrections.
      const drag = run?.done ? undefined : run?.drag
      car.before(drag ? drag.control(car, control, step) : control, this.weather.wet, !!drag, this.cars)
    }
    this.world.step()
    this.traffic?.after()
    this.street?.after()
    for (let i = 0; i < drivers; i++) {
      const c = this.cars[i]
      if (!c.body.isEnabled()) continue
      c.after()
      this.runs[i]?.tick(c, step)
      if ((network || i) && this.runs[i]?.drag?.failure) c.body.setEnabled(false)
    }
    if (network && this.event?.kind === 'drift') {
      const until = this.driftDeadline
      if (until !== undefined && this.time + 1e-9 >= until) {
        // Run.tick has just counted the last eligible fixed tick. Classify
        // live competitors on points, without fabricating a finish crossing.
        for (const r of this.runs) if (!r.done) r.done = true
      }
    }
    police?.after(this.time)
    this.racePolice?.after(this.time, this.cars, drivers)
    this.raceScenery?.after(this.time, this.cars)
    if ((!network && !this.options.finishField && this.run?.done) || this.runs.every((r) => r.done))
      this.racePolice?.stop(this.time)
    this.measure()
    if (!this.run) return
    // The race classification is fixed at the finish tick. Police and traffic
    // continue in the same world, including the player's existing momentum.
    if (this.hotRun?.postFinish) {
      this.hotRun.advance(this.run, this.pursuit!, this.player, this.time)
      return
    }
    const order = [...this.runs].sort(standings)
    order.forEach((r, i) => (r.position = i + 1))
    if(network && this.duel){
      const action=this.duel.advance(this.runs,this.time,step)
      if(action==='swap'){this.stageDuel();return}
      if(action==='finish'){this.finishDuel();return}
    }
    const match = this.mountain
    if (match && !network) {
      const lead = match.phase === 1 ? this.runs[1] : this.runs[0], trail = match.phase === 1 ? this.runs[0] : this.runs[1]
      const end = lead.event.length
      const result = match.update(lead.progress, trail.progress, end, step, lead.done)
      if (result && match.phase === 1 && result !== 'lost') {
        match.firstSplits = this.run.splits.slice()
        match.swap(this.time)
        for (const [i,car] of this.cars.entries()) {
          const old = this.runs[i], fresh = new Run(old.event, !i)
          fresh.careerRivals = old.careerRivals
          this.runs[i] = fresh
          car.reset(fresh.route.at(old.event.start + (i ? 0 : match.leadStart), i ? -2.6 : 2.6))
          fresh.position = i + 1
          if (i) this.rivals[i-1] = new Rival(car, fresh, i-1, this.options.difficulty ?? 1)
        }
        this.countdown=3
        return
      }
      if (result) {
        const won = match.phase === 2 && (result === 'lost' || match.earned <= match.bank)
        match.finishReason = result === 'lost' ? (won ? 'Ида потеряла контакт' : 'Потерян контакт с Идой')
          : won ? 'Сохранил запас первого спуска' : 'Ида набрала больше очков преследования'
        this.runs.forEach((r,i) => { r.done=true; r.position=(won === !i) ? 1 : 2 })
        this.run.failed = !won; this.run.time=this.time
      }
    }
    this.hotRun?.advance(this.run, this.pursuit!, this.player, this.time)
    // During a network or finish-field race, a classified driver can spectate
    // remaining racers; do not open their junctions. The hot contract instead
    // turns this very world into an open-city escape on the finish tick.
    if (
      this.hotRun?.postFinish ||
      (!network && !this.options.finishField && this.complete) ||
      this.runs.every((r) => r.done)
    )
      this.openCourse()
    if (
      this.run.event.kind === 'knockout' &&
      this.eliminated < order.length - 1 &&
      this.time - this.lastElimination >= eliminationSeconds
    ) {
      const last = network ? order.filter(r=>!r.done).at(-1) : order[order.length - 1 - this.eliminated]
      if (!last || last.done || (network && order.filter(r=>!r.done).length<=1)) return
      this.eliminated++
      this.lastElimination = this.time
      last.failed = last.done = true
      const out = this.runs.indexOf(last)
      if (network || out > 0) this.cars[out].body.setEnabled(false)
      if (network) [...this.runs].sort(standings).forEach((r,i)=>r.position=i+1)
      if ((!network && !this.options.finishField && this.run.done) || this.runs.every((r) => r.done))
        this.racePolice?.stop(this.time)
    }
  }
  private disposed = false
  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.world.free()
  }
}
