import { clamp } from '../../shared/roads'
import { Brakes } from './brakes'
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
  resonance: number
  body: number
  air: number
}

// One entry per firing event over two crankshaft turns. Two cars with the
// same cylinder count still have different exhaust banks and resonances.
export const voices: Record<Shape, Voicing> = {
  coupe: {
    bank: [1, 0.53, 0.78, 0.86, 0.61, 0.8],
    irregularity: 0.094,
    rolloff: 0.82,
    cut: 3210,
    resonance: 314,
    body: 0.79,
    air: 1.04,
  },
  yarix: {
    bank: [1, 0.64, 0.86, 0.61],
    irregularity: 0.079,
    rolloff: 0.89,
    cut: 3720,
    resonance: 539,
    body: 0.52,
    air: 1.15,
  },
  volf: {
    bank: [1, 0.59, 0.85, 0.66],
    irregularity: 0.095,
    rolloff: 1.26,
    cut: 2690,
    resonance: 338,
    body: 0.77,
    air: 0.8,
  },
  verto: {
    bank: [1, 0.85, 0.91, 0.82],
    irregularity: 0.037,
    rolloff: 1.13,
    cut: 2990,
    resonance: 389,
    body: 0.73,
    air: 0.91,
  },
  hatch: {
    bank: [1, 0.62, 0.9, 0.68],
    irregularity: 0.067,
    rolloff: 0.58,
    cut: 3970,
    resonance: 470,
    body: 0.64,
    air: 1.21,
  },
  fastback: {
    bank: [1, 0.34, 0.31, 0.9, 0.46, 0.97, 0.81, 0.36],
    irregularity: 0.126,
    rolloff: 1.23,
    cut: 2280,
    resonance: 187,
    body: 1.25,
    air: 0.76,
  },
  sedan: {
    bank: [1, 0.92, 0.79, 0.96, 0.89, 0.79],
    irregularity: 0.041,
    rolloff: 1.4,
    cut: 2110,
    resonance: 263,
    body: 0.86,
    air: 0.64,
  },
  suv: {
    bank: [0.96, 0.66, 0.98, 0.56, 0.68, 0.92, 0.67, 0.99],
    irregularity: 0.101,
    rolloff: 1.51,
    cut: 1740,
    resonance: 153,
    body: 1.3,
    air: 0.57,
  },
  gt: {
    bank: [1, 0.67, 0.95, 0.83, 0.79, 0.76, 0.84, 0.88],
    irregularity: 0.048,
    rolloff: 0.67,
    cut: 3970,
    resonance: 376,
    body: 0.84,
    air: 1.15,
  },
  sport: {
    bank: [0.9, 0.82, 0.74, 1, 0.93, 0.98, 0.74, 0.76, 0.88, 0.95],
    irregularity: 0.043,
    rolloff: 0.48,
    cut: 4810,
    resonance: 517,
    body: 0.77,
    air: 1.21,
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

// The player and the three nearby Doppler pass-by voices reuse one wave bank
// per shape/context (including in spectating and replays).
const waveBanks = new WeakMap<BaseAudioContext, Map<Shape, PeriodicWave[]>>()
export function modelWaves(ctx: BaseAudioContext, shape: Shape) {
  let bank = waveBanks.get(ctx)
  if (!bank) waveBanks.set(ctx, (bank = new Map()))
  let waves = bank.get(shape)
  if (!waves) {
    waves = [false, true].map((intake) => {
      const { real, imag } = harmonics(shape, intake)
      return ctx.createPeriodicWave(real, imag)
    })
    bank.set(shape, waves)
  }
  return waves
}

export function combustion(c: Car, gas: number, countdown: number, reverse = 0) {
  const throttle = clamp(c.gear < 0 ? reverse : gas)
  const load = throttle * (c.gearbox?.limiter ? 0.08 : c.gearbox?.shifting ? 0.16 : 1)
  const rpm = clamp(c.rpm + Math.min(2, countdown) * load * 715, 750, 7700)
  return { rpm, load, throttle }
}

export class Motor {
  private mixer: Mixer
  private filter: BiquadFilterNode
  private chamber: BiquadFilterNode
  private timbre: BiquadFilterNode
  readonly engine: GainNode
  readonly layers: GainNode[]
  readonly oscillators: OscillatorNode[]
  readonly nitro: GainNode
  readonly turbo: GainNode
  readonly texture: GainNode
  readonly rubber: GainNode
  readonly reflections: DelayNode
  readonly returnGain: GainNode
  private wall: BiquadFilterNode
  private firstReturns: GainNode
  private blower: BiquadFilterNode
  private hiss: BiquadFilterNode
  readonly brakes: Brakes
  private tail: GainNode
  private mouth: GainNode
  private pipe: BiquadFilterNode
  private inlet: BiquadFilterNode
  private shape?: Shape
  private prevGas = 0
  lastGear = 1
  impact = 0
  private thump = 0
  private lift = 0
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
    this.chamber = filter(this.engine, 260, 'peaking', 1.18)
    this.timbre = filter(this.chamber, 2200)
    this.layers = [this.timbre, this.timbre, this.chamber, this.engine, this.engine].map((node) => gain(node))
    this.oscillators = this.layers.map((level, i) => oscillator(level, i === 2 ? 'triangle' : 'sine', 55))
    // Parallel body resonances use the actual firing-order waves, not two
    // more oscillators or a long authored loop per car. Both enter the same
    // cockpit filter, world echo and existing engine volume control.
    this.tail = gain(this.engine)
    this.mouth = gain(this.engine)
    this.pipe = filter(this.tail, 190, 'bandpass', 1.58)
    this.inlet = filter(this.mouth, 1200, 'bandpass', 1.1)
    this.oscillators[0].connect(this.pipe)
    this.oscillators[1].connect(this.inlet)
    const mechanical = studio.noise(this.engine, 138, 0.65)
    this.texture = mechanical.volume
    this.hiss = mechanical.tone
    const air = studio.noise(this.filter, 2170, 2.1)
    this.turbo = air.volume
    this.blower = air.tone
    this.nitro = studio.noise(this.filter, 1630, 0.68).volume
    this.brakes = new Brakes(studio, this.filter)
    this.rubber = this.brakes.rubber
    this.rubber.connect(gain(room, 0.31))
  }
  start() {
    this.brakes.reset()
    const now = (this.startAt = this.mixer.ctx.currentTime)
    this.prevGas = this.impact = this.lift = this.thump = 0
    this.lastGear = 1
    this.mixer.hit(this.filter, now, 786, 0.19, 0.16)
    this.mixer.note(this.filter, now + 0.018, 47, 0.34, 0.57, 163, 'triangle', 0.072, 0.34)
    this.mixer.hit(this.filter, now + 0.075, 257, 0.23, 0.55, 0.7, 0.05, 0.24)
  }
  seek(car: Car, gas: number) {
    this.brakes.reset()
    this.startAt = this.mixer.ctx.currentTime - 1
    this.lastGear = car.gear
    this.prevGas = gas
    this.impact = car.impact
    this.lift = this.thump = 0
  }
  private voice(shape: Shape) {
    if (this.shape === shape) return
    this.shape = shape
    const waves = modelWaves(this.mixer.ctx, shape)
    this.oscillators[0].setPeriodicWave(waves[0])
    this.oscillators[1].setPeriodicWave(waves[1])
  }
  update(
    c: Car,
    gas: number,
    cabin: boolean,
    countdown: number,
    reverse: number,
    wet: number,
    enclosed: number,
    bridge: boolean,
    hand: boolean,
  ) {
    this.voice(c.spec.shape)
    const model = voices[c.spec.shape]
    const { rpm, load, throttle } = combustion(c, gas, countdown, reverse)
    const speed = Math.abs(c.speed),
      rev = clamp((rpm - 850) / 6450)
    const { turbo, exhaust, intake, engine, gearbox } = c.build.mods
    const s = this.mixer,
      t = s.ctx.currentTime
    const warm = clamp((t - this.startAt) * 3.8)
    const flutter = (1 - rev) * (0.016 * Math.sin(t * 19) + 0.009 * Math.sin(t * 43))
    const cycle = (rpm / 120) * (1 + flutter) * (0.48 + 0.52 * warm),
      firing = cycle * c.spec.cylinders
    const whirr = 80 + speed * (c.gear < 0 ? 52 : 24)
    const tones = [cycle, cycle * 1.003, firing * 0.5, firing * 1.01, whirr]
    for (let i = 0; i < this.oscillators.length; i++)
      smooth(this.oscillators[i].frequency, tones[i], t, 0.023)
    const signature = powertrain(c.spec, rev, load, c.build.mods, cabin)
    smooth(this.pipe.frequency, signature.pipeHz, t, 0.065)
    smooth(this.inlet.frequency, signature.inletHz, t, 0.08)
    smooth(this.tail.gain, signature.pipeLevel, t, load > 0.4 ? 0.037 : 0.105)
    smooth(this.mouth.gain, signature.inletLevel, t, 0.045)
    const bark = 0.64 + 0.72 * load + 0.29 * rev
    smooth(this.layers[0].gain, (0.21 + 0.027 * exhaust) * bark, t)
    smooth(this.layers[1].gain, (0.05 + 0.16 * load + 0.035 * intake) * model.air, t)
    smooth(this.layers[2].gain, (0.08 + 0.082 * load + 0.014 * exhaust) * model.body, t)
    smooth(this.layers[3].gain, 0.029 + 0.036 * rev, t)
    smooth(this.layers[4].gain, (c.gear < 0 ? 0.071 : 0.009 + gearbox * 0.005) * clamp(speed * 0.16), t)
    smooth(this.timbre.frequency, model.cut * (0.19 + 0.35 * rev + 0.51 * load + 0.064 * exhaust), t, 0.073)
    smooth(this.chamber.frequency, model.resonance * (0.8 + 0.32 * rev), t)
    smooth(this.chamber.gain, 2.9 + 1.54 * load + exhaust * 0.52, t)
    smooth(this.hiss.frequency, 142 + 231 * rev + 179 * load, t)
    smooth(this.texture.gain, 0.069 + 0.21 * load + 0.13 * rev + engine * 0.017, t)
    smooth(this.filter.frequency, signature.cabinHz, t, 0.084)
    smooth(
      this.engine.gain,
      (0.47 + 0.57 * load + rev * 0.31) * (0.29 + 0.71 * warm) * signature.cabinGain,
      t,
      0.029,
    )
    smooth(this.returnGain.gain, 0.52 * enclosed, t, 0.125)
    smooth(this.firstReturns.gain, 0.14 * enclosed * (cabin ? 0.61 : 1), t, 0.083)
    smooth(this.wall.frequency, 2700 - 1120 * enclosed, t, 0.14)
    smooth(this.blower.frequency, 968 + rev * 2870, t, 0.143)
    smooth(this.turbo.gain, signature.boost * 0.084 * (cabin ? 0.59 : 1), t, 0.106)
    smooth(this.nitro.gain, c.nitroLevel * (cabin ? 0.26 : 0.46), t, 0.045)
    this.brakes.update(c, gas, reverse, hand, cabin, wet)
    if (this.prevGas > 0.59 && throttle < 0.14 && speed > 7 && t > this.lift) {
      this.lift = t + 0.29
      if (turbo) {
        s.hit(this.filter, t, 2150, turbo * 0.124, 0.38, 0.82, 0.016)
        s.note(this.filter, t, 1130, 0.047 * turbo, 0.23, 187, 'triangle')
      }
      const pop = signature.pop,
        hz = signature.popHz
      if (pop > 0.004) {
        s.hit(this.filter, t + 0.078, hz * 1.83, pop * 1.97, 0.1 + 0.085 * model.body, 0.92)
        s.note(this.filter, t + 0.078, hz, pop, 0.097 + 0.058 * model.body, hz * 0.5, 'triangle')
        if (exhaust > 1) s.hit(this.filter, t + 0.17, hz * 3.6, pop * 0.63, 0.105)
      }
    }
    this.prevGas = throttle
    if (t > this.thump && speed > 7 && (bridge || c.loads?.some((l) => l > c.spec.kg * 4.3))) {
      this.thump = t + 9 / speed
      s.note(this.filter, t, 85, 0.17, 0.147, 24, 'triangle')
      s.hit(this.filter, t, 340, 0.16, 0.114)
      if (bridge) s.hit(this.filter, t + 2.65 / speed, 294, 0.118, 0.094)
    }
    if (c.gear !== this.lastGear) {
      const a = shiftAccent(c.spec, this.lastGear, c.gear, throttle)
      s.note(this.filter, t, a.hz, a.level, a.decay, a.hz * 0.39, 'triangle')
      s.hit(this.filter, t, a.click, a.level * 0.54, a.decay * 0.52, 0.93)
      this.lastGear = c.gear
    }
    if (c.impact > this.impact + 0.08) {
      const strength = 0.46 + 0.54 * c.impact
      s.note(this.filter, t, 110, 0.5 * strength, 0.32, 21, 'sawtooth')
      s.hit(this.filter, t, 529, 0.71 * strength, 0.22)
      s.hit(this.filter, t + 0.053, 2968, 0.18 * strength, 0.21)
    }
    this.impact = c.impact
  }
}
