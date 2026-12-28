import type { Model } from '../catalog'

// Ratio to the original rev range used by drag launch/shift cues. Keep
// physical RPM on the wire, in replays, on the cluster and in engine audio.
export const revScale = (shape: Model['shape']) => shape === 'kaddy' ? 4800 / 7510 : 1

// Fictional factory calibrations, not extra horsepower, assists or per-driver modifiers.
// Spring rate, wheel/axle dimensions, mass, base grip, ratios and drive are still catalog/garage data.
interface Character {
  ride: { bump: number; rebound: number; rollCoupling: number }
  tires: { front: number; rear: number; slideLoss: number; wetSensitivity: number }
  motor: { peakNmRpm: number; width: number; shiftRpm: number; cruiseRpm: number; shiftSeconds: number }
}
const setup = (
  bump: number,
  rebound: number,
  rollCoupling: number,
  front: number,
  rear: number,
  slideLoss: number,
  wetSensitivity: number,
  peakNmRpm: number,
  width: number,
  shiftRpm: number,
  cruiseRpm: number,
  shiftSeconds: number,
): Character => ({
  // Damper ratios relative to corner critical damping; axle anti-roll / main spring rate.
  ride: { bump, rebound, rollCoupling },
  // Relative small-slip cornering stiffnesses, gross-slide loss and stock tyre water sensitivity.
  tires: { front, rear, slideLoss, wetSensitivity },
  motor: { peakNmRpm, width, shiftRpm, cruiseRpm, shiftSeconds },
})

export const character: Record<Model['shape'], Character> = {
  //                  bump / rebound / bar       front / rear / slide / wet       torque centre / width / WOT / cruise / cut
  coupe: setup(0.64, 0.82, 0.095, 1.015, 1.02, 0.19, 1.01, 4550, 3500, 6900, 3500, 0.145), // Sora: eager nose, progressive RWD
  hatch: setup(0.59, 0.78, 0.065, 1.03, 1.01, 0.17, 0.95, 4650, 3480, 6980, 3620, 0.138), // Pico: light, taut hot hatch
  fastback: setup(0.5, 0.69, 0.045, 0.99, 0.92, 0.24, 1.12, 3720, 4020, 6450, 3080, 0.175), // Kestrel: wide V8 torque and lively rear
  sedan: setup(0.61, 0.86, 0.085, 1.0, 1.05, 0.16, 0.89, 3930, 3780, 6560, 2850, 0.126), // Oria: supple AWD, quick seven-speed
  suv: setup(0.48, 0.68, 0.025, 0.93, 0.97, 0.15, 0.86, 3520, 4090, 6300, 2660, 0.202), // Terra: high mass/tall CG, long-travel feel
  gt: setup(0.72, 0.91, 0.165, 1.09, 1.04, 0.21, 1.05, 4560, 3630, 6910, 3460, 0.112), // Velis: well supported, stable GT
  sport: setup(0.78, 0.94, 0.245, 1.13, 1.09, 0.235, 1.16, 4940, 3510, 7100, 3920, 0.086), // Ion: taut high-grip, fast dual-clutch-like cut
  yarix: setup(0.53, 0.7, 0.035, 1.02, 1.02, 0.155, 0.91, 4300, 3900, 6810, 3250, 0.19), // small light narrow-tyre starter
  volf: setup(0.55, 0.8, 0.058, 0.98, 1.03, 0.165, 0.94, 4100, 4000, 6660, 3050, 0.183), // Volf: easy torque and predictable front push
  verto: setup(0.49, 0.75, 0.04, 0.94, 1.06, 0.15, 0.9, 4230, 3850, 6670, 2910, 0.216), // Verto: family carrier, slower compliant response
  kaddy: setup(0.535, 0.793, 0.052, 0.966, 1.045, 0.16, 0.95, 2100, 3840, 4430, 1970, 0.103), // diesel torque and quick twin-clutch shifts
}
export type Ride = Character['ride']
