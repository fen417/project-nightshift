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
  sample(c: Car, alpha?: number): VehiclePose {
    const p = this.prior, out = this.output
    if (alpha === undefined || this.serial !== c.resetSerial || (p.x-c.x)**2 + (p.z-c.z)**2 > 16) return c
    const t = clamp(alpha)
    for (const field of fields) out[field] = mix(p[field], c[field], t)
    out.yaw = p.yaw + angle(c.yaw - p.yaw) * t
    for (let i = 0; i < 4; i++) {
      out.wheels[i] = mix(p.wheels[i], c.wheels[i], t)
      out.tires[i].steer = mix(p.tires[i].steer, c.tires[i].steer, t)
      // Tyre rotation accumulates full revolutions, unlike body yaw.
      out.tires[i].rotation = mix(p.tires[i].rotation, c.tires[i].rotation, t)
    }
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
// existing fused distant proxy earlier for ordinary scenery cars on modest
// tiers. Racers, police, garage and the upper two tiers retain their old band.
const fullTrafficBand = [57, 69] as const
const sceneryTrafficBands = [[35, 45], [43, 55], fullTrafficBand, fullTrafficBand] as const
export function trafficLodBand(tier: number, scenery: boolean): readonly [number, number] {
  return scenery ? sceneryTrafficBands[tier] ?? fullTrafficBand : fullTrafficBand
}
