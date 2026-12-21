import { shelter, localWet, tunnelDepth } from '../shared/shelter'
import type { Car } from '../shared/physics'
import type { Weather } from '../shared/weather'
import { distance, ring } from '../shared/roads'
import { settings } from './settings'
export class Sound {
  ctx = new AudioContext()
  mix = this.ctx.createDynamicsCompressor()
  buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 3, this.ctx.sampleRate)
  wind = this.noise(320)
  rain = this.noise(5600)
  rubber = this.noise(1350)
  engine = this.ctx.createGain()
  voices: OscillatorNode[] = []
  passer = this.tone(90, 'sawtooth')
  pan = this.ctx.createPanner()
  reflections = this.ctx.createDelay(0.5)
  returnGain = this.ctx.createGain()
  texture = this.noise(104)
  street = this.noise(154)
  turbo = this.noise(2250)
  private previousGas = 0
  private thunder = 0
  private rumble = 0
  traffic = this.ctx.createGain()
  lastGear = 0
  impact = 0
  beat = -1
  lastCue = -1
  constructor() {
    this.mix.connect(this.ctx.destination)
    const data = this.buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.engine.connect(this.mix)
    this.engine.gain.value = this.traffic.gain.value = 0
    this.voices = ['sawtooth', 'triangle', 'sine', 'triangle', 'sine'].map((type, i) => {
      const v = this.tone(50, type as OscillatorType)
      const g = this.ctx.createGain()
      g.gain.value = [0.096, 0.23, 0.38, 0.089, 0.034][i]
      v.connect(g).connect(this.engine)
      return v
    })
    this.reflections.delayTime.value = 0.144
    this.returnGain.gain.value = 0
    this.engine.connect(this.reflections).connect(this.returnGain).connect(this.mix)
    this.pan.panningModel = 'HRTF'
    this.pan.distanceModel = 'inverse'
    this.pan.refDistance = 3.4
    this.passer.connect(this.pan)
    this.pan.connect(this.traffic).connect(this.mix)
  }
  private tone(f: number, type: OscillatorType) {
    const v = this.ctx.createOscillator()
    v.type = type
    v.frequency.value = f
    v.start()
    return v
  }
  private noise(f: number) {
    const n = this.ctx.createBufferSource(),
      filter = this.ctx.createBiquadFilter(),
      gain = this.ctx.createGain()
    filter.type = 'bandpass'
    filter.frequency.value = f
    n.buffer = this.buffer
    n.loop = true
    n.connect(filter).connect(gain).connect(this.mix)
    gain.gain.value = 0
    n.start()
    return gain
  }
  cue(f = 660, g = 0.14, life = 0.125, end = f * 0.66, type: OscillatorType = 'sine', vol = settings.ui) {
    const v = this.tone(f, type),
      a = this.ctx.createGain(),
      t = this.ctx.currentTime
    v.frequency.exponentialRampToValueAtTime(end, t + life)
    a.gain.value = Math.max(0.0001, g * vol)
    a.gain.exponentialRampToValueAtTime(0.0001, t + life)
    v.connect(a).connect(this.mix)
    v.stop(t + life)
  }
  start() {
    this.lastGear = 1
    this.lastCue = -1
    this.traffic.gain.value = 0
    this.cue(47, 0.42, 0.67, 163, 'triangle', settings.engine)
  }
  private disposing = false
  private logAudio = (e: unknown) => {
    if (!this.disposing && this.ctx.state !== 'closed') console.warn(e)
  }
  resume() {
    if (!this.disposing && this.ctx.state !== 'closed') this.ctx.resume().catch(this.logAudio)
  }
  silence() {
    if (!this.disposing && this.ctx.state !== 'closed') this.ctx.suspend().catch(this.logAudio)
  }
  update(c: Car, others: Car[], w: Weather, gas: number, cabin: boolean, countdown: number) {
    const smooth = (p: AudioParam, v: number, seconds = 0.048) =>
      p.setTargetAtTime(v, this.ctx.currentTime, seconds)
    const speed = Math.abs(c.speed),
      vol = settings.engine * (cabin ? 0.7 : 1)
    const at = ring.nearest(c),
      t = this.ctx.currentTime
    const enclosed = tunnelDepth(c.x, c.z)
    const rain = w.rain * (1 - shelter(c.x, c.z))
    const wet = localWet(c.x, c.z, w.wet)
    const industrial = at.d < 18 && at.s > 1600 && at.s < 2100
    smooth(this.returnGain.gain, enclosed * 0.45, 0.17)
    smooth(this.texture.gain, vol * (0.18 + 0.42 * gas + speed * 0.006))
    smooth(this.street.gain, settings.world * (industrial ? 0.32 : enclosed ? 0.17 : 0.09))
    const spool = c.build.mods.turbo
    smooth(this.turbo.gain, (gas * spool * vol * c.rpm) / 220000, 0.23)
    if (spool && this.previousGas > 0.65 && gas < 0.1 && speed > 11)
      this.cue(1130, 0.061 * spool, 0.19, 187, 'triangle', vol)
    this.previousGas = gas
    if (t > this.thunder && rain > 0.83) {
      this.cue(76, 0.43, 3.2, 23, 'triangle', settings.world)
      this.cue(49, 0.35, 2.86, 27, 'sine', settings.world)
      this.thunder = t + 16 + Math.random() * 11
    }
    if (
      t > this.rumble &&
      speed > 7 &&
      ((at.s >= 1640 && at.s < 1792 && at.d < 11) || c.loads.some((l) => l > c.spec.kg * 4.3))
    ) {
      this.cue(85, 0.18, 0.125, 24, 'triangle', vol)
      this.rumble = t + 9 / speed
    }
    if (c.gear !== this.lastGear) {
      this.cue(139, 0.33, 0.14, 43, 'triangle', vol)
      this.lastGear = c.gear
    }
    if (c.impact > this.impact + 0.08) this.cue(110, 0.85, 0.29, 21, 'sawtooth', vol)
    this.impact = c.impact
    const rpm = c.rpm + countdown * gas * 510
    const f = (rpm / 120) * c.spec.cylinders
    const tones = [0.5, 1, 0.25, 2.01, 3.44 + c.build.mods.turbo * 0.45]
    this.voices.forEach((v, i) => smooth(v.frequency, tones[i] * f, 0.034))
    smooth(this.engine.gain, (0.34 + gas * 0.55 + rpm / 24000 + c.build.mods.exhaust * 0.037) * vol)
    smooth(this.wind.gain, settings.world * (0.054 + speed * 0.013) * (cabin ? 0.48 : 1))
    smooth(this.rain.gain, settings.world * (rain * 0.16 + wet * speed * 0.002) * (cabin ? 0.45 : 1))
    smooth(
      this.rubber.gain,
      (Math.max(c.slip - 0.23, 0) * 0.34 + (c.braking ? 0.023 : 0) + 0.32 * c.impact) * vol,
    )
    const near = others.slice(1).sort((a, b) => distance(c, a) - distance(c, b))[0]
    if (near) {
      smooth(this.passer.frequency, 49 + Math.abs(near.speed) * 2.6)
      const dx = near.x - c.x,
        dz = near.z - c.z
      smooth(this.pan.positionX, dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw))
      smooth(this.pan.positionY, near.y - c.y)
      smooth(this.pan.positionZ, -dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw))
      smooth(this.traffic.gain, settings.world * 0.155)
    }
    const beat = Math.floor(this.ctx.currentTime * 3.5)
    if (beat !== this.beat) {
      this.beat = beat
      const note = [
        55, 110, 82.41, 110, 65.41, 98, 130.81, 98, 49, 73.42, 98, 146.83, 41.2, 82.41, 98, 123.47,
      ][beat % 16]
      if (beat % 2 === 0) this.cue(144, 0.4, 0.24, 36, 'sine', settings.music)
      if (beat % 4 === 2) this.cue(191, 0.14, 0.16, 121, 'triangle', settings.music)
      const transpose = [1, 1, 0.8909, 1.189][Math.floor(beat / 16) % 4]
      const hz = note * (beat % 2 ? 4 : 1) * transpose
      this.cue(hz, beat % 2 ? 0.17 : 0.44, 0.49, hz, 'triangle', settings.music)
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
    if (this.ctx.state !== 'closed') this.ctx.close().catch(console.warn)
  }
}
