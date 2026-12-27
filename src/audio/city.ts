import { roadCouldBeCloser } from '../../shared/roadBounds'
import { isLumenRoad } from '../../shared/lumen'
import type { Car } from '../../shared/physics'
import { MotorBank } from './motorBank'
import { modelWaves, voices } from './engine'
import { NightStreets, tunnelRoom } from './nightStreets'
import { RainAudio } from './rain'
import type { Weather } from '../../shared/weather'
import { clamp, areaOf, ring, roads } from '../../shared/roads'
import { localWet, shelter, tunnelDepth } from '../../shared/shelter'
import { axis, trainPose } from '../rendering/landmarks'
import type { WiperMotor } from '../rendering/wiperMotor'
import { filter, gain, oscillator, place, smooth, spot, type Mixer } from './mixer'

type Point = { x: number; y: number; z: number }
type Mobile = Point & { yaw: number; speed: number; lateral: number }
const harbour = { x: 247, y: 15, z: -581 }
const fair = { x: axis[0], y: 3, z: axis[2] }
const market = { ...roads[6].at(76, 9), y: 2 }

export function relative(driver: Mobile, source: Point) {
  const x = source.x - driver.x,
    z = source.z - driver.z
  const sin = Math.sin(driver.yaw),
    cos = Math.cos(driver.yaw)
  return { x: x * cos - z * sin, y: source.y - driver.y, z: -x * sin - z * cos, distance: Math.hypot(x, z) }
}
export function doppler(driver: Mobile, other: Mobile) {
  const dx = other.x - driver.x,
    dz = other.z - driver.z
  const d = Math.max(1, Math.hypot(dx, dz))
  const projected = (m: Mobile) => {
    const sin = Math.sin(m.yaw),
      cos = Math.cos(m.yaw)
    return ((dx * sin + dz * cos) * m.speed + (dx * cos - dz * sin) * m.lateral) / d
  }
  return clamp((343 + projected(driver)) / (343 + projected(other)), 0.73, 1.36)
}

class PassBy {
  readonly source: PannerNode
  readonly engine: OscillatorNode
  private gain: GainNode
  private tire: GainNode
  private bank: MotorBank
  private fallback: GainNode
  private color: BiquadFilterNode
  private shape?: Car['spec']['shape']
  car?: Car
  constructor(studio: Mixer, destination: AudioNode) {
    this.source = spot(destination, 3.8, true)
    this.gain = gain(this.source)
    this.color = filter(this.gain, 766)
    this.bank = new MotorBank(studio, gain(this.color, 1.72), true)
    this.fallback = gain(this.color, 1)
    this.engine = oscillator(this.fallback, 'sine', 38)
    this.tire = studio.noise(this.source, 630).volume
  }
  move(driver: Car, car: Car | undefined, t: number, wet: number) {
    if (!car) {
      if (this.car) {
        this.bank.stop(t)
        smooth(this.gain.gain, 0, t, 0.019)
        smooth(this.tire.gain, 0, t, 0.019)
      }
      this.car = undefined
      return
    }
    const speed = car.groundSpeed
    const p = relative(driver, car)
    const scale = clamp((75 - p.distance) / 30)
    place(this.source, p.x, p.y, p.z, t, car === this.car ? 0.026 : 0.006)
    const rpm = car.rpm > 1000 ? car.rpm : Math.max(900, 760 + speed * 119)
    const model = car.spec.shape
    if (this.shape !== model) {
      this.shape = model
      this.engine.setPeriodicWave(modelWaves(this.source.context, model)[0])
    }
    const rate = doppler(driver, car)
    const recorded = this.bank.update(model, rpm, 1, t, rate)
    smooth(this.fallback.gain, recorded ? 0 : 1, t, 0.035)
    smooth(this.engine.frequency, (rpm / 120) * rate, t, 0.036)
    smooth(
      this.color.frequency,
      ((0.36 + 0.31 * clamp(rpm / 6750)) * voices[model].cut) / (1 + p.distance * 0.009),
      t,
      0.09,
    )
    smooth(this.gain.gain, scale * (0.047 + 0.116 * clamp(speed / 29)), t)
    smooth(this.tire.gain, scale * clamp(speed / 29) * (0.044 + wet * 0.064), t)
    this.car = car
  }
}

export class CityAudio {
  readonly wind: GainNode
  readonly rain: GainNode
  readonly traffic: GainNode
  readonly street: GainNode
  readonly cars: PassBy[]
  readonly wiper: GainNode
  private outside: GainNode
  private glass: BiquadFilterNode
  private surroundings: NightStreets
  private foghorn: PannerNode
  private crowd: PannerNode
  private siren: PannerNode
  private metro: PannerNode
  private train: GainNode
  private rail: GainNode
  private tram: OscillatorNode
  private howl: GainNode
  private sweep: OscillatorNode
  private square: GainNode
  private industrial: GainNode
  readonly rainfall: RainAudio
  private nextHorn = 0
  private nextTrain = 0
  private nextClap = 0
  private previousPhase = 1
  private area = 0
  private nextZone = 0
  private mixer: Mixer
  private nearby: Car[] = []
  private distances: number[] = []
  constructor(studio: Mixer) {
    this.mixer = studio
    this.glass = filter(studio.buses.world, 13800)
    const out = (this.outside = gain(this.glass))
    this.surroundings = new NightStreets(studio, out)
    this.wind = studio.noise(filter(out, 900), 292, 0.82).volume
    this.rainfall = new RainAudio(studio, out)
    this.rain = this.rainfall.street.volume
    this.street = studio.noise(out, 162, 0.93).volume
    this.industrial = studio.noise(out, 86, 3).volume
    this.traffic = gain(out, 0.69)
    this.cars = Array.from({ length: 3 }, () => new PassBy(studio, this.traffic))
    this.siren = spot(out, 22)
    this.howl = gain(this.siren)
    this.sweep = oscillator(this.howl, 'triangle', 621)
    this.crowd = spot(out, 21)
    this.square = gain(this.crowd)
    studio.noise(this.square, 531, 2.1).volume.gain.value = 0.86
    studio.noise(this.square, 1176, 2.37).volume.gain.value = 0.42
    this.foghorn = spot(out, 48)
    this.metro = spot(out, 13, true)
    this.train = studio.noise(this.metro, 272, 0.8).volume
    this.rail = gain(this.metro)
    this.tram = oscillator(this.rail, 'triangle', 371)
    this.wiper = studio.noise(studio.buses.world, 475, 0.84).volume
  }
  reset() {
    this.surroundings.reset()
    this.rainfall.reset()
    this.nextHorn = this.nextZone = this.nextClap = this.nextTrain = 0
    this.previousPhase = 1
  }
  private passers(c: Car, others: Car[], wet: number, t: number) {
    // Keep the same voice assigned while two neighbours exchange places.
    // A partial three-element insertion avoids sorting the entire city.
    const near = this.nearby,
      d = this.distances
    near.length = d.length = 0
    for (const car of others) {
      if (car === c) continue
      const r = (c.x - car.x) ** 2 + (c.z - car.z) ** 2
      if (r > 75 ** 2 || r >= d[this.cars.length - 1] || car.body?.isEnabled?.() === false) continue
      let i = Math.min(near.length, this.cars.length - 1)
      while (i > 0 && d[i - 1] > r) {
        d[i] = d[i - 1]
        near[i] = near[i - 1]
        i--
      }
      near[i] = car
      d[i] = r
    }
    for (const voice of this.cars)
      if (voice.car && !near.includes(voice.car)) voice.move(c, undefined, t, wet)
    for (const car of near) {
      const voice = this.cars.find((v) => v.car === car) ?? this.cars.find((v) => !v.car)!
      voice.move(c, car, t, wet)
    }
  }
  private landmarks(c: Car, t: number, clock: number, industrial: boolean, freeCity: boolean) {
    const mix = this.mixer
    const ship = relative(c, harbour)
    if (ship.distance < 262) {
      place(this.foghorn, ship.x, ship.y, ship.z, t)
      if (t >= this.nextHorn) {
        this.nextHorn = t + 28
        mix.note(this.foghorn, t + 0.12, 103.6, 0.118, 2.58, 101, 'triangle', 0.28, 0.52)
        mix.note(this.foghorn, t + 0.13, 155.1, 0.049, 2.74, 154, 'sine', 0.29, 0.49)
      }
    }
    smooth(this.industrial.gain, industrial ? 0.157 : 0, t, 0.39)

    const a = relative(c, fair),
      b = relative(c, market)
    const f = a.distance < b.distance ? a : b
    place(this.crowd, f.x, f.y, f.z, t)
    const proximity = clamp((128 - f.distance) / 52)
    smooth(
      this.square.gain,
      proximity * (0.124 + 0.047 * Math.sin(t * 2.2) + 0.027 * Math.cos(t * 5.83)),
      t,
      0.13,
    )
    if (t > this.nextClap && f.distance < 85) {
      this.nextClap = t + 1.8 + 0.85 * Math.sin(t * 4)
      for (let i = 0; i < 6; i++) mix.hit(this.crowd, t + 0.083 * i, 1720 + i * 180, 0.087, 0.117)
      mix.note(this.crowd, t + 0.13, 828, 0.029, 0.72, 1134, 'sine', 0.13, 0.34)
    }
    // Siren is a distant city ambience. It never belongs to a civilian NPC.
    const cycle = (t + 17) % 47
    const call = freeCity ? 0 : clamp((cycle - 32) * 0.5) * clamp((46 - cycle) * 0.42)
    smooth(this.howl.gain, this.area === 0 ? call * 0.046 : 0, t, 0.25)
    if (call > 0) {
      const p = relative(c, { x: 49 + 12 * (cycle - 32), z: 99, y: 4 })
      place(this.siren, p.x, p.y, p.z, t)
      smooth(this.sweep.frequency, 695 + 211 * Math.sin(cycle * 4.32), t)
    }

    const train = relative(c, trainPose(clock, 1.5))
    const speed = Math.abs(Math.cos(0.079 * clock))
    const distance = clamp((172 - train.distance) / 92)
    smooth(this.train.gain, distance * (0.16 + 0.35 * speed), t, 0.076)
    smooth(this.rail.gain, distance * (0.013 + 0.027 * speed), t, 0.069)
    if (distance > 0) {
      place(this.metro, train.x, train.y, train.z, t)
      smooth(this.tram.frequency, 194 + 192 * speed, t)
      if (t > this.nextTrain && speed > 0.084) {
        this.nextTrain = t + 0.409 / speed
        mix.hit(this.metro, t, 420, 0.34 * distance, 0.132, 1.2)
        mix.hit(this.metro, t + 0.086, 527, 0.27 * distance, 0.158, 1.3)
      }
    }
  }
  update(
    c: Car,
    others: Car[],
    w: Weather,
    cabin: boolean,
    wiper?: WiperMotor,
    clock?: number,
    freeCity = false,
  ) {
    const mix = this.mixer,
      t = mix.ctx.currentTime
    const speed = c.groundSpeed,
      wet = localWet(c.x, c.z, w.wet)
    const at = ring.nearest(c)
    const enclosed = tunnelRoom(at.s, at.d, tunnelDepth(c.x, c.z)),
      rain = w.rain * (1 - shelter(c.x, c.z))
    if (t >= this.nextZone) {
      this.nextZone = t + 0.24
      let best = at.d
      this.area = areaOf(0, at.s)
      for (let i = 1; i < roads.length; i++) {
        if(!roadCouldBeCloser(i,c,best)) continue
        const p = roads[i].nearest(c)
        if (p.d < best) {
          best = p.d
          this.area = isLumenRoad(i) ? 0 : areaOf(i, p.s)
        }
      }
    }
    const industrial = this.area === 3 || (at.d < 18 && at.s > 1600 && at.s < 2100)
    const bridge = at.d < 11 && at.s >= 1640 && at.s < 1792
    smooth(this.glass.frequency, (cabin ? 1790 : 13800) * (1 - 0.63 * enclosed), t, 0.11)
    this.surroundings.update(c, enclosed)
    smooth(this.outside.gain, cabin ? 0.58 : 1, t, 0.07)
    const gust = 0.75 + 0.19 * Math.sin(t * 1.17) + 0.13 * Math.sin(t * 2.57)
    smooth(
      this.wind.gain,
      ((this.area === 2 ? 0.19 : 0.062) * gust + 0.17 * clamp(speed / 55)) * (1 - 0.68 * enclosed),
      t,
      0.16,
    )
    this.rainfall.update(c, rain, wet, cabin, enclosed)
    smooth(
      this.street.gain,
      (industrial ? 0.248 : this.area === 2 ? 0.039 : 0.127) + 0.082 * enclosed,
      t,
      0.297,
    )
    const phase = wiper?.phase ?? 1
    const moving = cabin && !!wiper
    smooth(this.wiper.gain, moving ? wiper.speed * 0.144 : 0, t, 0.024)
    if (moving && this.previousPhase < 0.5 && phase >= 0.5)
      mix.hit(mix.buses.world, t, 608, 0.114, 0.096, 1.3)
    if (moving && this.previousPhase < 1 && phase >= 1)
      mix.note(mix.buses.world, t, 144, 0.047, 0.12, 62, 'triangle')
    this.previousPhase = phase
    this.passers(c, others, wet, t)
    this.landmarks(c, t, clock ?? t, industrial, freeCity)
    return { wet, enclosed, bridge, area: this.area }
  }
}
