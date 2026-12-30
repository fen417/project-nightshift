import { angle, clamp, mix } from '../../shared/roads'
import { step, type Input, type Car } from '../../shared/physics'
import type { CordonState } from '../../shared/police/raceCordon'
import type { DebrisState } from '../../shared/network'
import type { Session } from '../../shared/session'

// One sample per four fixed simulation steps. The final partial interval
// is retained. Timestamped search also handles long races and manual resets.
const carFields = [
  'x',
  'y',
  'z',
  'pitch',
  'roll',
  'speed',
  'lateral',
  'accel',
  'impact',
  'steering',
  'rpm',
  'slip',
  'nitroLevel',
  'nitroCharge',
] as const
const weatherFields = ['wet', 'rain', 'cloud', 'fog'] as const
const stride = carFields.length + 5 + 4 * 7
const base = 9
const interval = 4
const capacity = (s: Session) =>
  1 + Math.round(clamp((s.event?.length ?? 0) / 15, 360, 850) / step / interval)

export class Tape {
  private frames: Float32Array
  private times: Float64Array
  private row: number
  private count = 0
  private tick = 0
  private scenery?: DebrisState[]
  private readonly cordons = new Map<number,CordonState>()
  private max: number
  readonly vehicles: number
  constructor(s: Session, limit = capacity(s)) {
    this.max = Math.max(2, Math.min(capacity(s), Math.round(limit)))
    this.vehicles = s.cars.length
    this.row = base + this.vehicles * stride
    this.frames = new Float32Array(this.row * this.max)
    this.times = new Float64Array(this.max)
    this.write(s, { gas: 0, brake: 0, hand: false, steer: 0 })
  }
  private index(n: number) {
    return (Math.max(0, this.count - this.max) + n) % this.max
  }
  get size() {
    return Math.min(this.count, this.max)
  }
  get first() {
    return this.times[this.index(0)]
  }
  get end() {
    return this.times[this.index(this.size - 1)]
  }
  get bytes() {
    return this.frames.byteLength + this.times.byteLength
  }
  record(s: Session, input: Input) {
    if (s.time <= this.end || s.countdown > 0) return
    if (++this.tick % interval === 0 || s.complete) this.write(s, input)
  }
  private write(s: Session, input: Input) {
    const n = this.count++ % this.max
    this.times[n] = s.time
    this.scenery = s.raceScenery?.debris()
    const cordon = s.racePolice?.cordonFrame()
    if(cordon) this.cordons.set(n,cordon); else this.cordons.delete(n)
    let j = n * this.row
    const a = this.frames
    for (const k of weatherFields) a[j++] = s.weather[k]
    a[j++] = input.gas
    a[j++] = input.brake
    a[j++] = +input.hand
    a[j++] = s.run!.progress
    a[j++] = +s.run!.alternate
    for (let i = 0; i < s.cars.length; i++) {
      const c = s.cars[i]
      for (const k of carFields) a[j++] = c[k]
      a[j++] = c.yaw
      a[j++] = c.gear
      // Keep ABS pulses for the replay without growing the per-car record.
      let flags = +c.braking | (c.turnSignal?.lit === -1 ? 32 : c.turnSignal?.lit === 1 ? 64 : 0)
      for (let k = 0; k < 4; k++) if (c.tires[k].abs) flags |= 2 << k
      a[j++] = flags
      a[j++] = +c.body.isEnabled()
      // The swap of starting grids on the mountain is a hard camera cut, not a drive back uphill.
      a[j++] = (s.runs[i]?.resets ?? 0) + (s.mountain?.phase === 2 ? 65536 : 0)
      for (let k = 0; k < 4; k++) {
        const tire = c.tires[k]
        a[j++] = c.wheels[k]
        a[j++] = c.loads[k]
        a[j++] = c.water[k]
        a[j++] = tire.rotation
        a[j++] = tire.steer
        a[j++] = tire.slip
        a[j++] = c.build.wear[k]
      }
    }
  }
  // A peak envelope preserves short braking dips on a phone-size timeline.
  graph(points: number) {
    const bins = new Array<number>(points).fill(0)
    for (let i = 0; i < this.size; i++) {
      const row = this.index(i)
      const at = Math.floor(
        ((points - 1) * (this.times[row] - this.first)) / Math.max(0.001, this.end - this.first),
      )
      const car = row * this.row + base
      const speed = this.frames[car + carFields.indexOf('speed')]
      const lateral = this.frames[car + carFields.indexOf('lateral')]
      bins[at] = Math.max(bins[at], Math.hypot(speed, lateral))
    }
    return bins
  }
  // Only write into an isolated set of cars. No simulation, reward or
  // persistent profile object participates in playback.
  read(time: number, s: Session) {
    const t = clamp(time, this.first, this.end)
    let lo = 0,
      hi = this.size - 1
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (this.times[this.index(mid)] <= t) lo = mid
      else hi = mid
    }
    if (t >= this.end) lo = hi
    const a = this.index(lo),
      b = this.index(hi)
    const f = a === b ? 0 : (t - this.times[a]) / (this.times[b] - this.times[a])
    const i = a * this.row,
      j = b * this.row
    const val = (k: number) => mix(this.frames[i + k], this.frames[j + k], f)
    for (let k = 0; k < weatherFields.length; k++) s.weather[weatherFields[k]] = val(k)
    s.time = t
    const run = s.run!
    run.time = t
    run.alternate = this.frames[i + 8] === 1
    const resetIndex = base + carFields.length + 4
    run.progress = this.frames[i + resetIndex] === this.frames[j + resetIndex] ? val(7) : this.frames[i + 7]
    for (let k = 0; k < s.cars.length; k++)
      this.restore(s.cars[k], s.runs[k], i + base + k * stride, j + base + k * stride, f)
    s.racePolice?.sync(t,this.cordons.get(a))
    s.raceScenery?.sync(t,this.scenery,true)
    return { gas: val(4), brake: val(5), hand: this.frames[i + 6] === 1 }
  }
  private restore(car: Car, run: { resets: number } | undefined, i: number, j: number, f: number) {
    const n = carFields.length
    const a = this.frames
    // A tow to the previous gate is a cut, never a drive through the scenery.
    if (a[i + n + 4] !== a[j + n + 4] || a[i + n + 3] !== a[j + n + 3]) f = 0
    const val = (k: number) => mix(a[i + k], a[j + k], f)
    for (let k = 0; k < n; k++) car[carFields[k]] = val(k)
    car.yaw = a[i + n] + angle(a[j + n] - a[i + n]) * f
    car.gear = a[i + n + 1]
    const flags = a[i + n + 2]
    car.braking = !!(flags & 1)
    if (car.turnSignal) car.turnSignal.lit = flags & 32 ? -1 : flags & 64 ? 1 : 0
    const enabled = !!a[i + n + 3]
    if (car.body.isEnabled() !== enabled) car.body.setEnabled(enabled)
    if (run) run.resets = a[i + n + 4] % 65536
    for (let k = 0; k < 4; k++) {
      const b = n + 5 + k * 7
      const tire = car.tires[k]
      car.wheels[k] = val(b)
      car.loads[k] = val(b + 1)
      car.water[k] = val(b + 2)
      tire.rotation = val(b + 3)
      tire.steer = val(b + 4)
      tire.slip = val(b + 5)
      tire.abs = !!(flags & (2 << k))
      car.build.wear[k] = val(b + 6)
    }
  }
}
