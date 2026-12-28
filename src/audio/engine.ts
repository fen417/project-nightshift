import { clamp } from '../../shared/roads'
import { revScale } from '../../shared/vehicle/character'
import { Brakes } from './brakes'
import { MotorBank } from './motorBank'
import { cues, decode, RoadLoop } from './recordings'
import { NitroAudio } from './nitro'
import { powertrain, shiftAccent } from './powertrain'
import type { Model } from '../../shared/catalog'
import type { Car } from '../../shared/physics'
import { filter, gain, oscillator, smooth, type Mixer } from './mixer'

type Shape = Model['shape']
type Voicing = {
  bank: number[]
  irregularity: number
  rolloff: number
  cut: number
}

// One entry per firing event over two crankshaft turns. Two cars with the
// same cylinder count still have different exhaust banks and resonances.
export const voices: Record<Shape, Voicing> = {
  coupe: {
    bank: [1, 0.53, 0.78, 0.86, 0.61, 0.8],
    irregularity: 0.094,
    rolloff: 0.82,
    cut: 3210,
  },
  yarix: {
    bank: [1, 0.64, 0.86, 0.61],
    irregularity: 0.079,
    rolloff: 0.89,
    cut: 3720,
  },
  volf: {
    bank: [1, 0.59, 0.85, 0.66],
    irregularity: 0.095,
    rolloff: 1.26,
    cut: 2690,
  },
  verto: {
    bank: [1, 0.85, 0.91, 0.82],
    irregularity: 0.037,
    rolloff: 1.13,
    cut: 2990,
  },
  kaddy: {
    bank: [1, 0.72, 0.86, 0.75],
    irregularity: 0.051,
    rolloff: 1.17,
    cut: 2830,
  },
  hatch: {
    bank: [1, 0.62, 0.9, 0.68],
    irregularity: 0.067,
    rolloff: 0.58,
    cut: 3970,
  },
  fastback: {
    bank: [1, 0.34, 0.31, 0.9, 0.46, 0.97, 0.81, 0.36],
    irregularity: 0.126,
    rolloff: 1.23,
    cut: 2280,
  },
  sedan: {
    bank: [1, 0.92, 0.79, 0.96, 0.89, 0.79],
    irregularity: 0.041,
    rolloff: 1.4,
    cut: 2110,
  },
  suv: {
    bank: [0.96, 0.66, 0.98, 0.56, 0.68, 0.92, 0.67, 0.99],
    irregularity: 0.101,
    rolloff: 1.51,
    cut: 1740,
  },
  gt: {
    bank: [1, 0.67, 0.95, 0.83, 0.79, 0.76, 0.84, 0.88],
    irregularity: 0.048,
    rolloff: 0.67,
    cut: 3970,
  },
  sport: {
    bank: [0.9, 0.82, 0.74, 1, 0.93, 0.98, 0.74, 0.76, 0.88, 0.95],
    irregularity: 0.043,
    rolloff: 0.48,
    cut: 4810,
  },
}

export function harmonics(shape: Shape, intake = false) {
  const v = voices[shape],
    n = v.bank.length
  const real = new Float32Array(129),
    imag = new Float32Array(129)
  for (let k = 1; k < real.length; k++) {
    const order = k / n
    const falloff =
      (intake ? 0.24 + Math.exp(-((order - 2.35) ** 2) * 0.6) : 1) / (1 + (order * v.rolloff) ** 1.27)
    for (let j = 0; j < n; j++) {
      const shift = v.irregularity * Math.sin(j * 4.41 + 1.2)
      const phase = Math.PI * 2 * order * (j + (intake ? -0.38 * shift : shift))
      const weight = ((intake ? 1.15 - v.bank[j] * 0.59 : v.bank[j]) * falloff) / n
      real[k] += Math.cos(phase) * weight
      imag[k] += Math.sin(phase) * weight
    }
  }
  return { real, imag }
}

// The offline fallback needs just one 720-degree cycle at 6–90 Hz.
// Even with Doppler its highest (128th) partial stays below 12 kHz.
// Building a browser PeriodicWave synthesizes many unused band-limited
// octaves synchronously whenever a new traffic model passes the driver.
const cycleSize = 1024
const sine = Float32Array.from({ length: cycleSize }, (_, i) => Math.sin((2 * Math.PI * i) / cycleSize))
const cycles = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>()
function firingCycle(ctx: BaseAudioContext, shape: Shape, intake: boolean) {
  let bank = cycles.get(ctx)
  if (!bank) cycles.set(ctx, (bank = new Map()))
  const key = shape + (intake ? '/intake' : '/pipe')
  const cached = bank.get(key)
  if (cached) return cached
  const audio = ctx.createBuffer(1, cycleSize, ctx.sampleRate)
  const samples = audio.getChannelData(0)
  const { real, imag } = harmonics(shape, intake)
  let peak = 0
  for (let i = 0; i < cycleSize; i++) {
    let value = 0
    for (let k = 1; k < real.length; k++) {
      const phase = i * k
      value +=
        real[k] * sine[(phase + cycleSize / 4) & (cycleSize - 1)] + imag[k] * sine[phase & (cycleSize - 1)]
    }
    samples[i] = value
    peak = Math.max(peak, Math.abs(value))
  }
  for (let i = 0; i < cycleSize; i++) samples[i] /= peak
  bank.set(key, audio)
  return audio
}

export class FiringLoop {
  private source?: AudioBufferSourceNode
  private volume?: GainNode
  private shape?: Shape
  constructor(
    private out: AudioNode,
    private intake = false,
  ) {}

  update(shape: Shape, hz: number, t: number) {
    const ctx = this.out.context
    const rate = (hz * cycleSize) / ctx.sampleRate
    if (this.source && this.shape === shape) {
      smooth(this.source.playbackRate, rate, t, 0.025)
      return
    }
    this.stop(t)
    this.shape = shape
    const source = (this.source = ctx.createBufferSource())
    source.buffer = firingCycle(ctx, shape, this.intake)
    source.loop = true
    source.playbackRate.value = rate
    const volume = (this.volume = gain(this.out))
    source.connect(volume)
    source.start(t)
    smooth(volume.gain, 1, t, 0.009)
  }

  stop(t: number) {
    if (!this.source || !this.volume) return
    smooth(this.volume.gain, 0, t, 0.035)
    this.source.stop(t + 0.21)
    this.source = this.volume = undefined
  }
}

export function combustion(c: Car, gas: number, countdown: number, reverse = 0) {
  const throttle = clamp(c.gear < 0 ? reverse : gas)
  const load = throttle * (c.gearbox?.limiter ? 0.08 : c.gearbox?.shifting ? 0.16 : 1)
  const rpm = clamp(c.rpm + Math.min(2, countdown) * load * 715, 750, 7700 * revScale(c.spec.shape))
  return { rpm, load, throttle }
}

export class Motor {
  private mixer: Mixer
  private filter: BiquadFilterNode
  private bank: MotorBank
  private dry: GainNode
  private timbre: BiquadFilterNode
  private starter?: AudioBuffer
  private linkage: AudioBuffer[] = []
  private spool: RoadLoop
  private starterPending = false
  private ignition = false
  readonly engine: GainNode
  readonly layers: GainNode[]
  readonly gearbox: OscillatorNode
  readonly exhaust: FiringLoop
  readonly intake: FiringLoop
  readonly nitro: NitroAudio
  readonly turbo: GainNode
  readonly texture: GainNode
  readonly rubber: GainNode
  readonly reflections: DelayNode
  readonly returnGain: GainNode
  private wall: BiquadFilterNode
  private firstReturns: GainNode
  readonly brakes: Brakes
  private pipe: BiquadFilterNode
  private inlet: BiquadFilterNode
  lastGear = 1
  impact = 0
  private nextGear = 0
  private startAt = 0
  constructor(studio: Mixer) {
    this.mixer = studio
    const out = studio.buses.engine
    this.filter = filter(out, 13000)
    const room = studio.ctx.createDelay(0.3)
    const feedback = gain(room, 0.34)
    this.returnGain = gain(this.filter)
    const wall = (this.wall = filter(this.returnGain, 1940))
    wall.connect(feedback)
    room.delayTime.value = 0.087
    room.connect(wall)
    this.reflections = room

    this.engine = gain(this.filter)
    this.engine.connect(room)
    // A pair of asymmetrical side-wall returns precedes the darker feedback
    // tail. Keep dry transients direct, and never send music or radio to FX.
    this.firstReturns = gain(this.filter)
    for (const [seconds, side] of [
      [0.027, -0.72],
      [0.046, 0.66],
    ]) {
      const pan = studio.ctx.createStereoPanner()
      pan.pan.value = side
      pan.connect(this.firstReturns)
      const early = studio.ctx.createDelay(0.1)
      early.delayTime.value = seconds
      early.connect(filter(pan, 3010))
      this.engine.connect(early)
    }
    this.pipe = filter(this.engine, 250, 'peaking', 0.92)
    this.inlet = filter(this.pipe, 1050, 'peaking', 0.84)
    this.timbre = filter(this.inlet, 3200)
    this.dry = gain(this.timbre, 1)
    this.bank = new MotorBank(studio, this.dry)
    // Use the original firing-order bank only while fetching, or offline.
    this.texture = gain(this.dry, 0.47)
    this.layers = [gain(this.texture, 0.74), gain(this.texture, 0.31), gain(this.engine)]
    this.exhaust = new FiringLoop(this.layers[0])
    this.intake = new FiringLoop(this.layers[1], true)
    this.gearbox = oscillator(this.layers[2], 'sine', 48)
    this.spool = new RoadLoop(studio, filter(this.filter, 2950), 'spool', 1900, 0.31)
    this.turbo = this.spool.volume
    this.nitro = new NitroAudio(studio, this.filter, this.engine, this.dry)
    void cues(studio, 'linkage').then((takes) => (this.linkage = takes))
    void decode(studio, 'starter').then((buffer) => (this.starter = buffer))
    this.brakes = new Brakes(studio, this.filter)
    this.rubber = this.brakes.rubber
    this.rubber.connect(gain(room, 0.31))
  }
  prepare(shape: Shape) {
    return this.bank.prepare(shape)
  }
  start() {
    this.nitro.reset()
    this.brakes.reset()
    this.startAt = this.mixer.ctx.currentTime
    this.starterPending = true
    this.ignition = false
    this.impact = 0
    this.nextGear = this.startAt + 0.38
    this.lastGear = 1
    this.spool.set(0, 1, this.startAt, 0.012)
  }
  seek(car: Car) {
    this.nitro.reset(car.nitroLevel)
    this.brakes.reset()
    const t = this.mixer.ctx.currentTime
    this.startAt = t - 1
    this.starterPending = this.ignition = false
    this.lastGear = car.gear
    this.nextGear = t
    this.impact = car.impact
    this.spool.set(0, 1, t, 0.012)
  }
  update(
    c: Car,
    gas: number,
    cabin: boolean,
    countdown: number,
    reverse: number,
    wet: number,
    enclosed: number,
    hand: boolean,
  ) {
    const { rpm, load, throttle } = combustion(c, gas, countdown, reverse)
    const speed = Math.abs(c.speed)
    const rev = clamp((rpm - 850) / (7300 * revScale(c.spec.shape) - 850))
    const s = this.mixer,
      t = s.ctx.currentTime
    const signature = powertrain(c.spec, rev, load, c.build.mods, cabin)
    const age = t - this.startAt
    // Permit a short cold-cache decode but never play a delayed ignition
    // when the car is rolling or the player is seeking a replay.
    if (this.starterPending) {
      if (age > 0.22 || speed > 0.9 || c.gearbox?.shifting) this.starterPending = false
      else if (this.starter) {
        this.starterPending = false
        this.ignition = true
        s.clip(this.filter, this.starter, cabin ? 0.19 : 0.29, 1.09 - 0.023 * c.spec.cylinders)
      }
    }
    const warm = this.ignition ? clamp(age * 2.45) : 1
    const recorded = this.bank.update(c.spec.shape, rpm, load, t)
    if (recorded) {
      this.exhaust.stop(t)
      this.intake.stop(t)
    } else {
      this.exhaust.update(c.spec.shape, rpm / 120, t)
      this.intake.update(c.spec.shape, rpm / 120, t)
    }
    const reverseGear = c.gear < 0
    smooth(this.gearbox.frequency, 80 + speed * (reverseGear ? 52 : 24), t, 0.037)
    smooth(this.layers[2].gain, (reverseGear ? 0.04 : 0.002 * c.build.mods.gearbox) * clamp(speed * 0.16), t)
    smooth(this.pipe.frequency, signature.pipeHz, t, 0.067)
    smooth(this.pipe.gain, signature.pipeDb, t, 0.069)
    smooth(this.inlet.frequency, signature.inletHz, t, 0.053)
    smooth(this.inlet.gain, signature.inletDb, t, 0.044)
    smooth(this.timbre.frequency, signature.cutoff, t, 0.043)
    smooth(this.filter.frequency, signature.cabinHz, t, 0.084)
    smooth(this.engine.gain, signature.output * (0.27 + 0.73 * warm) * signature.cabinGain, t, 0.031)
    smooth(this.returnGain.gain, 0.52 * enclosed, t, 0.125)
    smooth(this.firstReturns.gain, 0.14 * enclosed * (cabin ? 0.61 : 1), t, 0.083)
    smooth(this.wall.frequency, 2700 - 1120 * enclosed, t, 0.14)
    const spin = signature.boost
    this.spool.set(
      spin * (cabin ? 0.011 : 0.019),
      0.39 + 0.34 * rev + 0.028 * spin,
      t,
      spin > 0.16 ? 0.112 : 0.079,
    )
    this.nitro.update(c.nitroLevel, rev, cabin, t)
    this.brakes.update(c, gas, reverse, hand, cabin, wet)
    if (c.gear !== this.lastGear) {
      const a = shiftAccent(c.spec, this.lastGear, c.gear, throttle)
      const sound = this.linkage[a.index]
      if (sound && t >= this.nextGear) {
        s.clip(this.filter, sound, a.level * (cabin ? 1.16 : 0.54), a.rate)
        this.nextGear = t + 0.24
      }
      this.lastGear = c.gear
    }
    this.impact = c.impact
  }
}
