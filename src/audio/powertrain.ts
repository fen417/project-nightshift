import type { Model } from '../../shared/catalog'
import { clamp } from '../../shared/roads'

// Fixed body and intake formants sit over the pitched, model-specific
// recordings. The cabin doesn't follow the engine up the RPM scale.
type Signature = [pipe: number, inlet: number, open: number, insulate: number, mass: number]
const signature: Record<Model['shape'], Signature> = {
  yarix: [276, 1530, 0.49, 0.33, 0.31],
  volf: [174, 845, 0.48, 0.62, 0.47],
  verto: [208, 1150, 0.43, 0.84, 0.43],
  kaddy: [166, 1230, 0.52, 0.81, 0.52],
  hatch: [233, 1810, 0.84, 0.36, 0.48],
  coupe: [158, 1240, 0.77, 0.48, 0.62],
  fastback: [94, 672, 0.98, 0.39, 0.96],
  sedan: [143, 819, 0.46, 0.98, 0.38],
  suv: [111, 527, 0.62, 0.88, 0.89],
  gt: [192, 1390, 0.86, 0.6, 0.59],
  sport: [249, 1770, 0.93, 0.55, 0.69],
}

export function powertrain(
  spec: Model,
  rev: number,
  load: number,
  mods: { intake: number; exhaust: number; turbo: number; engine: number },
  cabin: boolean,
) {
  const [pipe, inlet, open, insulate] = signature[spec.shape]
  const r = clamp(rev),
    l = clamp(load)
  const exhaust = clamp(mods.exhaust, 0, 3)
  const intake = clamp(mods.intake, 0, 3)
  const boost = clamp(mods.turbo, 0, 3)
  const sweep = clamp((r - 0.19) / 0.67)
  const torquePerCylinder = clamp((spec.nm / spec.cylinders - 18) / 65)
  return {
    pipeHz: pipe * (0.94 + 0.11 * r + 0.06 * l),
    pipeDb: (0.5 + 1.9 * open + 1.22 * exhaust) * (0.69 + 0.31 * l),
    inletHz: inlet * (0.68 + 0.38 * sweep + 0.19 * l),
    inletDb: (0.76 + 1.6 * open + 1.35 * intake) * l * (0.34 + 0.66 * sweep),
    cutoff: 1230 + 1420 * r + (2890 + 2230 * open + 540 * intake + 310 * exhaust) * l,
    output: (0.32 + 0.19 * r + 0.46 * l) * (0.9 + 0.12 * open + 0.033 * mods.engine + 0.023 * exhaust),
    cabinHz: cabin ? 3470 - 1450 * insulate : 13600,
    cabinGain: cabin ? 0.79 - 0.2 * insulate : 1,
    boost: boost * (0.46 + 0.54 * torquePerCylinder) * l * sweep,
  }
}

export function shiftAccent(spec: Model, from: number, to: number, throttle: number) {
  const ratio = spec.gears[from - 1],
    next = spec.gears[to - 1]
  const forward = ratio > 0 && next > 0
  const step = forward ? clamp(Math.abs(Math.log(ratio / next)) * 1.45) : 0.19
  const mass = signature[spec.shape][4]
  return {
    index: forward ? (to > from ? 0 : 1) : 2,
    rate: 1.39 - 0.31 * mass + (to < from ? 0.087 : 0),
    level: (0.081 + 0.092 * step + 0.17 * clamp(throttle)) * (0.86 + 0.2 * mass),
  }
}
