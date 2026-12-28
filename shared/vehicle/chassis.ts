import type { Model } from '../catalog'
import type { Ride } from './character'
import { clamp } from '../roads'

interface Chassis {
  front: number
  height: number
  aero: number
  inertia: number
  steering: number
  sweeperRear: number
}
// Static axle load fraction, centre of mass above tyre contact, aerodynamic
// load coefficient in N/(m/s)^2, one wheel's polar inertia, steering gain,
// and rear-biased high-speed arcade lateral reserve. Keep each chassis character
// (Simulation does not use the reserve).
export const chassis: Record<Model['shape'], Chassis> = {
  coupe: { front: 0.508, height: 0.43, aero: 0.27, inertia: 1.43, steering: 1, sweeperRear: 1.86 },
  yarix: { front: 0.615, height: 0.48, aero: 0.035, inertia: 1.09, steering: 1.11, sweeperRear: 1.65 },
  volf: { front: 0.6, height: 0.53, aero: 0.062, inertia: 1.36, steering: 1.01, sweeperRear: 2.12 },
  verto: { front: 0.573, height: 0.56, aero: 0.045, inertia: 1.57, steering: 0.97, sweeperRear: 1.86 },
  kaddy: { front: 0.577, height: 0.615, aero: 0.042, inertia: 1.68, steering: 1.015, sweeperRear: 2.21 },
  hatch: { front: 0.59, height: 0.47, aero: 0.08, inertia: 1.19, steering: 1.04, sweeperRear: 2.35 },
  sedan: { front: 0.552, height: 0.49, aero: 0.21, inertia: 1.64, steering: 0.97, sweeperRear: 1.86 },
  fastback: { front: 0.527, height: 0.47, aero: 0.19, inertia: 1.83, steering: 0.95, sweeperRear: 1.86 },
  gt: { front: 0.486, height: 0.405, aero: 0.39, inertia: 1.57, steering: 1.01, sweeperRear: 1.86 },
  sport: { front: 0.447, height: 0.355, aero: 0.73, inertia: 1.46, steering: 1.04, sweeperRear: 1.86 },
  suv: { front: 0.538, height: 0.605, aero: 0.05, inertia: 2.05, steering: 0.91, sweeperRear: 1.86 },
}

export function suspensionLoad(
  kg: number,
  spring: number,
  share: number,
  travel: number,
  closingRate: number,
  ride: Ride,
  axleTravel: number,
) {
  const droop = Math.min(0.155, (kg * 9.81 * share) / spring + 0.028)
  if (travel < -droop) return 0
  const damping = 2 * Math.sqrt(spring * kg * share) * (closingRate < 0 ? ride.rebound : ride.bump)
  const stop = Math.max(0, travel - 0.085)
  // The anti-roll bar adds equal/opposite forces from left/right travel, never common heave.
  const bar = clamp(travel - axleTravel, -0.11, 0.11) * ride.rollCoupling
  return clamp(
    kg * 9.81 * share + spring * (travel + bar + stop * stop * 19) + damping * closingRate,
    0,
    kg * 12,
  )
}
export function splitTorque(
  drive: Model['drive'],
  front: boolean,
  level: number,
  difference: number,
  input: number,
  frontSplit = 0.46,
) {
  const fraction =
    drive === 'AWD' ? (front ? frontSplit : 1 - frontSplit) / 2 : (drive === 'FWD') === front ? 0.5 : 0
  if (!fraction || !input) return 0
  const half = input * fraction
  // Limited slip clutch transfers equal and opposite torque across the axle.
  const cap = Math.abs(half) * (0.08 + level * 0.13)
  return half + clamp(difference * (70 + level * 65), -cap, cap)
}
