import type { StreetAccent } from './rendering/cityStage'
import { settings } from './settings'
import { shiftWindow, remaining, convoy, dragRpm, type Closure } from '../shared/drag'
import type { RaceFurniture } from '../shared/raceFurniture'
import type { Pursuit } from '../shared/police/pursuit'
import type { RacePolice } from '../shared/police/racePolice'
import { PoliceAudio } from './audio/police'
import type { Car } from '../shared/physics'
import type { Run } from '../shared/race'
import type { Weather } from '../shared/weather'
import type { WiperMotor } from './rendering/wiperMotor'
import { Mixer } from './audio/mixer'
import { ImpactAudio } from './audio/impacts'
import { Motor } from './audio/engine'
import { CityAudio } from './audio/city'
import { Score } from './audio/score'
import { Playlist } from './audio/playlist'

export interface SoundFrame {
  run?: Run
  pursuit?: Pursuit
  scenery?: RaceFurniture
  racePolice?: RacePolice
  streetAccent?: StreetAccent
  wiper?: WiperMotor
  clock?: number
  reverse?: number
  hand?: boolean
}

export class Sound extends Mixer {
  private shiftCue = 0
  private warned?: Closure
  private response?: PoliceAudio
  readonly impacts = new ImpactAudio(this)
  readonly motor = new Motor(this)
  readonly city = new CityAudio(this)
  readonly score = new Score(this)
  readonly playlist: Playlist
  constructor(announce: (title: string) => void = () => {}) {
    super()
    this.playlist = new Playlist(this, announce)
  }
  readonly wind = this.city.wind
  readonly rain = this.city.rain
  readonly rubber = this.motor.rubber
  readonly engine = this.motor.engine
  readonly voices = [this.motor.exhaust, this.motor.intake, this.motor.gearbox]
  readonly passer = this.city.cars[0].engine
  readonly pan = this.city.cars[0].source
  readonly reflections = this.motor.reflections
  readonly returnGain = this.motor.returnGain
  readonly texture = this.motor.texture
  readonly street = this.city.street
  readonly turbo = this.motor.turbo
  readonly traffic = this.city.traffic
  get impact() {
    return this.motor.impact
  }
  get lastGear() {
    return this.motor.lastGear
  }
  get beat() {
    return this.score.beat
  }
  lastCue = -1
  private disposing = false
  private logAudio = (error: unknown) => {
    if (!this.disposing && this.ctx.state !== 'closed') console.warn(error)
  }
  resume() {
    if (!this.disposing && this.ctx.state !== 'closed') this.ctx.resume().catch(this.logAudio)
  }
  silence() {
    this.playlist.pause()
    if (!this.disposing && this.ctx.state !== 'closed') this.ctx.suspend().catch(this.logAudio)
  }
  cue(f = 660, level = 0.14, life = 0.125, end = f * 0.66, type: OscillatorType = 'sine', vol = 1) {
    this.note(this.buses.ui, this.ctx.currentTime, f, level * vol, life, end, type, 0.004, 0.18)
  }
  private meetAccent(a: StreetAccent, cabin: boolean, finish = false) {
    // A handful of explicitly triggered handclaps, a departing spectator's
    // whistle and phone shutters. No decoded files or continuously running
    // noise loops. Quiet beneath the revs, and attenuated from inside the car.
    if (!settings.world || !a.strength || a.mood === 'talk' || a.mood === 'watch') return
    const t=this.ctx.currentTime
    const level=a.strength*(cabin?.48:1)*(finish?settings.world:1)
    const bus=finish ? this.mix : this.buses.world // the engine/world bus fades out on the finish card
    if(a.mood==='film'){
      this.hit(bus,t,3300,.017*level,.045,1.4)
      this.hit(bus,t+.054,2100,.012*level,.033,1.3)
    }else if(a.mood==='scatter'){
      this.note(bus,t,910,.029*level,.21,1270,'sine',.035)
    }else{
      for(let i=0;i<(a.mood==='win'?9:4);i++)
        this.hit(bus,t+i*.094+(i%3)*.019,1260+(i%4)*540,.078*level,.078+(i%2)*.024,.74)
      if(a.mood==='win'||a.mood==='launch')this.note(bus,t+.22,1080,.024*level,.28,1490,'sine',.055)
    }
  }
  finishCue(win: boolean, audience = false) {
    const t = this.ctx.currentTime,
      ui = this.buses.ui
    this.playlist.pause()
    this.clear()
    for (const bus of [this.buses.engine, this.buses.world, this.buses.music]) {
      bus.gain.cancelScheduledValues(t)
      bus.gain.setTargetAtTime(0, t, 0.056)
    }
    this.hit(ui, t, 4100, 0.21, 0.08, 1.2)
    this.hit(ui, t + 0.038, 1450, 0.14, 0.37, 0.67)
    this.note(ui, t, 142, 0.34, 0.55, 38, 'sine', 0.005, 0.075)
    if (audience) this.meetAccent({mood:win?'win':'finish',strength:.88},false,true)
    if (win) {
      this.note(ui, t + 0.084, 330, 0.126, 0.69, 330, 'triangle', 0.019)
      this.note(ui, t + 0.16, 494, 0.126, 0.8, 494, 'sine', 0.014)
      this.note(ui, t + 0.21, 659, 0.095, 1.04, 659, 'sine', 0.021)
    }
  }
  message() {
    const t = this.ctx.currentTime
    this.note(this.buses.ui, t, 987.77, 0.147, 0.198, 988, 'sine', 0.008)
    this.note(this.buses.ui, t + 0.102, 1318.51, 0.123, 0.359, 1318, 'sine', 0.009)
  }
  start() {
    this.clear()
    this.response?.reset()
    this.playlist.resetPursuit()
    this.levels(true)
    this.lastCue = -1
    this.warned = undefined
    this.impacts.reset()
    this.motor.start()
    this.city.reset()
    this.score.start()
  }
  seek(car: Car) {
    this.levels(true)
    this.clear()
    this.playlist.resetPursuit()
    this.lastCue = 0
    this.impacts.reset(car)
    this.motor.seek(car)
    this.city.reset()
    this.score.start()
  }
  update(
    c: Car,
    others: Car[],
    w: Weather,
    gas: number,
    cabin: boolean,
    countdown: number,
    frame: SoundFrame = {},
  ) {
    if (this.disposing) return
    if (frame.pursuit) (this.response ??= new PoliceAudio(this)).update(frame.pursuit, cabin)
    else if (frame.racePolice) (this.response ??= new PoliceAudio(this)).updateRace(frame.racePolice, cabin)
    this.levels()
    if (frame.streetAccent) this.meetAccent(frame.streetAccent, cabin)
    const { wet, enclosed, bridge, area } = this.city.update(
      c,
      others,
      w,
      cabin,
      frame.wiper,
      frame.clock,
      !!frame.pursuit || !!frame.racePolice,
    )
    this.impacts.update(c, others, cabin, bridge, frame.pursuit,frame.scenery)
    this.motor.update(
      c,
      gas,
      cabin,
      frame.run?.drag ? 0 : countdown,
      frame.reverse ?? 0,
      wet,
      enclosed,
      !!frame.hand,
    )
    if (this.playlist.update(countdown, frame.pursuit)) this.score.update(c.speed, area, countdown, frame.run)
    else this.score.rest()
    if (frame.run?.drag && countdown === 0 && c.gear < c.spec.gears.length) {
      if (dragRpm(c) >= shiftWindow[0] && !c.gearbox.shifting && this.shiftCue !== c.gear) {
        this.cue(1088, 0.16, 0.088, 1260)
        this.shiftCue = c.gear
      } else if (dragRpm(c) < shiftWindow[0] - 540) this.shiftCue = 0
    } else this.shiftCue = 0
    const r = frame.run
    const hazard = r?.drag?.closure
    if (
      r?.drag &&
      hazard?.vehicle &&
      this.warned !== hazard &&
      hazard.lanes.includes(r.drag.lane) &&
      remaining(hazard, r.progress, r.time) < (c.speed + convoy[hazard.vehicle].speed) * 2.7
    ) {
      // A low two-note horn stays distinct from the high upshift cue.
      this.warned = hazard
      const now = this.ctx.currentTime
      for (const pitch of [311, 392])
        this.note(this.buses.ui, now, pitch, 0.072, 0.37, pitch * 0.96, 'triangle', 0.028, 0.115)
    }
    const count = Math.ceil(countdown)
    if (count !== this.lastCue) {
      this.lastCue = count
      if (count >= 0) this.cue(count ? 441 : 882, 0.34, 0.25, count ? 439 : 893)
    }
  }
  dispose() {
    if (this.disposing) return
    this.disposing = true
    this.response?.reset()
    this.requests.abort()
    this.playlist.dispose()
    if (this.ctx.state !== 'closed') {
      this.clear()
      this.ctx.close().catch(console.warn)
    }
  }
}
