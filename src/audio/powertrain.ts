// Original sound design for the in-game cars, not recordings/specifications
// of real vehicles. Resonances are in Hz; headroom remains on the engine bus.
import type { Model } from '../../shared/catalog'
import { clamp } from '../../shared/roads'

type Signature = [
  pipe: number,
  inlet: number,
  open: number,
  crackle: number,
  insulate: number,
  shiftBody: number,
]
const signature: Record<Model['shape'], Signature> = {
  yarix: [276, 1530, 0.49, 0.05, 0.33, 0.31], // light and reedy, little exhaust overrun
  volf: [174, 845, 0.48, 0.07, 0.62, 0.47], // softer, less intake edge
  verto: [208, 1150, 0.43, 0.04, 0.84, 0.43], // insulated family four
  hatch: [233, 1810, 0.84, 0.46, 0.36, 0.48],
  coupe: [158, 1240, 0.77, 0.43, 0.48, 0.62],
  fastback: [94, 672, 0.98, 0.96, 0.39, 0.96], // low loping pulses
  sedan: [143, 819, 0.46, 0.12, 0.98, 0.38],
  suv: [111, 527, 0.62, 0.18, 0.88, 0.89],
  gt: [192, 1390, 0.86, 0.65, 0.6, 0.59],
  sport: [249, 1770, 0.93, 0.74, 0.55, 0.69],
}

export function powertrain(
  spec: Model,
  rev: number,
  load: number,
  mods: { intake: number; exhaust: number; turbo: number },
  cabin: boolean,
) {
  const [pipe, inlet, open, crackle, insulate] = signature[spec.shape]
  const r = clamp(rev),
    l = clamp(load),
    ex = clamp(mods.exhaust, 0, 3),
    intake = clamp(mods.intake, 0, 3),
    boost = clamp(mods.turbo, 0, 3)
  const sweep = clamp((r - 0.19) / 0.67)
  const torquePerCylinder = clamp((spec.nm / spec.cylinders - 18) / 65)
  return {
    // Pipe length anchors the formant; its pitch does not blindly follow RPM.
    pipeHz: pipe * (0.94 + 0.11 * r + 0.06 * l),
    pipeLevel: (0.058 + 0.34 * l + 0.09 * (1 - l) * r) * (open + 0.085 * ex) * (cabin ? 0.77 : 1),
    inletHz: inlet * (0.68 + 0.38 * sweep + 0.19 * l),
    inletLevel: (0.017 + l * (0.12 + 0.21 * sweep)) * (0.67 + 0.52 * open + 0.12 * intake),
    cabinHz: cabin ? 2980 - 1390 * insulate : 13600,
    cabinGain: cabin ? 0.73 - 0.23 * insulate : 1,
    boost: boost * (0.46 + 0.54 * torquePerCylinder) * l * sweep, // no boost hiss on a car without a fitted turbo
    pop: clamp((r - 0.2) / 0.6) * (0.016 + 0.139 * crackle + 0.036 * ex),
    popHz: pipe * (0.82 + 0.34 * r),
  }
}

export function shiftAccent(spec: Model, from: number, to: number, torque: number) {
  const a = spec.gears[from - 1],
    b = spec.gears[to - 1]
  const [, inlet, , , , body] = signature[spec.shape]
  // Neutral/reverse engagement is not the hard cut of a loaded upshift.
  const real = from > 0 && to > 0 && a > 0 && b > 0,
    step = real ? clamp(Math.abs(Math.log(a / b)) * 1.45) : 0.19
  const load = clamp(torque)
  return {
    hz: (70 + body * 83 + step * 28) * (real && to < from ? 1.22 : 1),
    level: (0.045 + 0.13 * step + 0.071 * load) * (0.5 + body * 0.71) * (real ? 1 : 0.47),
    click: 360 + inlet * 0.31 + step * 250,
    decay: 0.065 + 0.05 * body + 0.048 * step,
  }
}
