import type { Car } from '../shared/physics'
import type { Run } from '../shared/race'
import type { Weather } from '../shared/weather'
import type { WiperMotor } from './rendering/wiperMotor'
import { Mixer } from './audio/mixer'
import { Motor } from './audio/engine'
import { CityAudio } from './audio/city'
import { Score } from './audio/score'
import { Playlist } from './audio/playlist'

export interface SoundFrame {
  run?: Run
  wiper?: WiperMotor
  clock?: number
  reverse?: number
  hand?: boolean
}

export class Sound extends Mixer {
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
  readonly voices = this.motor.oscillators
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
  start() {
    this.clear()
    this.levels(true)
    this.lastCue = -1
    this.motor.start()
    this.city.reset()
    this.score.start()
  }
  seek(car: Car, gas: number) {
    this.clear()
    this.lastCue = 0
    this.motor.seek(car, gas)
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
    this.levels()
    const { wet, enclosed, bridge, area } = this.city.update(c, others, w, cabin, frame.wiper, frame.clock)
    this.motor.update(c, gas, cabin, countdown, frame.reverse ?? 0, wet, enclosed, bridge, !!frame.hand)
    if (this.playlist.update(countdown)) this.score.update(c.speed, area, countdown, frame.run)
    const count = Math.ceil(countdown)
    if (count !== this.lastCue) {
      this.lastCue = count
      if (count >= 0) this.cue(count ? 441 : 882, 0.34, 0.25, count ? 439 : 893)
    }
  }
  dispose() {
    if (this.disposing) return
    this.disposing = true
    this.requests.abort()
    this.playlist.dispose()
    if (this.ctx.state !== 'closed') {
      this.clear()
      this.ctx.close().catch(console.warn)
    }
  }
}
