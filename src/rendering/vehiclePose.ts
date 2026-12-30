import { wheelSites } from '../../shared/catalog'
import profiles from '../../shared/bodyProfiles.json'
import type { Car } from '../../shared/physics'
import { angle, clamp, mix } from '../../shared/roads'

const fields = ['x', 'y', 'z', 'pitch', 'roll', 'steering'] as const
export type VehiclePose = Pick<Car, (typeof fields)[number] | 'yaw' | 'wheels'> & {
  tires: { rotation: number; steer: number }[]
}

function pose(): VehiclePose {
  return {
    x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, steering: 0,
    wheels: [0, 0, 0, 0],
    tires: Array.from({ length: 4 }, () => ({ rotation: 0, steer: 0 })),
  }
}

// A kerb can push a wheel up by 145 mm. Limit the compressed tyre
// against the fitted wheel arch on the Z10 and LX.
// Work on a private render pose so the camera and body move together.
// Axle and side maxima define a support plane: the extra height at each
// corner is the mean of two bounds, both at least that corner's excess.
function bumpStops(p: VehiclePose, lowered: number, gap: number) {
  const x = wheelSites[1][0], z = wheelSites[0][1]
  // Allow for the tilted shoulder, the rolled hem and steering sweep.
  const travel = gap - lowered * 0.027 - 0.005
    - 0.15 * Math.abs(p.pitch) - 0.12 * Math.abs(p.roll)
  const pitch = z * p.pitch, roll = x * p.roll
  const fl = p.wheels[0] + pitch + roll - travel + 0.008 * Math.abs(p.tires[0].steer)
  const fr = p.wheels[1] + pitch - roll - travel + 0.008 * Math.abs(p.tires[1].steer)
  const rl = p.wheels[2] - pitch + roll - travel
  const rr = p.wheels[3] - pitch - roll - travel
  if (Math.max(fl, fr, rl, rr) <= 0) return
  const front = Math.max(0, fl, fr), rear = Math.max(0, rl, rr)
  const left = Math.max(0, fl, rl), right = Math.max(0, fr, rr)
  const lift = (front + rear + left + right) * 0.25
  p.pitch += (rear - front) / (4 * z)
  p.roll += (right - left) / (4 * x)
  // Keep the hubs at their true world height, including on a flat tyre.
  p.y += lift
  for (let i = 0; i < 4; i++) p.wheels[i] -= lift
}

// Only the local renderer uses these two buffers. Physics, remote snapshots,
// replay recording, HUD timing and race rules always read the original car.
export class VehicleMotion {
  private prior = pose()
  private output = pose()
  private serial = -1
  capture(c: Car) {
    this.serial = c.body.isEnabled() ? c.resetSerial : -1
    if (this.serial < 0) return
    const p = this.prior
    for (const field of fields) p[field] = c[field]
    p.yaw = c.yaw
    for (let i = 0; i < 4; i++) {
      p.wheels[i] = c.wheels[i]
      p.tires[i].steer = c.tires[i].steer
      p.tires[i].rotation = c.tires[i].rotation
    }
  }
  sample(c: Car, alpha?: number, localSteering = false): VehiclePose {
    const prior = this.prior, out = this.output
    const reset = alpha === undefined || this.serial !== c.resetSerial ||
      (prior.x - c.x) ** 2 + (prior.z - c.z) ** 2 > 16
    const shape = c.spec.shape
    const fitted = shape === 'sport' || shape === 'sedan'
    if (reset && !fitted) return c
    // Even on a teleport or a paused frame, never adjust the source Car.
    const p = reset ? c : prior
    const t = reset ? 1 : clamp(alpha)
    for (const field of fields) out[field] = mix(p[field], c[field], t)
    // The WSS driver sees the latest predicted steering angle. Keep the
    // position and suspension interpolated, including through an impact.
    if (localSteering) out.steering = c.steering
    out.yaw = localSteering ? c.yaw : p.yaw + angle(c.yaw - p.yaw) * t
    for (let i = 0; i < 4; i++) {
      out.wheels[i] = mix(p.wheels[i], c.wheels[i], t)
      out.tires[i].steer = localSteering ? c.tires[i].steer : mix(p.tires[i].steer, c.tires[i].steer, t)
      // Tyre rotation accumulates full revolutions, unlike body yaw.
      out.tires[i].rotation = mix(p.tires[i].rotation, c.tires[i].rotation, t)
    }
    if (fitted) bumpStops(out, c.build.height, profiles[shape].gap)
    return out
  }
}

const ranges = [212, 252, 308, 365]
// Only race entrants get the longer sight distance. Reuse the one-mesh
// silhouette with integrated lamps, fading it through the existing dither.
export function vehicleCoverage(d: number, tier: number, racer: boolean, fog: number) {
  const end = racer ? ranges[tier] * (1 - 0.15 * clamp(fog)) : 152
  const t = clamp((end - d) / (racer ? 38 : 18))
  return t * t * (3 - 2 * t)
}

// Keep the screen-door crossfade and full visibility range, but use the
// existing fused distant proxy earlier for scenery on modest tiers and
// other race entrants on Low. Police and the local car keep their full band.
const fullTrafficBand = [57, 69] as const
const sceneryTrafficBands = [[35, 45], [43, 55], fullTrafficBand, fullTrafficBand] as const
export function trafficLodBand(tier: number, scenery: boolean): readonly [number, number] {
  return scenery ? sceneryTrafficBands[tier] ?? fullTrafficBand : fullTrafficBand
}
