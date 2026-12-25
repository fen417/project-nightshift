// Springs provide ride and load transfer. These unilateral stops are only
// reached when the finite jounce or the underside would penetrate the ground.
import type { Model } from '../catalog'
import { dimensions, wheelSites } from '../catalog'
import profiles from '../bodyProfiles.json'
import { clamp, ground, surface } from '../roads'
import { chassis } from './chassis'
import { pavementLift } from './roadSkin'

type Vec = { x: number; y: number; z: number }
export const bodyDatum = 0.59
export class LandingContacts {
  readonly grip = new Float64Array(4)
  private readonly h = new Float64Array(8)
  private readonly xs = new Float64Array(8)
  private readonly zs = new Float64Array(8)
  private readonly floor = new Float64Array(8)
  private readonly grade = new Float64Array(8)
  private lastX = NaN
  private lastZ = NaN
  private lastYaw = NaN
  private lastShape?: Model['shape']
  y = 0
  vy = 0
  pv = 0
  rv = 0
  // The accepted end pose is normally the next step's starting pose. Reuse
  // the four static world samples, but never across a tow or network warp.
  tireSurface(i: number, x: number, z: number, yaw: number, shape: Model['shape'], wx: number, wz: number) {
    return x === this.lastX && z === this.lastZ && yaw === this.lastYaw && shape === this.lastShape
      ? this.h[i]
      : surface(wx, wz) + pavementLift(wx, wz, this.grip, i)
  }
  solve(
    p: Vec,
    yaw: number,
    v: Vec,
    turn: number,
    pitch: number,
    roll: number,
    pv: number,
    rv: number,
    car: Model,
    stance: number,
    flats: number,
    wheels: number[],
  ) {
    const shape = car.shape,
      [sx, sz] = dimensions[shape],
      spec = profiles[shape],
      cfg = chassis[shape]
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw),
      base = p.y - bodyDatum
    this.lastX = p.x
    this.lastZ = p.z
    this.lastYaw = yaw
    this.lastShape = shape
    const clearance = spec.clearance - 0.027 * stance
    const stop = Math.min(0.145, clearance - 0.025)
    let highest = -Infinity,
      near = -Infinity,
      count = 4
    const sample = (i: number, x: number, z: number, limit: number) => {
      const wx = p.x + cos * x + sin * z,
        wz = p.z - sin * x + cos * z
      this.xs[i] = x
      this.zs[i] = z
      const h = (this.h[i] =
        (i < 4 ? surface(wx, wz) : ground(wx, wz)) + pavementLift(wx, wz, i < 4 ? this.grip : undefined, i))
      const floor = (this.floor[i] = h - roll * x + pitch * z - limit)
      highest = Math.max(highest, floor)
    }
    for (let i = 0; i < 4; i++) {
      const [x, z] = wheelSites[i]
      // A flat tyre can close the suspension a little later, but the undertray
      // still exists; never move the body through the road to display the flat.
      sample(i, x * sx, z * sz, Math.min(stop + ((flats >> i) & 1) * 0.073, clearance - 0.012))
      near = Math.max(near, this.h[i] - base)
    }
    if (near > -0.22 && (highest > base - 0.055 || Math.abs(pitch) + Math.abs(roll) > 0.08)) {
      count = 8
      for (let i = 4; i < 8; i++)
        sample(
          i,
          (i & 1 ? 0.66 : -0.66) * sx,
          (i < 6 ? spec.front_end - 0.1 : -spec.rear_end + 0.1) * sz,
          clearance - 0.012,
        )
    }
    this.y = Math.max(base, highest)
    this.vy = v.y
    this.pv = pv
    this.rv = rv
    if (highest > base) {
      // Inelastic normal impulse at the contacting corner(s), including virtual
      // pitch/roll inertia. Do not kick the whole car upwards for a rotating
      // bumper; do not cancel horizontal motion or vertical ascent on a climb.
      const ip = 1 / (1.62 * sz * sz),
        ir = 1 / (0.65 * sx * sx)
      for (let i = 0; i < count; i++) {
        if (this.floor[i] < highest - 0.004) continue
        const x = this.xs[i],
          z = this.zs[i],
          wx = p.x + cos * x + sin * z,
          wz = p.z - sin * x + cos * z
        const cx = v.x + turn * (-sin * x + cos * z),
          cz = v.z - turn * (cos * x + sin * z)
        // The millimetre render stagger and tyre rumble affect support height,
        // not the hill's velocity normal: a junction must not act as a ramp.
        this.grade[i] =
          (ground(wx + 0.5, wz) - ground(wx - 0.5, wz)) * cx +
          (ground(wx, wz + 0.5) - ground(wx, wz - 0.5)) * cz
      }
      for (let pass = 0; pass < 4; pass++)
        for (let i = 0; i < count; i++) {
          if (this.floor[i] < highest - 0.004) continue
          const x = this.xs[i],
            z = this.zs[i]
          const closing = this.grade[i] - (this.vy - this.pv * z + this.rv * x)
          if (closing <= 0) continue
          const j = closing / (1 + z * z * ip + x * x * ir)
          this.vy += j
          this.pv -= z * j * ip
          this.rv += x * j * ir
        }
    }
    // Publish final wheel heights at the *accepted* XZ and attitude, rather
    // than displaying pre-step tyre heights on the next interpolated body.
    for (let i = 0; i < 4; i++) {
      const lean = roll * this.xs[i] - pitch * this.zs[i],
        flat = ((flats >> i) & 1) * 0.073
      const droop = Math.min(
        0.155,
        (car.kg * 9.81 * ((i < 2 ? cfg.front : 1 - cfg.front) * 0.5)) / (car.spring * 1000) + 0.028,
      )
      wheels[i] = clamp(this.h[i] - this.y - lean - flat, -droop, 0.145) + lean
    }
  }
}
