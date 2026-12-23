import { clamp, roads } from '../../shared/roads'
import { tunnelEnd, tunnelStart } from '../../shared/shelter'
import { gain, oscillator, smooth, type Mixer } from './mixer'

// Acoustic landmarks sit in the same road coordinates as the scenery. None
// follows the listener. One diffuse source per colour, not a voice per prop.
type Kind = 'city' | 'plant' | 'surf' | 'ridge'
type Point = { x: number; z: number }
const anchor = (road: number, fraction: number, side: number) =>
  roads[road].at(roads[road].length * fraction, side)
export const places = {
  city: [
    anchor(1, 0.34, 18),
    anchor(6, 0.39, -12),
    anchor(9, 0.58, 25),
    anchor(11, 0.48, 16),
    anchor(0, 0.985, -38),
  ],
  plant: [anchor(17, 0.36, 36), anchor(20, 0.52, -36), anchor(16, 0.44, 42), anchor(12, 0.52, 25)],
  surf: [anchor(14, 0.49, -38), anchor(18, 0.46, -45), anchor(10, 0.65, 38), anchor(4, 0.39, -37)],
  ridge: [anchor(15, 0.53, -31), anchor(19, 0.43, 42), anchor(3, 0.46, 44), anchor(21, 0.61, -28)],
} as const
const kinds: Kind[] = ['city', 'plant', 'surf', 'ridge']
const radius = { city: 172, plant: 247, surf: 213, ridge: 194 }
export function nearField(at: Point & { yaw: number }, locations: readonly Point[], radius: number) {
  // Smooth distance-weighted centroid through junctions instead of switching
  // left/right the instant two sources are equidistant.
  let w = 0,
    dx = 0,
    dz = 0,
    energy = 0
  for (const p of locations) {
    const x = p.x - at.x,
      z = p.z - at.z,
      d = Math.hypot(x, z)
    const reach = clamp(1 - d / radius)
    const a = reach * reach * (3 - 2 * reach)
    if (a <= 0) continue
    dx += (a * x) / Math.max(12, d)
    dz += (a * z) / Math.max(12, d)
    w += a
    energy = Math.max(energy, a)
  }
  const pan = w ? (0.78 * (dx * Math.cos(at.yaw) - dz * Math.sin(at.yaw))) / w : 0
  return { energy, pan }
}
export function tunnelRoom(s: number, lateralDistance: number, deep: number) {
  // shelter() is a roof mask; it must not make every bridge a tunnel. Start
  // hearing the mouth from the approach and keep a dark, longer tail inside.
  const u = clamp((Math.min(s - tunnelStart, tunnelEnd - s) + 6) / 23)
  const portal = u * u * (3 - 2 * u) * clamp((19 - lateralDistance) / 6)
  return Math.max(clamp(deep), portal * 0.82)
}

export class NightStreets {
  private voices: Record<Kind, { pan: StereoPannerNode; level: GainNode }>
  private next = 0
  private elapsed = 0
  private fields: { energy: number; pan: number }[] = []
  constructor(
    private mix: Mixer,
    outside: AudioNode,
  ) {
    const voice = () => {
      const pan = mix.ctx.createStereoPanner()
      pan.connect(outside)
      return { pan, level: gain(pan) }
    }
    this.voices = { city: voice(), plant: voice(), surf: voice(), ridge: voice() }
    // Distant traffic wash, motor house hum, foamy breakers, wind in
    // trees. The envelopes are aperiodic enough not to resemble a music bed.
    const wash = mix.noise(this.voices.city.level, 590, 0.65)
    wash.volume.gain.value = 0.82
    oscillator(gain(this.voices.plant.level, 0.1), 'sine', 51)
    mix.noise(this.voices.plant.level, 230, 0.71).volume.gain.value = 0.8
    mix.noise(this.voices.surf.level, 980, 0.49).volume.gain.value = 0.85
    mix.noise(this.voices.ridge.level, 1530, 1.13).volume.gain.value = 0.74
  }
  reset() {
    this.next = this.elapsed = 0
    this.fields.length = 0
    for (const kind of kinds) smooth(this.voices[kind].level.gain, 0, this.mix.ctx.currentTime, 0.035)
  }
  update(at: Point & { yaw: number }, room: number) {
    const t = this.mix.ctx.currentTime
    if (t < this.next) return
    const since = this.elapsed ? Math.min(1, t - this.elapsed) : 0.12
    this.elapsed = t
    this.next = t + 0.09
    const phase = t * 0.74
    const breakers = (0.5 + 0.5 * Math.sin(phase + 0.75 * Math.sin(phase * 0.47))) ** 1.4
    const gust = 0.5 + 0.5 * Math.sin(t * 0.57 + 0.78 * Math.sin(t * 0.23))
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i],
        v = this.voices[k],
        p = nearField(at, places[k], radius[k])
      const amp =
        k === 'city'
          ? 0.19 * (0.72 + 0.28 * Math.sin(t * 0.42 + 0.4 * Math.sin(t * 0.89)))
          : k === 'plant'
            ? 0.18 * (0.87 + 0.13 * Math.sin(t * 5.3))
            : k === 'surf'
              ? 0.28 * (0.21 + 0.79 * breakers)
              : 0.19 * (0.28 + 0.72 * gust)
      const last = this.fields[i]
      // Silence out of range without filling the AudioParam event queue.
      if (p.energy || last?.energy) {
        smooth(v.level.gain, p.energy * amp * (1 - 0.88 * room), t, Math.max(0.16, since))
        smooth(v.pan.pan, p.pan, t, 0.12)
      }
      this.fields[i] = p
    }
  }
}
