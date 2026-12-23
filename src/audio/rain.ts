import type { Car } from '../../shared/physics'
import { clamp } from '../../shared/roads'
import { filter, gain, smooth, type Mixer } from './mixer'
import { decode, RoadLoop } from './recordings'

// Falling rain stops under a canopy. A wet tyre can still throw spray
// there, and continues to do so after the shower ends.
export function rainLevels(rain: number, wet: number, speed: number, water: number, cabin: boolean) {
  const moving = clamp((Math.abs(speed) - 1.25) / 27)
  const intensity = Math.pow(clamp(rain), 0.78)
  return {
    falling: intensity * (0.57 + 0.12 * moving) * (cabin ? 0.38 : 1),
    tapping: intensity * (0.65 + 0.18 * moving) * (cabin ? 1 : 0.125),
    spray: Math.sqrt(moving) * (0.416 * wet + 0.32 * water) * (cabin ? 0.68 : 1),
  }
}

// Contact patches retain a wet hiss after rain stops. Entry into standing
// water adds a short, sided fan of droplets; a held puddle is not retriggered.
export function wetContact(
  speed: number,
  slip: number,
  wet: number,
  left: number,
  right: number,
  cabin: boolean,
) {
  const rolling = clamp((Math.abs(speed) - 2) / 29),
    slide = clamp((slip - 0.09) / 0.74)
  const pool = clamp(Math.max(left, right)),
    moisture = clamp(wet)
  return {
    air: rolling * (0.057 + 0.39 * slide) * moisture * (cabin ? 0.55 : 1),
    cutoff: 1260 + 2190 * rolling + 940 * slide,
    throw: rolling * (0.25 + 0.75 * Math.sqrt(pool)) * (cabin ? 0.61 : 1),
    pan: 0.66 * (clamp(right) - clamp(left)),
  }
}
export class PuddleEdge {
  private armed = true
  private last = -Infinity
  reset() {
    this.armed = true
    this.last = -Infinity
  }
  update(depth: number, time: number, speed: number) {
    if (depth < 0.13) this.armed = true
    if (!this.armed || depth < 0.46) return false
    this.armed = false
    if (Math.abs(speed) < 4 || time - this.last < 0.22) return false
    this.last = time
    return true
  }
}

export class RainAudio {
  readonly street: RoadLoop
  readonly roof: RoadLoop
  readonly spray: RoadLoop
  private rainTone: BiquadFilterNode
  private roofTone: BiquadFilterNode
  private splash: StereoPannerNode
  private treadAir: ReturnType<Mixer['noise']>
  private fans: StereoPannerNode[]
  private edges = [new PuddleEdge(), new PuddleEdge()]
  private thunder?: AudioBuffer
  private stormLoading = false
  private storm: GainNode
  private nextThunder = 0
  constructor(
    private mixer: Mixer,
    outside: GainNode,
  ) {
    this.rainTone = filter(outside, 11300)
    this.roofTone = filter(mixer.buses.world, 6350)
    this.street = new RoadLoop(mixer, this.rainTone, 'street', 3920, 2.36)
    this.roof = new RoadLoop(mixer, this.roofTone, 'roof', 946, 1.91)
    this.splash = mixer.ctx.createStereoPanner()
    this.splash.connect(outside)
    this.treadAir = mixer.noise(this.splash, 2340, 0.81)
    this.fans = [-0.74, 0.74].map((side) => {
      const node = mixer.ctx.createStereoPanner()
      node.pan.value = side
      node.connect(outside)
      return node
    })
    this.spray = new RoadLoop(mixer, this.splash, 'spray', 2580, 0.78)
    this.storm = gain(outside)
    this.reset()
  }
  reset() {
    this.edges.forEach((edge) => edge.reset())
    this.nextThunder = this.mixer.ctx.currentTime + 3.6
  }
  update(c: Car, rain: number, wet: number, cabin: boolean, enclosed: number) {
    const s = this.mixer,
      t = s.ctx.currentTime
    const speed = c.groundSpeed ?? Math.hypot(c.speed, c.lateral),
      k = clamp(speed / 55)
    const left = c.water ? Math.max(c.water[0], c.water[2]) : 0
    const right = c.water ? Math.max(c.water[1], c.water[3]) : 0
    const layers = rainLevels(rain, wet, speed, Math.max(left, right), cabin)
    const gust = 0.94 + 0.036 * Math.sin(t * 0.89) + 0.073 * Math.sin(t * 1.33)
    this.street.set(layers.falling * gust, 0.982 + k * 0.056, t, 0.093)
    this.roof.set(layers.tapping, 1 + 0.049 * k, t, 0.081)
    smooth(this.rainTone.frequency, 5200 + rain * 6700, t, 0.19)
    smooth(this.roofTone.frequency, 3320 + rain * 3330 + 1550 * k, t, 0.21)
    this.spray.set(layers.spray, 0.77 + 0.45 * k, t, 0.049)
    const contact = wetContact(speed, c.slip, wet, left, right, cabin)
    smooth(this.splash.pan, contact.pan, t, 0.049)
    smooth(this.treadAir.volume.gain, contact.air, t, 0.062)
    smooth(this.treadAir.tone.frequency, contact.cutoff, t, 0.084)
    for (let i = 0; i < 2; i++) {
      const depth = i ? right : left
      if (!this.edges[i].update(depth, t, speed)) continue
      const amp = contact.throw * clamp(depth) * 0.24
      s.hit(this.fans[i], t, 730 + 610 * k, amp, 0.122, 0.7, 0.011, 0.11)
      s.hit(this.fans[i], t + 0.023, 2540 + 920 * k, amp * 0.64, 0.21, 0.78, 0.016)
    }
    smooth(this.storm.gain, 1 - enclosed * 0.92, t, 0.17)
    if (rain > 0.78 && !this.stormLoading) {
      this.stormLoading = true
      void decode(s, 'thunder').then((buffer) => (this.thunder = buffer))
    }
    if (t > this.nextThunder && rain > 0.83) {
      if (this.thunder)
        s.clip(this.storm, this.thunder, 1.08 + 0.17 * Math.sin(t), 0.95 + 0.11 * Math.cos(t * 2.4))
      else {
        s.hit(this.storm, t, 112, 0.84, 3.15, 0.74, 0.09, 0.12)
        s.hit(this.storm, t + 0.642, 169, 0.62, 2.3, 0.71, 0.19, 0.12)
      }
      this.nextThunder = t + 24 + 5 * Math.sin(t)
    }
  }
}
